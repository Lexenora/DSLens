// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Primeiro perfil local. A fachada de fonte não executa transporte.
pub mod abi;
mod expression;
mod path;

use serde::Deserialize;
use serde_json::{Map, Value, json};
use std::panic::{AssertUnwindSafe, catch_unwind};

pub const MAX_INPUT: usize = 1024 * 1024;
pub type Callback<'a> = Option<&'a dyn Fn(&str, &str)>;
type Resolution = Result<Option<String>, Failure>;

#[derive(Debug)]
enum Failure {
    Usage,
    Expression,
    Path,
    Source,
    Chain,
    Unsupported,
    Internal,
    PathAt(usize),
    RegexLimit(usize),
    RegexSyntax(usize),
}

impl Failure {
    fn info(&self) -> (&'static str, &'static str, &'static str) {
        match self {
            Self::Usage => ("INVALID_EXPRESSION", "input", "Pedido inválido."),
            Self::Expression => ("INVALID_EXPRESSION", "expression", "Expressão inválida."),
            Self::Path | Self::PathAt(_) => (
                "INVALID_PATH",
                "path",
                "Caminho inválido ou limite excedido.",
            ),
            Self::Source => ("INVALID_SOURCE", "source", "Fonte inválida."),
            Self::Chain => ("CHAIN_FORBIDDEN", "result", "Encadeamento proibido."),
            Self::Unsupported => (
                "UNSUPPORTED_CAPABILITY",
                "fetch",
                "Transporte indisponível neste perfil.",
            ),
            Self::RegexLimit(_) => ("REGEX_LIMIT", "regex", "Limite de trabalho excedido."),
            Self::RegexSyntax(_) => ("INVALID_PATH", "regex", "Padrão ou flags inválidos."),
            Self::Internal => ("INTERNAL_FAILURE", "runtime", "Falha interna."),
        }
    }
}

fn diagnostic(failure: &Failure) -> String {
    let code = failure.info().0;
    match failure {
        Failure::PathAt(pos) => format!("{code} select {pos}"),
        Failure::RegexLimit(pos) | Failure::RegexSyntax(pos) => format!("{code} regex {pos}"),
        _ => code.into(),
    }
}

fn report(result: Resolution, callback: Callback<'_>) -> Option<String> {
    match result {
        Ok(v) => v,
        Err(err) => {
            if let Some(cb) = callback {
                let _ = catch_unwind(AssertUnwindSafe(|| cb(&diagnostic(&err), "error")));
            }
            None
        }
    }
}
fn source(text: &str) -> Resolution {
    if !text.contains(expression::OPEN) {
        return Ok(Some(text.into()));
    }
    expression::parse(text)?;
    Err(Failure::Unsupported)
}

pub fn has_parser_expression(text: &str) -> bool {
    expression::parse(text).is_ok()
}
pub fn resolve_dsl_data(data: &Value, path: &str, callback: Callback<'_>) -> Option<String> {
    report(
        path::Selector::parse(path).and_then(|s| s.resolve(data)),
        callback,
    )
}
pub fn resolve_parser_expression(
    text: &str,
    _options: Option<&Map<String, Value>>,
    callback: Callback<'_>,
) -> Option<String> {
    report(source(text), callback)
}
pub use has_parser_expression as hasParserExpression;
pub use resolve_dsl_data as resolveDslData;
pub use resolve_parser_expression as resolveParserExpression;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    operation: String,
    args: Vec<Value>,
}

fn process(input: &[u8]) -> Resolution {
    if input.len() > MAX_INPUT || !input.trim_ascii_start().starts_with(b"{") {
        return Err(Failure::Usage);
    }
    let req: Request = serde_json::from_slice(input).map_err(|_| Failure::Usage)?;
    match (req.operation.as_str(), req.args.as_slice()) {
        ("hasParserExpression", [Value::String(text)]) => {
            Ok(Some(has_parser_expression(text).to_string()))
        }
        ("resolveDslData", [data, Value::String(path)]) => {
            path::Selector::parse(path)?.resolve(data)
        }
        (
            "resolveParserExpression",
            [Value::String(text)] | [Value::String(text), Value::Object(_)],
        ) => source(text),
        _ => Err(Failure::Usage),
    }
}

fn envelope(result: Resolution) -> (u8, Vec<u8>) {
    let (status, value, error) = match result {
        Ok(value) => (0, value, Value::Null),
        Err(failure) => {
            let (code, stage, message) = failure.info();
            let mut error = json!({"code":code,"stage":stage,"message":message});
            if let Failure::PathAt(pos) | Failure::RegexLimit(pos) | Failure::RegexSyntax(pos) =
                failure
            {
                error["position"] = json!(pos);
            }
            let status = if matches!(failure, Failure::Usage) {
                2
            } else {
                1
            };
            (status, None, error)
        }
    };
    let response = json!({"ok":status==0,"value":value,"error":error,
        "metadata":{"implementation":"rust","version":env!("CARGO_PKG_VERSION"),"network":false}});
    (status, response.to_string().into_bytes())
}

/// Retorna o código do processo e um único envelope JSON UTF-8.
pub fn execute(input: &[u8]) -> (u8, Vec<u8>) {
    envelope(catch_unwind(|| process(input)).unwrap_or(Err(Failure::Internal)))
}
