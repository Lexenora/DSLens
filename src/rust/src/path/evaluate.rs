// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

mod xml;
use super::{Mode, Operator, Predicate, Projection, Selector, Step, Test, delimiter};
use crate::Failure::{self, Chain, Path};
use serde_json::Value;
use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};

fn visible(key: &str) -> bool {
    !matches!(key, "__proto__" | "constructor" | "prototype")
}
fn field<'a>(node: &'a Value, key: &str) -> Option<&'a Value> {
    if !visible(key) {
        return None;
    }
    node.get(key)
}

fn compare(actual: &Value, op: &Operator, expected: &Value) -> bool {
    if actual.is_object() || actual.is_array() {
        return false;
    }
    let order = match (actual.as_number(), expected.as_number()) {
        (Some(a), Some(b)) => match (a.as_i128(), b.as_i128()) {
            (Some(x), Some(y)) => Some(x.cmp(&y)),
            _ => a
                .as_f64()
                .zip(b.as_f64())
                .and_then(|(x, y)| x.partial_cmp(&y)),
        },
        _ => None,
    };
    let equal = order.map_or_else(|| actual == expected, |v| v == Ordering::Equal);
    match op {
        Operator::Eq => equal,
        Operator::Ne => !equal,
        Operator::Ge => order.is_some_and(Ordering::is_ge),
        Operator::Le => order.is_some_and(Ordering::is_le),
        Operator::Gt => order == Some(Ordering::Greater),
        Operator::Lt => order == Some(Ordering::Less),
    }
}

struct Budget {
    deadline: Option<std::time::Instant>,
    nodes: usize,
    work: u64,
    tokens: HashMap<String, HashSet<String>>,
}
impl Budget {
    /// Uma consulta inteira compartilha o prazo criado antes da análise.
    fn new(selector: &Selector) -> Result<Self, Failure> {
        let budget = Self {
            deadline: selector.deadline,
            nodes: 10_000,
            work: 8_000_000,
            tokens: HashMap::new(),
        };
        budget.check_time()?;
        Ok(budget)
    }

    fn check_time(&self) -> Result<(), Failure> {
        if self
            .deadline
            .is_some_and(|end| std::time::Instant::now() >= end)
        {
            return Err(Failure::SelectTimeout);
        }
        Ok(())
    }

    fn visit(&mut self) -> Result<(), Failure> {
        self.check_time()?;
        self.nodes = self.nodes.checked_sub(1).ok_or(Path)?;
        Ok(())
    }
}

// Um nome projetado continua ligado à ocorrência do membro original.
#[derive(Clone, Copy)]
enum Hit<'a> {
    Data(&'a Value),
    Name(&'a str),
}
impl Hit<'_> {
    fn materialize(self, depth: u8, budget: &mut Budget) -> Result<Value, Failure> {
        match self {
            Self::Data(data) => canonical(data, depth, budget),
            Self::Name(key) => {
                budget.visit()?;
                Ok(Value::String(key.into()))
            }
        }
    }
}

