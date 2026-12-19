// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use crate::Failure::{self, Chain, Path};
use serde_json::Value;

enum Step<'a> {
    Member(&'a str),
    Quoted(String),
    Index(usize),
    Filter(&'a str, String),
}
pub(crate) struct Selector<'a>(Vec<Step<'a>>);

fn name<'a>(input: &mut &'a str) -> Result<&'a str, Failure> {
    let n = input
        .bytes()
        .take_while(|c| c.is_ascii_alphanumeric() || b"_:{}$-".contains(c))
        .count();
    if !(1..=512).contains(&n) {
        return Err(Path);
    }
    let (key, tail) = input.split_at(n);
    *input = tail;
    Ok(key)
}

fn quoted(input: &mut &str) -> Result<String, Failure> {
    let mut chars = input.chars();
    let delimiter = chars
        .next()
        .filter(|c| matches!(c, '\'' | '"'))
        .ok_or(Path)?;
    let mut value = String::new();
    while let Some(c) = chars.next() {
        if c == delimiter {
            if value.encode_utf16().count() > 512 {
                return Err(Path);
            }
            *input = chars.as_str();
            return Ok(value);
        }
        value.push(if c == '\\' {
            chars
                .next()
                .filter(|next| *next == delimiter || *next == '\\')
                .ok_or(Path)?
        } else {
            c
        });
    }
    Err(Path)
}

fn field<'a>(node: &'a Value, key: &str) -> Option<&'a Value> {
    if matches!(key, "__proto__" | "constructor" | "prototype") {
        return None;
    }
    node.get(key)
}

impl<'a> Selector<'a> {
    pub(crate) fn parse(input: &'a str) -> Result<Self, Failure> {
        if input.len() > 8192 || input.encode_utf16().count() > 2048 {
            return Err(Path);
        }
        let mut steps = Vec::new();
        let mut rest = input.trim();
        let mut filters = 0;
        while !rest.is_empty() {
            if steps.len() == 64 {
                return Err(Path);
            }
            let step = if let Some(next) = rest.strip_prefix(".[") {
                rest = next;
                let key = quoted(&mut rest)?;
                rest = rest.strip_prefix(']').ok_or(Path)?;
                Step::Quoted(key)
            } else if let Some(next) = rest.strip_prefix('.') {
                rest = next;
                Step::Member(name(&mut rest)?)
            } else if let Some(next) = rest.strip_prefix("[@") {
                filters += 1;
                if filters > 32 {
                    return Err(Path);
                }
                rest = next;
                let key = name(&mut rest)?;
                rest = rest.strip_prefix('=').ok_or(Path)?;
                let value = quoted(&mut rest)?;
                rest = rest.strip_prefix(']').ok_or(Path)?;
                Step::Filter(key, value)
            } else {
                let (digits, next) = rest
                    .strip_prefix('[')
                    .and_then(|s| s.split_once(']'))
                    .ok_or(Path)?;
                if !digits.bytes().all(|c| c.is_ascii_digit()) {
                    return Err(Path);
                }
                rest = next;
                Step::Index(digits.parse().map_err(|_| Path)?)
            };
            steps.push(step);
        }
        Ok(Self(steps))
    }

    pub(crate) fn resolve(&self, mut data: &Value) -> Result<Option<String>, Failure> {
        let mut budget = 10_000usize;
        for step in &self.0 {
            budget = budget.checked_sub(1).ok_or(Path)?;
            let node = match step {
                Step::Member(key) => field(data, key),
                Step::Quoted(key) => field(data, key),
                Step::Index(i) => data.get(*i),
                Step::Filter(key, value) => {
                    let Some(items) = data.as_array() else {
                        return Ok(None);
                    };
                    budget = budget.checked_sub(items.len()).ok_or(Path)?;
                    items.iter().find(|item| {
                        field(item, key).and_then(Value::as_str) == Some(value.as_str())
                    })
                }
            };
            let Some(next) = node else { return Ok(None) };
            data = next;
        }
        let result = match data {
            Value::Null => return Ok(None),
            Value::String(text) => text.clone(),
            Value::Object(_) => "[object Object]".into(),
            Value::Array(a) if a.is_empty() => return Ok(None),
            Value::Array(_) => {
                check_tree(data, 0, &mut budget)?;
                data.to_string()
            }
            _ => data.to_string(),
        };
        if result.contains("${") {
            return Err(Chain);
        }
        Ok(Some(result))
    }
}

fn check_tree(data: &Value, depth: usize, budget: &mut usize) -> Result<(), Failure> {
    if depth > 32 {
        return Err(Path);
    }
    *budget = budget.checked_sub(1).ok_or(Path)?;
    match data {
        Value::Array(items) => {
            for item in items {
                check_tree(item, depth + 1, budget)?
            }
        }
        Value::Object(map) => {
            for item in map.values() {
                check_tree(item, depth + 1, budget)?
            }
        }
        _ => (),
    }
    Ok(())
}
