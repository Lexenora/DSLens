// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Resolução local por padrão. Com a feature http, o consumidor autoriza a origem
//! exata em allowedOrigin e autoriza POST por allowPost. Sem redirects e sem repetição.
#[cfg(feature = "http")]
mod transport;
#[cfg(feature = "http")]
pub use transport::{Cancellation, resolve_cancellable};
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
    Parse,
    Expression,
    Path,
    Source,
    Chain,
    Unsupported,
    Internal,
    #[cfg(feature = "http")]
    Fetch,
    #[cfg(feature = "http")]
    Timeout,
    #[cfg(feature = "http")]
    Cancelled,
    PathAt(usize),
    SelectTimeout,
    RegexLimit(usize),
    RegexSyntax(usize),
}

impl Failure {
    fn info(&self) -> (&'static str, &'static str, &'static str) {
        match self {
            Self::Parse => (
                "PARSE_FAILED",
                "parse",
                "Documento inválido ou limite excedido.",
            ),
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
            Self::SelectTimeout => ("TIMEOUT", "select", "Prazo da consulta excedido."),
            Self::RegexLimit(_) => ("REGEX_LIMIT", "regex", "Limite de trabalho excedido."),
            Self::RegexSyntax(_) => ("INVALID_PATH", "regex", "Padrão ou flags inválidos."),
            #[cfg(feature = "http")]
            Self::Fetch => ("FETCH_FAILED", "fetch", "Falha ao obter a fonte."),
            #[cfg(feature = "http")]
            Self::Timeout => ("TIMEOUT", "fetch", "Prazo excedido."),
            #[cfg(feature = "http")]
            Self::Cancelled => ("CANCELLED", "fetch", "Pedido cancelado."),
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
#[derive(Default)]
struct Trace {
    network: bool,
    warning: Option<&'static str>,
    duration: Option<u64>,
}

/// A análise e a compilação sempre precedem a leitura de opções e efeitos de rede.
fn source(
    text: &str,
    options: Option<&Map<String, Value>>,
    trace: &mut Trace,
    #[cfg(feature = "http")] cancel: Option<&Cancellation>,
) -> Resolution {
    if !text.contains(expression::OPEN) {
        return Ok(Some(text.into()));
    }
    let parsed = expression::parse(text)?;
    #[cfg(feature = "http")]
    {
        let (url, request, _, selector) = parsed;
        transport::resolve(
            url,
            request.unwrap_or_else(|| json!({})),
            selector,
            options.ok_or(Failure::Unsupported)?,
            trace,
            cancel,
        )
    }
    #[cfg(not(feature = "http"))]
    {
        let _ = (parsed, options, trace);
        Err(Failure::Unsupported)
    }
}

fn notify(trace: &Trace, callback: Callback<'_>) {
    if let (Some(cb), Some(msg)) = (callback, trace.warning) {
        let _ = catch_unwind(AssertUnwindSafe(|| cb(msg, "warning")));
    }
}

/// Detecta a expressão inteira sem consultar a rede ou o ambiente.
pub fn has_parser_expression(text: &str) -> bool {
    expression::parse(text).is_ok()
}
/// O formato é explícito. Uma string JSON nunca ativa o parser XML.
pub enum Data<'a> {
    Json(&'a Value),
    Xml(&'a str),
}
impl<'a> From<&'a Value> for Data<'a> {
    fn from(value: &'a Value) -> Self {
        Self::Json(value)
    }
}

fn resolve(data: Data<'_>, path: &str) -> Resolution {
    let selector = path::Selector::parse(path)?;
    match data {
        Data::Json(value) => selector.resolve(value),
        Data::Xml(text) => selector.resolve_xml(text),
    }
}

/// Executa a seleção local síncrona e comunica falhas sem revelar o dado.
pub fn resolve_dsl_data<'a>(
    data: impl Into<Data<'a>>,
    path: &str,
    callback: Callback<'_>,
) -> Option<String> {
    report(resolve(data.into(), path), callback)
}
/// Preserva texto simples e informa capacidade ausente quando a fonte exige rede.
pub fn resolve_parser_expression(
    text: &str,
    options: Option<&Map<String, Value>>,
    callback: Callback<'_>,
) -> Option<String> {
    let mut trace = Trace::default();
    let result = source(
        text,
        options,
        &mut trace,
        #[cfg(feature = "http")]
        None,
    );
    notify(&trace, callback);
    report(result, callback)
}
pub use has_parser_expression as hasParserExpression;
pub use resolve_dsl_data as resolveDslData;
pub use resolve_parser_expression as resolveParserExpression;

#[derive(Deserialize, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Format {
    #[default]
    Json,
    Xml,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    operation: String,
    args: Vec<Value>,
    #[serde(default)]
    format: Format,
}

fn process(input: &[u8], trace: &mut Trace) -> Resolution {
    if input.len() > MAX_INPUT || !input.trim_ascii_start().starts_with(b"{") {
        return Err(Failure::Usage);
    }
    let req: Request = serde_json::from_slice(input).map_err(|_| Failure::Usage)?;
    if req.format == Format::Xml {
        return match (req.operation.as_str(), req.args.as_slice()) {
            ("resolveDslData", [Value::String(xml), Value::String(path)]) => {
                resolve(Data::Xml(xml), path)
            }
            _ => Err(Failure::Usage),
        };
    }
    match (req.operation.as_str(), req.args.as_slice()) {
        ("hasParserExpression", [Value::String(text)]) => {
            Ok(Some(has_parser_expression(text).to_string()))
        }
        ("resolveDslData", [data, Value::String(path)]) => resolve(Data::Json(data), path),
        (
            "resolveParserExpression",
            [Value::String(text)] | [Value::String(text), Value::Object(_)],
        ) => source(
            text,
            req.args.get(1).and_then(Value::as_object),
            trace,
            #[cfg(feature = "http")]
            None,
        ),
        _ => Err(Failure::Usage),
    }
}

fn envelope(result: Resolution, trace: Trace) -> (u8, Vec<u8>) {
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
    let mut response = json!({"ok":status==0,"value":value,"error":error,
        "metadata":{"implementation":"rust","version":env!("CARGO_PKG_VERSION"),"network":trace.network}});
    if let Some(msg) = trace.warning {
        response["metadata"]["warning"] = json!(msg)
    }
    if let Some(ms) = trace.duration {
        response["metadata"]["durationMs"] = json!(ms)
    }
    (status, response.to_string().into_bytes())
}

/// Retorna o código do processo e um único envelope JSON UTF-8.
pub fn execute(input: &[u8]) -> (u8, Vec<u8>) {
    let mut trace = Trace::default();
    let result = catch_unwind(AssertUnwindSafe(|| process(input, &mut trace)))
        .unwrap_or(Err(Failure::Internal));
    envelope(result, trace)
}
