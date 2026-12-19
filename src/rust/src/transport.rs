// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Adaptador HTTP opcional. Uma chamada síncrona, uma requisição no máximo.
//! Confie apenas em opções fornecidas pelo consumidor, nunca pela própria expressão.
//! allowedOrigin usa a origem canônica sem barra. allowPost habilita POST.
//! env é um mapa explícito. timeoutMs aceita de 1 a 30000 e tem padrão 30000.
//! JSON e XML aceitam até 1 MiB de resposta. HEAD descarta a resposta após os headers.
use crate::{
    Callback,
    Failure::{self, Cancelled, Expression, Fetch, Parse, Timeout, Unsupported},
    MAX_INPUT, Resolution, Trace,
    path::Selector,
};
use reqwest::{
    Client, Method, Response,
    header::{CONTENT_TYPE, HeaderMap, HeaderName, HeaderValue},
};
use serde_json::{Map, Value, json};
use std::{
    collections::HashSet,
    time::{Duration, Instant},
};
use url::Url;

/// Sinal compartilhável de uso único. Cancelar não desfaz efeitos já recebidos pelo servidor.
#[derive(Clone)]
pub struct Cancellation(tokio::sync::watch::Sender<bool>);
impl Default for Cancellation {
    fn default() -> Self {
        Self(tokio::sync::watch::channel(false).0)
    }
}
impl Cancellation {
    /// Interrompe a espera e impede o envio se já cancelada na entrada.
    pub fn cancel(&self) {
        self.0.send_replace(true);
    }
}

/// Variante síncrona com cancelamento externo, sem leitura implícita do ambiente.
pub fn resolve_cancellable(
    text: &str,
    options: &Map<String, Value>,
    callback: Callback<'_>,
    signal: &Cancellation,
) -> Option<String> {
    let mut trace = Trace::default();
    let result = crate::source(text, Some(options), &mut trace, Some(signal));
    crate::notify(&trace, callback);
    crate::report(result, callback)
}

fn sensitive(name: &str) -> bool {
    matches!(
        name,
        "authorization"
            | "proxy-authorization"
            | "cookie"
            | "set-cookie"
            | "set-cookie2"
            | "x-api-key"
            | "x-auth-token"
    )
}

fn scalar(v: &Value) -> Result<String, Failure> {
    match v {
        Value::String(s) => Ok(s.clone()),
        Value::Number(_) | Value::Bool(_) => Ok(v.to_string()),
        _ => Err(Expression),
    }
}

struct Plan {
    url: Url,
    method: Method,
    metadata: bool,
    headers: HeaderMap,
    private: HashSet<String>,
    body: Option<String>,
}

impl Plan {
    /// Verifica autorização e compõe os canais do pedido antes de criar o cliente.
    fn prepare(
        mut url: Url,
        request: Value,
        options: &Map<String, Value>,
    ) -> Result<Self, Failure> {
        if options.get("allowedOrigin").and_then(Value::as_str)
            != Some(url.origin().ascii_serialization().as_str())
        {
            return Err(Unsupported);
        }
        let logical = request["method"].as_str().unwrap_or("GET");
        let metadata = logical == "HEAD";
        let mut headers = HeaderMap::new();
        let mut private = HashSet::new();
        if let Some(map) = request["headers"].as_object() {
            for (k, v) in map {
                let key = HeaderName::from_bytes(k.as_bytes()).map_err(|_| Expression)?;
                if matches!(
                    key.as_str(),
                    "connection"
                        | "host"
                        | "content-length"
                        | "transfer-encoding"
                        | "upgrade"
                        | "trailer"
                        | "te"
                        | "expect"
                        | "proxy-connection"
                ) || headers.contains_key(&key)
                {
                    return Err(Expression);
                }
                let secret = sensitive(key.as_str()) || !v.is_string();
                let raw = match v.as_str() {
                    Some(s) => s,
                    None => options
                        .get("env")
                        .and_then(|env| env.get(v["env"].as_str()?))
                        .and_then(Value::as_str)
                        .ok_or(Unsupported)?,
                };
                let mut value = HeaderValue::from_str(raw).map_err(|_| Expression)?;
                if secret {
                    private.insert(key.as_str().to_owned());
                    value.set_sensitive(true)
                }
                headers.insert(key, value);
            }
        }
        let post = logical == "POST"
            || (metadata && (!private.is_empty() || request.get("body").is_some()));
        if post && options.get("allowPost").and_then(Value::as_bool) != Some(true) {
            return Err(Unsupported);
        }
        let method = if post {
            Method::POST
        } else if metadata {
            Method::HEAD
        } else {
            Method::GET
        };
        if let Some(query) = request["query"].as_object() {
            for (name, value) in query {
                url.query_pairs_mut().append_pair(name, &scalar(value)?);
            }
        }
        url.set_fragment(None);
        let body = if let Some(body) = request.get("body") {
            let value = &body["value"];
            let (mime, text) = match body["encoding"].as_str() {
                Some("json") => ("application/json", value.to_string()),
                Some("text") => (
                    "text/plain;charset=UTF-8",
                    value.as_str().ok_or(Expression)?.to_owned(),
                ),
                Some("form") => {
                    let mut out = url::form_urlencoded::Serializer::new(String::new());
                    for (k, v) in value.as_object().ok_or(Expression)? {
                        out.append_pair(k, &scalar(v)?);
                    }
                    ("application/x-www-form-urlencoded", out.finish())
                }
                _ => return Err(Expression),
            };
            headers
                .entry(CONTENT_TYPE)
                .or_insert(HeaderValue::from_static(mime));
            Some(text)
        } else {
            None
        };
        Ok(Self {
            url,
            method,
            metadata,
            headers,
            private,
            body,
        })
    }
}

