// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Adaptador estático de processo. Não vincula nem carrega a biblioteca do motor.
mod transport;
use serde_json::{Value, json};
use std::{
    ffi::c_void,
    panic::{AssertUnwindSafe, catch_unwind},
    ptr,
    time::{Duration, Instant},
};
const LIMIT: usize = 1 << 20;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct View {
    data: *const u8,
    len: usize,
}
impl View {
    /// # Safety
    /// Memória do consumidor legível e imutável até o retorno.
    unsafe fn text(&self) -> Result<&str, Error> {
        if self.len == 0 {
            return Ok("");
        }
        if self.len > LIMIT || self.data.is_null() {
            return Err(Error::Input);
        }
        std::str::from_utf8(unsafe { std::slice::from_raw_parts(self.data, self.len) })
            .map_err(|_| Error::Input)
    }
    fn from(s: &str) -> Self {
        Self {
            data: s.as_ptr(),
            len: s.len(),
        }
    }
}

#[repr(C)]
pub struct Config {
    path: View,
    sha256: View,
    timeout_ms: u32,
}
#[repr(C)]
pub struct Observer {
    notify: Option<unsafe extern "C" fn(View, View, *mut c_void)>,
    context: *mut c_void,
}

#[repr(C)]
#[derive(Default)]
pub struct Buffer {
    data: *mut u8,
    len: usize,
}
impl Buffer {
    fn empty(&self) -> bool {
        self.data.is_null() && self.len == 0
    }
    /// Transfere a caixa para o consumidor até a liberação por esta biblioteca.
    fn owned(bytes: Box<[u8]>) -> Self {
        let len = bytes.len();
        Self {
            data: Box::into_raw(bytes).cast(),
            len,
        }
    }
}
#[repr(C)]
#[derive(Default)]
pub struct Output {
    value: Buffer,
    envelope: Buffer,
}

#[derive(Debug)]
enum Error {
    Input,
    Parse,
    Artifact,
    Timeout,
    Process,
    Protocol,
}
struct Reply {
    status: i32,
    body: Value,
}
impl Error {
    /// Registra somente a etapa e o código estável. Nenhum texto do sistema operacional.
    fn reply(self) -> Reply {
        let (code, stage, status) = match self {
            Self::Input => ("INVALID_EXPRESSION", "input", 2),
            Self::Parse => ("PARSE_FAILED", "parse", 1),
            Self::Artifact => ("UNSUPPORTED_CAPABILITY", "artifact", 1),
            Self::Timeout => ("TIMEOUT", "process", 1),
            Self::Process => ("INTERNAL_FAILURE", "process", 1),
            Self::Protocol => ("INTERNAL_FAILURE", "protocol", 1),
        };
        Reply {
            status,
            body: json!({"ok":false,"value":null,
            "error":{"code":code,"stage":stage,"message":"Falha no adaptador de processo."},
            "metadata":{"implementation":"dslens-process","version":env!("CARGO_PKG_VERSION")}}),
        }
    }
}

/// Exige um único envelope de versão, tipos e status coerentes.
fn decode(status: i32, bytes: &[u8]) -> Result<Reply, Error> {
    let body: Value = serde_json::from_slice(bytes).map_err(|_| Error::Protocol)?;
    if !(0..=2).contains(&status)
        || body["ok"] != (status == 0)
        || !matches!(body.get("value"), Some(Value::String(_) | Value::Null))
        || body["metadata"]["implementation"] != "rust"
        || body["metadata"]["version"] != env!("CARGO_PKG_VERSION")
        || !body["metadata"]["network"].is_boolean()
        || (status == 0 && body.get("error") != Some(&Value::Null))
        || (status != 0
            && (!body["value"].is_null()
                || ["code", "stage", "message"]
                    .iter()
                    .any(|k| !body["error"][*k].is_string())))
    {
        return Err(Error::Protocol);
    }
    Ok(Reply { status, body })
}

