// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Fachada síncrona para os consumidores C e C++ em include/dslens_client.h.

use super::DslensBuffer;
use crate::{Data, Failure, MAX_INPUT, Resolution, Trace};
use serde_json::Value;
use std::ffi::c_void;
use std::panic::{AssertUnwindSafe, catch_unwind};

#[repr(C)]
#[derive(Clone, Copy)]
pub struct DslensView {
    pub data: *const u8,
    pub len: usize,
}

impl DslensView {
    /// Empresta bytes apenas pelo tempo da chamada ao observador.
    fn borrow(text: &str) -> Self {
        Self {
            data: text.as_ptr(),
            len: text.len(),
        }
    }

    /// # Safety
    /// O chamador mantém os bytes legíveis e imutáveis durante a consulta.
    unsafe fn text(&self) -> Result<&str, Failure> {
        if self.len == 0 {
            return Ok("");
        }
        if self.data.is_null() || self.len > MAX_INPUT {
            return Err(Failure::Usage);
        }
        let bytes = unsafe { std::slice::from_raw_parts(self.data, self.len) };
        std::str::from_utf8(bytes).map_err(|_| Failure::Usage)
    }
}

#[repr(C)]
pub struct DslensObserver {
    pub notify: Option<unsafe extern "C" fn(DslensView, DslensView, *mut c_void)>,
    pub context: *mut c_void,
}

impl DslensObserver {
    /// # Safety
    /// Callback C válido, síncrono e sem exceções através da ABI.
    unsafe fn emit(&self, message: &str, level: &str) {
        if let Some(callback) = self.notify {
            unsafe {
                callback(
                    DslensView::borrow(message),
                    DslensView::borrow(level),
                    self.context,
                )
            }
        }
    }
}

/// # Safety
/// Vista válida conforme dslens_client.h. Não consulta fontes ou ambiente.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_detect_v1(source: DslensView) -> i32 {
    catch_unwind(|| i32::from(unsafe { source.text() }.is_ok_and(crate::has_parser_expression)))
        .unwrap_or(0)
}

/// O perfil de fonte exige objeto de opções explícito ou vista vazia.
fn evaluate(kind: u32, first: &str, second: &str, trace: &mut Trace) -> Resolution {
    match kind {
        1 => {
            let value = serde_json::from_str::<Value>(first).map_err(|_| Failure::Parse)?;
            crate::resolve(Data::Json(&value), second)
        }
        2 => crate::resolve(Data::Xml(first), second),
        3 => {
            let options = if second.is_empty() {
                None
            } else {
                let value = serde_json::from_str::<Value>(second).map_err(|_| Failure::Usage)?;
                let Value::Object(map) = value else {
                    return Err(Failure::Usage);
                };
                Some(map)
            };
            crate::source(
                first,
                options.as_ref(),
                trace,
                #[cfg(feature = "http")]
                None,
            )
        }
        _ => Err(Failure::Usage),
    }
}

/// # Safety
/// Bytes de entrada legíveis e sem sobreposição com a saída exclusiva, alinhada
/// e zerada. O observador não pode invalidar as vistas ou tocar na saída.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_resolve_v1(
    kind: u32,
    first: DslensView,
    second: DslensView,
    observer: DslensObserver,
    out: *mut DslensBuffer,
) -> i32 {
    if out.is_null()
        || !out.is_aligned()
        || (first.len != 0 && first.data.is_null())
        || (second.len != 0 && second.data.is_null())
    {
        return -1;
    }
    let out = unsafe { &mut *out };
    if !out.data.is_null() || out.len != 0 {
        return -1;
    }
    catch_unwind(AssertUnwindSafe(|| {
        let mut trace = Trace::default();
        let result = (|| {
            if first.len.saturating_add(second.len) > MAX_INPUT {
                return Err(Failure::Usage);
            }
            let (a, b) = unsafe { (first.text()?, second.text()?) };
            evaluate(kind, a, b, &mut trace)
        })();
        if let Some(message) = trace.warning {
            unsafe { observer.emit(message, "warning") };
        }
        match result {
            Ok(Some(value)) => {
                let bytes = value.into_bytes().into_boxed_slice();
                out.len = bytes.len();
                out.data = Box::into_raw(bytes).cast::<u8>();
                0
            }
            Ok(None) => 0,
            Err(failure) => {
                unsafe { observer.emit(failure.info().0, "error") };
                if matches!(failure, Failure::Usage) {
                    2
                } else {
                    1
                }
            }
        }
    }))
    .unwrap_or(-2)
}
