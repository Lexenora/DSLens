// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

mod evaluate;
mod pattern;

use crate::Failure::{self, Path};
use serde_json::Value;
use std::time::{Duration, Instant};

const QUERY_TIMEOUT: Duration = Duration::from_secs(45);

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
    Legacy(String, Value),
    Wildcard,
    Recursive(String),
    Attribute(String),
    RecursiveAttribute(String),
    Text,
    Filter(Predicate),
}
struct Predicate {
    steps: Vec<Step>,
    test: Test,
    by_name: bool,
    projection: Projection,
    negate: bool,
}
enum Test {
    Exists,
    Compare(Operator, Value),
    Literal(String),
    Token(String),
    Regex(pattern::Pattern),
}
#[derive(Clone, Copy, PartialEq)]
enum Projection {
    Item,
    Name,
    Value,
}

fn delimiter(ch: char) -> bool {
    matches!(ch, ' ' | '\t' | '\r' | '\n' | '\x0c')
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
    deadline: Option<Instant>,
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
    input: &'a str,
    patterns: pattern::Patterns,
    filters: u8,
    steps: u8,
}

impl Parser<'_> {
    fn position(&self) -> usize {
        self.input.encode_utf16().count() - self.rest.encode_utf16().count()
    }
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
    /// Lê nome simples ou {URI}local sem dividir os pontos da URI.
    fn attribute(&mut self) -> Result<String, Failure> {
        let start = self.rest;
        let expanded = self.eat("{");
        if expanded {
            let (uri, tail) = self.rest.split_once('}').ok_or(Path)?;
            if uri.is_empty() || uri.contains('{') {
                return Err(Path);
            }
            self.rest = tail;
        }
        let mut n = 0;
        for b in self.rest.bytes() {
            if b.is_ascii_alphanumeric() || b"_-".contains(&b) || (!expanded && b":$".contains(&b))
            {
                n += 1
            } else {
                break;
            }
        }
        if n == 0 {
            return Err(Path);
        }
        self.rest = &self.rest[n..];
        let key = &start[..start.len() - self.rest.len()];
        if key.encode_utf16().count() > 512 {
            return Err(Path);
        }
        Ok(key.into())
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
            .find(|c: char| c == ')' || c == ']' || c.is_whitespace())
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
    fn text_test(
        &mut self,
        kind: &str,
        position: usize,
    ) -> Result<(Vec<Step>, Test, bool), Failure> {
        self.spaces();
        let by_name = self.eat("name(");
        let wrapped = by_name || self.eat("value(");
        self.spaces();
        self.expect("@")?;
        self.spaces();
        let steps = self.path(true)?;
        if wrapped {
            self.expect(")")?;
            self.spaces()
        }
        self.expect(",")?;
        self.spaces();
        let term = quoted(&mut self.rest)?;
        self.spaces();
        let test = match kind {
            "literal(" => Test::Literal(term),
            "token(" => {
                if term.is_empty() || term.contains(delimiter) {
                    return Err(Path);
                }
                Test::Token(term)
            }
            _ => {
                self.expect(",")?;
                self.spaces();
                let flags = quoted(&mut self.rest)?;
                self.spaces();
                Test::Regex(pattern::Pattern::compile(
                    term,
                    flags,
                    position,
                    &mut self.patterns,
                )?)
            }
        };
        self.expect(")")?;
        Ok((steps, test, by_name))
    }
    fn predicate(&mut self) -> Result<Predicate, Failure> {
        let (mut negate, mut groups, mut negated) = (false, 0usize, false);
        let mut depth = 0;
        loop {
            self.spaces();
            if self.eat("!") {
                negate = !negate;
                negated = true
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
        let pos = self.position();
        let (steps, test, by_name) = if let Some(kind) = ["literal(", "token(", "regex("]
            .into_iter()
            .find(|s| self.eat(s))
        {
            self.text_test(kind, pos).map_err(|e| {
                if kind == "regex(" {
                    Failure::RegexSyntax(pos)
                } else {
                    e
                }
            })?
        } else {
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
                Test::Compare(op, self.scalar()?)
            } else {
                Test::Exists
            };
            (steps, test, false)
        };
        for _ in 0..groups {
            self.spaces();
            self.expect(")")?
        }
        self.spaces();
        self.expect(")]")?;
        let projection = if !self.eat("->") || self.eat("item") {
            Projection::Item
        } else if self.eat("name") {
            Projection::Name
        } else {
            self.expect("value")?;
            Projection::Value
        };
        if projection != Projection::Item && negated {
            return Err(Path);
        }
        if (by_name || projection != Projection::Item)
            && !matches!(
                steps.last(),
                Some(Step::Member(_) | Step::Wildcard | Step::Attribute(_))
            )
            && !(matches!(steps.last(), Some(Step::Text))
                && !by_name
                && projection == Projection::Value)
            && !(by_name && steps.is_empty())
        {
            return Err(Path);
        }
        Ok(Predicate {
            steps,
            test,
            negate,
            by_name,
            projection,
        })
    }
    fn path(&mut self, relative: bool) -> Result<Vec<Step>, Failure> {
        let mut result = Vec::new();
        while self.rest.starts_with(['.', '[']) {
            self.steps = self.steps.checked_sub(1).ok_or(Path)?;
            let step = if self.eat("..@") {
                Step::RecursiveAttribute(self.attribute()?)
            } else if self.eat(".@") {
                Step::Attribute(self.attribute()?)
            } else if self.eat(".text()") {
                Step::Text
            } else if self.eat("..") {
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
                let value = self.scalar()?;
                self.expect("]")?;
                self.eat("->item");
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
        let started = Instant::now();
        if input.len() > 8192 || input.encode_utf16().count() > 2048 {
            return Err(Path);
        }
        let mut parser = Parser {
            input: input.trim_end(),
            patterns: pattern::Patterns::new(),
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
        if !matches!(mode, Mode::Default) && !parser.rest.ends_with(')') {
            return Err(Failure::PathAt(0));
        }
        let steps = parser.path(false).map_err(|e| match e {
            Path => Failure::PathAt(parser.position()),
            _ => e,
        })?;
        if !matches!(mode, Mode::Default) && !parser.eat(")") {
            return Err(Failure::PathAt(parser.position()));
        }
        if !parser.rest.is_empty() {
            return Err(Failure::PathAt(parser.position()));
        }
        let deadline = (!parser.patterns.is_empty()).then(|| started + QUERY_TIMEOUT);
        Ok(Self {
            steps,
            mode,
            deadline,
        })
    }
}

#[cfg(test)]
mod deadline_tests {
    use super::*;
    use serde_json::json;

    /// Injeta o vencimento no seletor pronto, sem dormir ou alterar o relógio global.
    #[test]
    fn one_deadline_for_json_and_xml() {
        assert_eq!(QUERY_TIMEOUT.as_millis(), 45000);
        let mut selector = Selector::parse(r#"all(.v[?(regex(@,"^a",""))])"#).unwrap();
        assert!(selector.deadline.is_some());
        let json = json!({"v":["a","b"]});
        let xml = "<r><v>a</v><v>b</v></r>";
        assert_eq!(
            selector.resolve(&json).unwrap().as_deref(),
            Some(r#"["a"]"#)
        );
        assert_eq!(
            selector.resolve_xml(xml).unwrap().as_deref(),
            Some(r#"["a"]"#)
        );
        selector.deadline = Some(Instant::now());
        for failed in [
            selector.resolve(&json),
            selector.resolve_xml(xml),
            selector.resolve(&json!({})),
        ] {
            assert!(matches!(failed, Err(Failure::SelectTimeout)));
        }
        let (status, bytes) = crate::envelope(Err(Failure::SelectTimeout), crate::Trace::default());
        let reply: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(status, 1);
        assert_eq!(reply["error"]["code"], "TIMEOUT");
        assert_eq!(reply["error"]["stage"], "select");
        assert!(reply["value"].is_null());
    }

    #[test]
    fn plain_selectors_do_not_acquire_a_regex_deadline() {
        let selector = Selector::parse(".v").unwrap();
        assert!(selector.deadline.is_none());
        assert_eq!(
            selector.resolve(&json!({"v":"a"})).unwrap().as_deref(),
            Some("a")
        );
    }
}