// Identidade por posição na árvore imutável. Valores iguais em nós distintos permanecem distintos.
#[derive(Default)]
struct Nodes<'a> {
    values: Vec<Hit<'a>>,
    seen: HashSet<*const Value>,
}
impl<'a> Nodes<'a> {
    fn project(&mut self, item: Hit<'a>) -> Result<(), Failure> {
        if self.values.len() >= 1024 {
            return Err(Path);
        }
        self.values.push(item);
        Ok(())
    }
    fn push(&mut self, node: &'a Value) -> Result<(), Failure> {
        if self.seen.insert(std::ptr::from_ref(node)) {
            if self.values.len() >= 1024 {
                return Err(Path);
            }
            self.values.push(Hit::Data(node));
        }
        Ok(())
    }
    fn children(
        &mut self,
        node: &'a Value,
        recursive: Option<(&str, usize)>,
        budget: &mut Budget,
    ) -> Result<(), Failure> {
        let mut child = |value: &'a Value| {
            budget.visit()?;
            if let Some((name, depth)) = recursive {
                if depth >= 32 {
                    return Err(Path);
                }
                if let Some(found) = field(value, name) {
                    self.push(found)?
                }
                self.children(value, Some((name, depth + 1)), budget)
            } else {
                self.push(value)
            }
        };
        match node {
            Value::Array(items) => {
                for value in items {
                    child(value)?
                }
            }
            Value::Object(map) => {
                for (k, v) in map {
                    if visible(k) {
                        child(v)?
                    }
                }
            }
            _ => (),
        }
        Ok(())
    }

    fn step(&mut self, node: &'a Value, step: &Step, budget: &mut Budget) -> Result<(), Failure> {
        budget.visit()?;
        match step {
            Step::Member(key) => {
                if let Some(v) = field(node, key) {
                    self.push(v)?
                }
            }
            Step::Attribute(_) | Step::RecursiveAttribute(_) => (),
            Step::Text => {
                if node.is_string() {
                    self.push(node)?
                }
            }
            Step::Index(i) => {
                if let Some(v) = node.get(*i) {
                    self.push(v)?
                }
            }
            Step::Wildcard => self.children(node, None, budget)?,
            Step::Recursive(key) => {
                if let Some(v) = field(node, key) {
                    self.push(v)?
                }
                self.children(node, Some((key, 0)), budget)?;
            }
            Step::Legacy(key, text) => {
                if let Some(items) = node.as_array() {
                    for item in items {
                        budget.visit()?;
                        if field(item, key).is_some_and(|v| compare(v, &Operator::Eq, text)) {
                            self.push(item)?;
                            break;
                        }
                    }
                }
            }
            Step::Filter(pred) => {
                let candidates = node
                    .as_array()
                    .map(Vec::as_slice)
                    .unwrap_or_else(|| std::slice::from_ref(node));
                for item in candidates {
                    budget.visit()?;
                    if pred.projection == Projection::Item {
                        if pred.matches(item, budget)? {
                            self.push(item)?
                        }
                    } else {
                        pred.members(item, budget, self)?;
                    }
                }
            }
        }
        Ok(())
    }
}

fn select<'a>(
    node: &'a Value,
    steps: &[Step],
    budget: &mut Budget,
) -> Result<Vec<Hit<'a>>, Failure> {
    let mut values = vec![Hit::Data(node)];
    for step in steps {
        if values.is_empty() {
            break;
        }
        let mut next = Nodes::default();
        for item in values {
            match item {
                Hit::Data(value) => next.step(value, step, budget)?,
                Hit::Name(key) => {
                    budget.visit()?;
                    if let Step::Filter(pred) = step {
                        if pred.projection == Projection::Item
                            && pred.matches(&Value::String(key.into()), budget)?
                        {
                            next.project(item)?
                        }
                    }
                }
            }
        }
        values = next.values;
    }
    Ok(values)
}

impl Test {
    fn accepts(&self, hit: Hit<'_>, budget: &mut Budget) -> Result<bool, Failure> {
        let text = match hit {
            Hit::Name(key) => Some(key),
            Hit::Data(v) => v.as_str(),
        };
        Ok(match self {
            Self::Exists => true,
            Self::Compare(op, want) => match hit {
                Hit::Name(key) => compare(&Value::String(key.into()), op, want),
                Hit::Data(v) => compare(v, op, want),
            },
            Self::Literal(term) => text.is_some_and(|s| s.contains(term)),
            Self::Regex(pattern) => match text {
                Some(s) => {
                    budget.check_time()?;
                    let matched = pattern.matches(s, &mut budget.work)?;
                    budget.check_time()?;
                    matched
                }
                None => false,
            },
            Self::Token(term) => match hit {
                Hit::Name(key) => key == term,
                Hit::Data(Value::Array(items)) => {
                    for item in items {
                        budget.visit()?;
                        if item.as_str() == Some(term) {
                            return Ok(true);
                        }
                    }
                    false
                }
                Hit::Data(Value::String(s)) => {
                    if !budget.tokens.contains_key(s) {
                        let mut tokens = HashSet::new();
                        for token in s.split(delimiter).filter(|t| !t.is_empty()) {
                            budget.visit()?;
                            tokens.insert(token.to_owned());
                        }
                        budget.tokens.insert(s.clone(), tokens);
                    }
                    budget.tokens[s].contains(term)
                }
                _ => false,
            },
        })
    }
}

