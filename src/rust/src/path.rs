// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

mod evaluate;

use crate::Failure::{self, Path};
use serde_json::Value;

enum Mode {
    Default,
    First,
    All,
    Count,
    Exists,
}

enum Step {
    Member(String),
    Index(usize),
    Legacy(String, String),
    Wildcard,
    Recursive(String),
    Filter(Predicate),
}
struct Predicate {
    steps: Vec<Step>,
    test: Option<(Operator, Value)>,
    negate: bool,
}
enum Operator {
    Eq,
    Ne,
    Ge,
    Le,
    Gt,
    Lt,
}

pub(crate) struct Selector {
    mode: Mode,
    steps: Vec<Step>,
}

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

struct Parser<'a> {
    rest: &'a str,
    filters: u8,
    steps: u8,
}

impl Parser<'_> {
    fn eat(&mut self, s: &str) -> bool {
        let Some(rest) = self.rest.strip_prefix(s) else {
            return false;
        };
        self.rest = rest;
        true
    }
    fn expect(&mut self, s: &str) -> Result<(), Failure> {
        self.eat(s).then_some(()).ok_or(Path)
    }
    fn spaces(&mut self) {
        self.rest = self.rest.trim_start();
    }
    fn member(&mut self) -> Result<String, Failure> {
        if !self.eat("[") {
            return Ok(name(&mut self.rest)?.into());
        }
        let key = quoted(&mut self.rest)?;
        self.expect("]")?;
        Ok(key)
    }
    fn scalar(&mut self) -> Result<Value, Failure> {
        self.spaces();
        if self.rest.starts_with(['\'', '"']) {
            return quoted(&mut self.rest).map(Value::String);
        }
        let n = self
            .rest
            .find(|c: char| c == ')' || c.is_whitespace())
            .unwrap_or(self.rest.len());
        let (word, next) = self.rest.split_at(n);
        let value = match word {
            "null" => Value::Null,
            "true" => Value::Bool(true),
            "false" => Value::Bool(false),
            s if s.len() <= 512
                && s.bytes()
                    .all(|b| b.is_ascii_digit() || b == b'-' || b == b'.') =>
            {
                Value::Number(s.parse().map_err(|_| Path)?)
            }
            _ => return Err(Path),
        };
        self.rest = next;
        Ok(value)
    }
    fn predicate(&mut self) -> Result<Predicate, Failure> {
        let (mut negate, mut groups) = (false, 0usize);
        let mut depth = 0;
        loop {
            self.spaces();
            if self.eat("!") {
                negate = !negate
            } else if self.eat("(") {
                groups += 1
            } else {
                break;
            }
            depth += 1;
            if depth > 64 {
                return Err(Path);
            }
        }
        self.expect("@")?;
        self.spaces();
        let steps = self.path(true)?;
        let test = if let Some((_, op)) = [
            ("!=", Operator::Ne),
            (">=", Operator::Ge),
            ("<=", Operator::Le),
            ("=", Operator::Eq),
            (">", Operator::Gt),
            ("<", Operator::Lt),
        ]
        .into_iter()
        .find(|(s, _)| self.eat(s))
        {
            Some((op, self.scalar()?))
        } else {
            None
        };
        for _ in 0..groups {
            self.spaces();
            self.expect(")")?
        }
        self.spaces();
        self.expect(")]")?;
        Ok(Predicate {
            steps,
            test,
            negate,
        })
    }
    fn path(&mut self, relative: bool) -> Result<Vec<Step>, Failure> {
        let mut result = Vec::new();
        while self.rest.starts_with(['.', '[']) {
            self.steps = self.steps.checked_sub(1).ok_or(Path)?;
            let step = if self.eat("..") {
                Step::Recursive(self.member()?)
            } else if self.eat(".") {
                Step::Member(self.member()?)
            } else if self.eat("[*]") {
                Step::Wildcard
            } else if self.eat("[?(") {
                self.filters = self.filters.checked_sub(1).ok_or(Path)?;
                Step::Filter(self.predicate()?)
            } else if self.eat("[@") {
                self.filters = self.filters.checked_sub(1).ok_or(Path)?;
                let key = name(&mut self.rest)?.to_owned();
                self.expect("=")?;
                let value = quoted(&mut self.rest)?;
                self.expect("]")?;
                Step::Legacy(key, value)
            } else {
                self.expect("[")?;
                let (digits, tail) = self.rest.split_once(']').ok_or(Path)?;
                if !digits.bytes().all(|c| c.is_ascii_digit()) {
                    return Err(Path);
                }
                self.rest = tail;
                Step::Index(digits.parse().map_err(|_| Path)?)
            };
            result.push(step);
            if relative {
                self.spaces()
            }
        }
        Ok(result)
    }
}

impl Selector {
    pub(crate) fn parse(input: &str) -> Result<Self, Failure> {
        if input.len() > 8192 || input.encode_utf16().count() > 2048 {
            return Err(Path);
        }
        let mut parser = Parser {
            rest: input.trim(),
            filters: 32,
            steps: 64,
        };
        let mode = if parser.eat("first(") {
            Mode::First
        } else if parser.eat("all(") {
            Mode::All
        } else if parser.eat("count(") {
            Mode::Count
        } else if parser.eat("exists(") {
            Mode::Exists
        } else {
            Mode::Default
        };
        let steps = parser.path(false)?;
        if !matches!(mode, Mode::Default) {
            parser.expect(")")?
        }
        if !parser.rest.is_empty() {
            return Err(Path);
        }
        Ok(Self { steps, mode })
    }
}
