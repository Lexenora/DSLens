// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Avalia o seletor compilado na árvore XML, sem XPath nem conversão estrutural para JSON.
use super::{Budget, Hit, Mode, Predicate, Projection, Selector, Step, Test, Value};
use crate::{
    Failure::{self, Chain, Parse, Path},
    MAX_INPUT, Resolution,
};
use roxmltree::{Document, Node, ParsingOptions};
use std::collections::{HashMap, HashSet};

enum Item<'a> {
    Element(Node<'a, 'a>),
    Attribute(String, String),
    Text(String),
}

struct State {
    budget: Budget,
    remaining: usize,
}
impl State {
    /// Limita as cópias de texto inclusive em projeções repetidas e namespaces extensos.
    fn charge(&mut self, n: usize) -> Result<(), Failure> {
        self.remaining = self.remaining.checked_sub(n).ok_or(Path)?;
        Ok(())
    }
    fn text(&mut self, node: Node<'_, '_>, depth: u8, out: &mut String) -> Result<(), Failure> {
        if depth > 32 {
            return Err(Path);
        }
        for child in node.children() {
            self.budget.visit()?;
            if child.is_element() {
                self.text(child, depth + 1, out)?
            } else if child.is_text() {
                let part = child.text().unwrap_or_default();
                self.charge(part.len())?;
                out.push_str(part);
            }
        }
        Ok(())
    }
}

impl Item<'_> {
    fn name(&self, state: &mut State) -> Result<Option<String>, Failure> {
        Ok(match self {
            Self::Element(node) => {
                let tag = node.tag_name();
                let local = tag.name();
                state.charge(local.len())?;
                Some(if let Some(uri) = tag.namespace() {
                    state.charge(uri.len() + 2)?;
                    format!("{{{uri}}}{local}")
                } else {
                    local.into()
                })
            }
            Self::Attribute(key, _) => Some(key.clone()),
            Self::Text(_) => None,
        })
    }
    fn value(&self, state: &mut State) -> Result<String, Failure> {
        match self {
            Self::Element(node) => {
                let mut text = String::new();
                state.text(*node, 0, &mut text)?;
                Ok(text)
            }
            Self::Attribute(_, value) | Self::Text(value) => {
                state.charge(value.len())?;
                Ok(value.clone())
            }
        }
    }
}

fn matches_name(node: Node<'_, '_>, key: &str) -> bool {
    let tag = node.tag_name();
    if tag.name() == key {
        return true;
    }
    let Some((uri, local)) = key.strip_prefix('{').and_then(|s| s.split_once('}')) else {
        return false;
    };
    tag.name() == local && tag.namespace() == Some(uri)
}
fn attribute<'a>(node: Node<'a, 'a>, key: &str) -> Option<&'a str> {
    if let Some(pair) = key.strip_prefix('{').and_then(|s| s.split_once('}')) {
        node.attribute(pair)
    } else {
        node.attribute(key)
    }
}

#[derive(Default)]
struct Output<'a> {
    items: Vec<Item<'a>>,
    seen: HashSet<roxmltree::NodeId>,
}
impl<'a> Output<'a> {
    fn push(&mut self, item: Item<'a>) -> Result<(), Failure> {
        if let Item::Element(node) = &item {
            if !self.seen.insert(node.id()) {
                return Ok(());
            }
        }
        if self.items.len() >= 1024 {
            return Err(Path);
        }
        self.items.push(item);
        Ok(())
    }
    fn attr(&mut self, node: Node<'a, 'a>, key: &str, state: &mut State) -> Result<(), Failure> {
        // Cada saída corresponde a um único passo e, aqui, a um único nome de atributo.
        // Duas buscas sobrepostas podem chegar ao mesmo proprietário.
        if !self.seen.insert(node.id()) {
            return Ok(());
        }
        if let Some(value) = attribute(node, key) {
            state.charge(key.len() + value.len())?;
            self.push(Item::Attribute(key.into(), value.into()))?;
        }
        Ok(())
    }
    /// Visita filhos em ordem documental, conservando a identidade de cada elemento.
    fn children(
        &mut self,
        node: Node<'a, 'a>,
        step: &Step,
        depth: u8,
        state: &mut State,
    ) -> Result<(), Failure> {
        if depth > 32 {
            return Err(Path);
        }
        if let Step::RecursiveAttribute(key) = step {
            self.attr(node, key, state)?
        }
        for child in node.children() {
            state.budget.visit()?;
            if !child.is_element() {
                continue;
            }
            let include = match step {
                Step::Wildcard => true,
                Step::Member(key) | Step::Recursive(key) => matches_name(child, key),
                _ => false,
            };
            if include {
                self.push(Item::Element(child))?
            }
            if matches!(step, Step::Recursive(_) | Step::RecursiveAttribute(_)) {
                self.children(child, step, depth + 1, state)?;
            }
        }
        Ok(())
    }
    fn filter(
        &mut self,
        node: Node<'a, 'a>,
        pred: &Predicate,
        state: &mut State,
    ) -> Result<(), Failure> {
        let members = select(node, &pred.steps, state)?;
        let mut found = false;
        for member in members {
            let ok = if pred.by_name {
                let Some(key) = member.name(state)? else {
                    continue;
                };
                pred.test.accepts(Hit::Name(&key), &mut state.budget)?
            } else if matches!(pred.test, Test::Exists) {
                true
            } else {
                let v = Value::String(member.value(state)?);
                pred.test.accepts(Hit::Data(&v), &mut state.budget)?
            };
            if !ok {
                continue;
            }
            found = true;
            match pred.projection {
                Projection::Item => break,
                Projection::Name => {
                    if let Some(key) = member.name(state)? {
                        self.push(Item::Text(key))?
                    }
                }
                Projection::Value => self.push(Item::Text(member.value(state)?))?,
            }
        }
        if pred.projection == Projection::Item && found != pred.negate {
            self.push(Item::Element(node))?
        }
        Ok(())
    }
}

