// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Contrato e propriedade de memória em include/dslens.h.
pub mod client;
use std::panic::catch_unwind;
use std::ptr;

#[repr(C)]
#[derive(Default)]
pub struct DslensBuffer {
    pub data: *mut u8,
    pub len: usize,
}

#[unsafe(no_mangle)]
pub extern "C" fn dslens_abi_version() -> u32 {
    1
}

/// # Safety
/// Entrada legível durante a chamada. Saída exclusiva, inicializada com zeros,
/// alinhada e sem sobreposição com a entrada.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_execute_v1(
    input: *const u8,
    len: usize,
    out: *mut DslensBuffer,
) -> i32 {
    if out.is_null() || !out.is_aligned() || (len != 0 && input.is_null()) {
        return -1;
    }
    let out = unsafe { &mut *out };
    if !out.data.is_null() || out.len != 0 {
        return -1;
    }
    let result = catch_unwind(|| {
        let bytes = if len == 0 || len > crate::MAX_INPUT {
            &[][..]
        } else {
            unsafe { std::slice::from_raw_parts(input, len) }
        };
        let (code, body) = crate::execute(bytes);
        (code, body.into_boxed_slice())
    });
    let Ok((code, body)) = result else { return -2 };
    out.len = body.len();
    out.data = Box::into_raw(body).cast::<u8>();
    i32::from(code)
}

/// # Safety
/// Passe somente o descritor original e intacto devolvido por esta biblioteca
/// ou um descritor vazio. A liberação invalida todas as vistas da resposta.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dslens_free_v1(out: *mut DslensBuffer) {
    if out.is_null() || !out.is_aligned() {
        return;
    }
    let buffer = unsafe { std::mem::take(&mut *out) };
    if !buffer.data.is_null() {
        let raw = ptr::slice_from_raw_parts_mut(buffer.data, buffer.len);
        unsafe { drop(Box::from_raw(raw)) }
    }
}
