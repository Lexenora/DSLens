// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use super::{Mode, Operator, Predicate, Selector, Step};
use crate::Failure::{self, Chain, Path};
use serde_json::Value;
use std::cmp::Ordering;
use std::collections::HashSet;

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

struct Budget(usize);
impl Budget {
    fn visit(&mut self) -> Result<(), Failure> {
        self.0 = self.0.checked_sub(1).ok_or(Path)?;
        Ok(())
    }
}

// Identidade por posição na árvore imutável. Valores iguais em nós distintos permanecem distintos.
#[derive(Default)]
struct Nodes<'a> {
    values: Vec<&'a Value>,
    seen: HashSet<*const Value>,
}
impl<'a> Nodes<'a> {
    fn push(&mut self, node: &'a Value) -> Result<(), Failure> {
        if self.seen.insert(std::ptr::from_ref(node)) {
            if self.values.len() >= 1024 {
                return Err(Path);
            }
            self.values.push(node);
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
                        if field(item, key).and_then(Value::as_str) == Some(text.as_str()) {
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
                    if pred.matches(item, budget)? {
                        self.push(item)?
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
) -> Result<Vec<&'a Value>, Failure> {
    let mut values = vec![node];
    for step in steps {
        if values.is_empty() {
            break;
        }
        let mut next = Nodes::default();
        for item in values {
            next.step(item, step, budget)?
        }
        values = next.values;
    }
    Ok(values)
}

impl Predicate {
    fn matches(&self, node: &Value, budget: &mut Budget) -> Result<bool, Failure> {
        let values = select(node, &self.steps, budget)?;
        let hit = match &self.test {
            None => !values.is_empty(),
            Some((op, expected)) => values.iter().any(|v| compare(v, op, expected)),
        };
        Ok(hit != self.negate)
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
        let mut budget = Budget(10_000);
        let values = select(data, &self.steps, &mut budget)?;
        let result = match self.mode {
            Mode::Count => values.len().to_string(),
            Mode::Exists => (!values.is_empty()).to_string(),
            Mode::All | Mode::Default if matches!(self.mode, Mode::All) || values.len() > 1 => {
                let mut list = Vec::new();
                for v in values {
                    list.push(canonical(v, 1, &mut budget)?)
                }
                Value::Array(list).to_string()
            }
            _ => match values.first().copied() {
                None | Some(Value::Null) => return Ok(None),
                Some(Value::String(s)) => s.clone(),
                Some(Value::Object(_)) => "[object Object]".into(),
                Some(Value::Array(a)) if a.is_empty() => return Ok(None),
                Some(v) => canonical(v, 0, &mut budget)?.to_string(),
            },
        };
        if result.contains(crate::expression::OPEN) {
            return Err(Chain);
        }
        Ok(Some(result))
    }
}