fn select<'a>(
    root: Node<'a, 'a>,
    steps: &[Step],
    state: &mut State,
) -> Result<Vec<Item<'a>>, Failure> {
    let mut items = vec![Item::Element(root)];
    for step in steps {
        let mut out = Output::default();
        for item in items {
            state.budget.visit()?;
            let Item::Element(node) = item else {
                match step {
                    Step::Text => out.push(Item::Text(item.value(state)?))?,
                    Step::Filter(pred) if pred.by_name && pred.steps.is_empty() => {
                        let key = item.name(state)?;
                        let found = match key.as_deref() {
                            Some(key) => pred.test.accepts(Hit::Name(key), &mut state.budget)?,
                            None => false,
                        };
                        if found != pred.negate {
                            match pred.projection {
                                Projection::Item => out.push(item)?,
                                Projection::Name => {
                                    if let Some(key) = key {
                                        out.push(Item::Text(key))?
                                    }
                                }
                                Projection::Value => out.push(Item::Text(item.value(state)?))?,
                            }
                        }
                    }
                    Step::Filter(pred) if pred.projection == Projection::Item => {
                        let data = Value::String(item.value(state)?);
                        if pred.matches(&data, &mut state.budget)? {
                            out.push(item)?
                        }
                    }
                    _ => (),
                }
                continue;
            };
            match step {
                Step::Attribute(key) => out.attr(node, key, state)?,
                Step::Text => out.push(Item::Text(item.value(state)?))?,
                Step::Index(_) => (),
                Step::Legacy(key, expected) => {
                    if attribute(node, key).is_some_and(|s| Some(s) == expected.as_str()) {
                        out.push(item)?;
                        break;
                    }
                }
                Step::Filter(pred) => out.filter(node, pred, state)?,
                _ => out.children(node, step, 0, state)?,
            }
        }
        items = out.items;
        if items.is_empty() {
            break;
        }
    }
    Ok(items)
}

impl Selector {
    /// Recebe XML explícito, com DTD e resolução externa desativadas pelo parser.
    pub(crate) fn resolve_xml(&self, xml: &str) -> Resolution {
        if xml.len() > MAX_INPUT {
            return Err(Parse);
        }
        let options = ParsingOptions {
            allow_dtd: false,
            nodes_limit: 10_000,
            ..Default::default()
        };
        let doc = Document::parse_with_options(xml, options).map_err(|_| Parse)?;
        let root = doc.root_element();
        if root.tag_name().name().eq_ignore_ascii_case("html") {
            return Err(Parse);
        }
        let mut state = State {
            budget: Budget {
                nodes: 10_000,
                work: 8_000_000,
                tokens: HashMap::new(),
            },
            remaining: 8 * MAX_INPUT,
        };
        let items = select(root, &self.steps, &mut state)?;
        let result = match self.mode {
            Mode::Count => items.len().to_string(),
            Mode::Exists => (!items.is_empty()).to_string(),
            Mode::All | Mode::Default if matches!(self.mode, Mode::All) || items.len() > 1 => {
                let values = items
                    .iter()
                    .map(|v| v.value(&mut state))
                    .collect::<Result<Vec<_>, _>>()?;
                serde_json::to_string(&values).map_err(|_| Failure::Internal)?
            }
            _ => {
                if let Some(first) = items.first() {
                    first.value(&mut state)?
                } else {
                    return Ok(None);
                }
            }
        };
        if result.contains(crate::expression::OPEN) {
            return Err(Chain);
        }
        Ok(Some(result))
    }
}