/// Mantém a ordem dos argumentos e não deduz formato a partir do dado.
fn encode(kind: u32, first: &str, second: &str) -> Result<Vec<u8>, Error> {
    let value = match kind {
        0 if second.is_empty() => json!({"operation":"hasParserExpression","args":[first]}),
        1 | 2 => {
            let data = if kind == 1 {
                serde_json::from_str(first).map_err(|_| Error::Parse)?
            } else {
                Value::String(first.to_owned())
            };
            json!({"operation":"resolveDslData","format":if kind==1 {"json"} else {"xml"},"args":[data,second]})
        }
        3 => {
            let options = if second.is_empty() {
                json!({})
            } else {
                serde_json::from_str(second).map_err(|_| Error::Input)?
            };
            if !options.is_object() {
                return Err(Error::Input);
            }
            json!({"operation":"resolveParserExpression","args":[first,options]})
        }
        _ => return Err(Error::Input),
    };
    let bytes = serde_json::to_vec(&value).map_err(|_| Error::Input)?;
    if bytes.len() > LIMIT {
        return Err(Error::Input);
    }
    Ok(bytes)
}

/// # Safety
/// Vistas válidas pelo tempo da execução síncrona.
unsafe fn dispatch(config: Config, kind: u32, a: View, b: View) -> Result<Reply, Error> {
    if !(1..=30000).contains(&config.timeout_ms)
        || a.len.saturating_add(b.len) > LIMIT
        || config.path.len > 32768
        || config.sha256.len != 64
    {
        return Err(Error::Input);
    }
    let deadline = Instant::now() + Duration::from_millis(config.timeout_ms.into());
    let input = encode(kind, unsafe { a.text()? }, unsafe { b.text()? })?;
    transport::request(
        unsafe { config.path.text()? },
        unsafe { config.sha256.text()? },
        &input,
        deadline,
    )
}

/// # Safety
/// Vistas e observador conforme dslens_process.h. Saída exclusiva, alinhada e zerada.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_process_v1(
    config: Config,
    kind: u32,
    a: View,
    b: View,
    observer: Observer,
    out: *mut Output,
) -> i32 {
    if out.is_null()
        || !out.is_aligned()
        || [a, b, config.path, config.sha256]
            .iter()
            .any(|v| v.len > 0 && v.data.is_null())
    {
        return -1;
    }
    let out = unsafe { &mut *out };
    if !out.value.empty() || !out.envelope.empty() {
        return -1;
    }
    catch_unwind(AssertUnwindSafe(|| {
        let reply = unsafe { dispatch(config, kind, a, b) }.unwrap_or_else(Error::reply);
        if let Some(cb) = observer.notify {
            for (msg, level) in [
                (&reply.body["metadata"]["warning"], "warning"),
                (&reply.body["error"]["code"], "error"),
            ] {
                if let Some(text) = msg.as_str() {
                    unsafe { cb(View::from(text), View::from(level), observer.context) }
                }
            }
        }
        let envelope = reply.body.to_string().into_bytes().into_boxed_slice();
        if let Some(text) = reply.body["value"].as_str() {
            out.value = Buffer::owned(text.as_bytes().into());
        }
        out.envelope = Buffer::owned(envelope);
        reply.status
    }))
    .unwrap_or(-2)
}

/// # Safety
/// Descritor original, intacto e exclusivo. Aceita ponteiro nulo ou descritor zerado.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_process_free_v1(out: *mut Output) {
    if out.is_null() || !out.is_aligned() {
        return;
    }
    let old = unsafe { std::mem::take(&mut *out) };
    for buf in [old.value, old.envelope] {
        if !buf.data.is_null() {
            unsafe {
                drop(Box::from_raw(ptr::slice_from_raw_parts_mut(
                    buf.data, buf.len,
                )))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn envelope() {
        let mut body = json!({"ok":true,"value":"ok","error":null,"metadata":{"implementation":"rust","version":env!("CARGO_PKG_VERSION"),"network":false}});
        assert!(decode(0, body.to_string().as_bytes()).is_ok());
        assert!(decode(1, body.to_string().as_bytes()).is_err());
        assert!(decode(0, format!("{body}{body}").as_bytes()).is_err());
        body["metadata"]["version"] = json!("other");
        assert!(decode(0, body.to_string().as_bytes()).is_err());
    }
    #[test]
    fn invalid_before_effects() {
        assert!(encode(1, "{", ".a").is_err());
        assert!(encode(3, "plain", "[]").is_err());
        assert!(encode(3, &"\0".repeat(LIMIT / 4), "").is_err());
        assert!(encode(0, "text", "").is_ok());
    }
}