/// Retém apenas campos públicos e preserva a ordem de valores repetidos.
fn metadata(response: &Response, private: &HashSet<String>) -> Value {
    let mut headers = Map::new();
    for key in response.headers().keys() {
        let name = key.as_str();
        if sensitive(name) || private.contains(name) {
            continue;
        }
        let values: Vec<_> = response
            .headers()
            .get_all(key)
            .iter()
            .filter_map(|v| v.to_str().ok())
            .collect();
        if !values.is_empty() {
            headers.insert(name.into(), Value::String(values.join(", ")));
        }
    }
    let mut url = response.url().clone();
    url.set_query(None);
    url.set_fragment(None);
    json!({"url":url.as_str(),"status":response.status().as_u16(),"headers":headers,"redirected":false})
}

enum Payload {
    Json(Value),
    Xml(String),
}

async fn fetch(plan: Plan, trace: &mut Trace) -> Result<Payload, Failure> {
    let client = Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .retry(reqwest::retry::never())
        .http1_only()
        .pool_max_idle_per_host(0)
        .build()
        .map_err(|_| Fetch)?;
    let mut req = client.request(plan.method, plan.url).headers(plan.headers);
    if let Some(body) = plan.body {
        req = req.body(body)
    }
    trace.network = true;
    let mut response = req
        .send()
        .await
        .map_err(|err| if err.is_timeout() { Timeout } else { Fetch })?;
    if plan.metadata {
        if matches!(response.status().as_u16(), 405 | 501) {
            trace.warning = Some("HEAD_UNAVAILABLE")
        }
        let data = metadata(&response, &plan.private);
        drop(response);
        return Ok(Payload::Json(data));
    }
    if !response.status().is_success() {
        return Err(Fetch);
    }
    let mime = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|h| h.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if response
        .content_length()
        .is_some_and(|n| n > MAX_INPUT as u64)
    {
        return Err(Parse);
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| Fetch)? {
        if chunk.len() > MAX_INPUT - bytes.len() {
            return Err(Parse);
        }
        bytes.extend_from_slice(&chunk)
    }
    if matches!(mime.as_str(), "text/xml" | "application/xml") || mime.ends_with("+xml") {
        return String::from_utf8(bytes)
            .map(Payload::Xml)
            .map_err(|_| Parse);
    }
    if mime.is_empty() || mime == "application/json" || mime.ends_with("+json") {
        return serde_json::from_slice(&bytes)
            .map(Payload::Json)
            .map_err(|_| Parse);
    }
    Err(Parse)
}

/// Um prazo para o transporte inteiro. O runtime isolado não aninha block_on do consumidor.
pub(crate) fn resolve(
    url: Url,
    request: Value,
    selector: Selector,
    options: &Map<String, Value>,
    trace: &mut Trace,
    signal: Option<&Cancellation>,
) -> Resolution {
    let start = Instant::now();
    let ms = match options.get("timeoutMs") {
        None => 30_000,
        Some(v) => v
            .as_u64()
            .filter(|n| (1..=30_000).contains(n))
            .ok_or(Expression)?,
    };
    let deadline = start + Duration::from_millis(ms);
    let plan = Plan::prepare(url, request, options)?;
    let signal = signal.cloned().unwrap_or_default();
    let mut watch = signal.0.subscribe();
    if *watch.borrow() {
        return Err(Cancelled);
    }
    let result = std::thread::scope(|scope| {
        std::thread::Builder::new()
            .spawn_scoped(scope, || {
                let runtime = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .map_err(|_| Fetch)?;
                let response = runtime.block_on(async {
                    if Instant::now() >= deadline {
                        return Err(Timeout);
                    }
                    tokio::select! {
                        biased;
                        _=watch.changed()=>Err(Cancelled),
                        _=tokio::time::sleep_until(deadline.into())=>Err(Timeout),
                        result=fetch(plan,trace)=>result,
                    }
                });
                runtime.shutdown_background();
                response
            })
            .map_err(|_| Failure::Internal)?
            .join()
            .map_err(|_| Failure::Internal)?
    });
    trace.duration = Some(start.elapsed().as_millis() as u64);
    match result? {
        Payload::Json(data) => selector.resolve(&data),
        Payload::Xml(data) => selector.resolve_xml(&data),
    }
}
