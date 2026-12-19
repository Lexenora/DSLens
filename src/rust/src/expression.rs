// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use crate::{
    Failure::{self, Expression, Source},
    path::Selector,
};
use serde_json::Value;

fn valid_request(value: &Value) -> bool {
    let Some(map) = value.as_object() else {
        return false;
    };
    if map
        .keys()
        .any(|k| !matches!(k.as_str(), "method" | "query" | "body" | "headers"))
    {
        return false;
    }
    let method = match map.get("method") {
        None => "GET",
        Some(Value::String(s)) if matches!(s.as_str(), "GET" | "POST" | "HEAD") => s.as_str(),
        _ => return false,
    };
    if let Some(query) = map.get("query") {
        let Some(query) = query.as_object() else {
            return false;
        };
        if !query
            .values()
            .all(|v| v.is_boolean() || v.is_number() || v.is_string())
        {
            return false;
        }
    }
    if let Some(headers) = map.get("headers") {
        let Some(headers) = headers.as_object() else {
            return false;
        };
        for (key, item) in headers {
            if matches!(
                key.to_ascii_lowercase().as_str(),
                "host" | "connection" | "transfer-encoding" | "content-length"
            ) {
                return false;
            }
            if !item.is_string()
                && !item
                    .as_object()
                    .is_some_and(|m| m.len() == 1 && m.get("env").is_some_and(Value::is_string))
            {
                return false;
            }
        }
    }
    if let Some(body) = map.get("body") {
        return method != "GET"
            && matches!(
                body.get("encoding").and_then(Value::as_str),
                Some("json" | "form" | "text")
            )
            && body.get("value").is_some();
    }
    true
}

/// Consome exatamente um objeto JSON. Chaves entre aspas fazem parte do conteúdo.
pub(crate) fn parse(text: &str) -> Result<(url::Url, Option<Value>, &str, Selector), Failure> {
    if text.len() > crate::MAX_INPUT {
        return Err(Expression);
    }
    let rest = text.strip_prefix(OPEN).ok_or(Expression)?.trim_start();
    let mut chars = rest.chars();
    let quote = chars
        .next()
        .filter(|c| matches!(c, '\'' | '"'))
        .ok_or(Expression)?;
    let (raw, tail) = chars.as_str().split_once(quote).ok_or(Expression)?;
    let host = raw
        .strip_prefix("https://")
        .or_else(|| raw.strip_prefix("http://"))
        .ok_or(Source)?;
    let url = url::Url::parse(raw).map_err(|_| Source)?;
    if host.starts_with('/')
        || raw.contains('\\')
        || raw.chars().any(|c| c.is_control() || c.is_whitespace())
        || !url.has_host()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(Source);
    }
    let mut rest = tail.trim_start();
    if rest.contains(OPEN) || raw.contains(OPEN) {
        return Err(Expression);
    }
    let request = if let Some(next) = rest.strip_prefix(';') {
        let next = next.trim_start();
        let json = next.strip_prefix("request=").unwrap_or(next).trim_start();
        let mut values = serde_json::Deserializer::from_str(json).into_iter::<Value>();
        let req = values
            .next()
            .and_then(Result::ok)
            .filter(valid_request)
            .ok_or(Expression)?;
        rest = json[values.byte_offset()..].trim_start();
        Some(req)
    } else {
        None
    };
    let path = rest.strip_prefix('}').ok_or(Expression)?;
    let selector = Selector::parse(path)?;
    Ok((url, request, path, selector))
}

pub(crate) const OPEN: &str = "${";

#[cfg(test)]
mod tests {
    #[test]
    fn request_v2() {
        let vectors: serde_json::Value =
            serde_json::from_str(include_str!("../../../tests/conformance/request-v2.json"))
                .unwrap();
        for case in vectors["cases"].as_array().unwrap() {
            let (_, req, path, _) = super::parse(case["input"].as_str().unwrap()).unwrap();
            let expected = &case["expected"];
            assert_eq!(req.is_some(), !expected["request"].is_null());
            assert_eq!(path, expected["path"]);
            assert_eq!(
                req.as_ref()
                    .and_then(|v| v["method"].as_str())
                    .unwrap_or("GET"),
                expected["method"]
            );
        }
        for input in vectors["invalid"].as_array().unwrap() {
            assert!(super::parse(input.as_str().unwrap()).is_err());
        }
    }
}