impl Predicate {
    fn matches(&self, node: &Value, budget: &mut Budget) -> Result<bool, Failure> {
        let mut hit = false;
        if self.by_name {
            hit = self.members(node, budget, &mut Nodes::default())?;
        } else {
            for value in select(node, &self.steps, budget)? {
                if self.test.accepts(value, budget)? {
                    hit = true;
                    break;
                }
            }
        }
        Ok(hit != self.negate)
    }
    // Somente membros próprios dos pais selecionados podem testemunhar uma projeção.
    fn members<'a>(
        &self,
        node: &'a Value,
        budget: &mut Budget,
        out: &mut Nodes<'a>,
    ) -> Result<bool, Failure> {
        let Some((last, parents)) = self.steps.split_last() else {
            return Ok(false);
        };
        let mut found = false;
        for parent in select(node, parents, budget)? {
            budget.visit()?;
            let Hit::Data(Value::Object(map)) = parent else {
                continue;
            };
            let mut examine = |key: &'a str, value: &'a Value| -> Result<(), Failure> {
                budget.visit()?;
                if !visible(key) {
                    return Ok(());
                }
                let operand = if self.by_name {
                    Hit::Name(key)
                } else {
                    Hit::Data(value)
                };
                if self.test.accepts(operand, budget)? {
                    found = true;
                    match self.projection {
                        Projection::Item => (),
                        Projection::Name => out.project(Hit::Name(key))?,
                        Projection::Value => out.project(Hit::Data(value))?,
                    }
                }
                Ok(())
            };
            match last {
                Step::Attribute(_) | Step::Text => (),
                Step::Member(key) => {
                    if let Some((k, v)) = map.get_key_value(key) {
                        examine(k, v)?
                    }
                }
                Step::Wildcard => {
                    for (k, v) in map {
                        examine(k, v)?
                    }
                }
                _ => return Err(Path),
            }
        }
        Ok(found)
    }
}

// A seleção conserva a ordem de leitura. Apenas a cópia materializada ordena as chaves.
fn canonical(value: &Value, depth: u8, budget: &mut Budget) -> Result<Value, Failure> {
    if depth > 32 {
        return Err(Path);
    }
    budget.visit()?;
    Ok(match value {
        Value::Array(items) => {
            let mut out = Vec::new();
            for v in items {
                out.push(canonical(v, depth + 1, budget)?)
            }
            Value::Array(out)
        }
        Value::Object(map) => {
            let mut out = serde_json::Map::new();
            for (key, v) in map {
                if visible(key) {
                    out.insert(key.clone(), canonical(v, depth + 1, budget)?);
                }
            }
            out.sort_keys();
            Value::Object(out)
        }
        _ => value.clone(),
    })
}

impl Selector {
    pub(crate) fn resolve(&self, data: &Value) -> Result<Option<String>, Failure> {
        let mut budget = Budget::new(self)?;
        let values = select(data, &self.steps, &mut budget)?;
        budget.check_time()?;
        let result = match self.mode {
            Mode::Count => values.len().to_string(),
            Mode::Exists => (!values.is_empty()).to_string(),
            Mode::All | Mode::Default if matches!(self.mode, Mode::All) || values.len() > 1 => {
                let mut list = Vec::new();
                for v in values {
                    list.push(v.materialize(1, &mut budget)?)
                }
                Value::Array(list).to_string()
            }
            _ => match values.first().copied() {
                None | Some(Hit::Data(Value::Null)) => return Ok(None),
                Some(Hit::Name(key)) => key.into(),
                Some(Hit::Data(Value::String(s))) => s.clone(),
                Some(Hit::Data(Value::Object(_))) => "[object Object]".into(),
                Some(Hit::Data(Value::Array(a))) if a.is_empty() => return Ok(None),
                Some(v) => v.materialize(0, &mut budget)?.to_string(),
            },
        };
        budget.check_time()?;
        if result.contains(crate::expression::OPEN) {
            return Err(Chain);
        }
        Ok(Some(result))
    }
}

#[cfg(test)]
mod budget_tests {
    use super::*;

    #[test]
    fn deadline_persists_between_visits() {
        let mut budget = Budget::new(&Selector::parse(".a").unwrap()).unwrap();
        budget.visit().unwrap();
        budget.deadline = Some(std::time::Instant::now());
        assert!(matches!(budget.visit(), Err(Failure::SelectTimeout)));
        assert_eq!(budget.nodes, 9999);
    }
}
