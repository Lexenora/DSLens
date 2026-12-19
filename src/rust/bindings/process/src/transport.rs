// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Somente a CLI verificada recebe bytes. Não há shell, procura no PATH ou repetição.
use crate::{Error, Reply, decode};
use ring::digest::{Context, SHA256};
use std::{
    fs::File,
    io::{Read, Write},
    path::Path,
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const MAX_OUTPUT: u64 = 16 << 20;
const PROBE: &[u8] = br#"{"operation":"hasParserExpression","args":["plain"]}"#;

/// Admite executáveis nativos de 64 bits nos dois alvos candidatos.
fn executable(header: &[u8]) -> bool {
    if !cfg!(any(target_arch = "x86_64", target_arch = "aarch64")) || header.len() < 64 {
        return false;
    }
    let arm = cfg!(target_arch = "aarch64");
    let word = |offset: usize| u16::from_le_bytes(header[offset..offset + 2].try_into().unwrap());
    let dword = |offset: usize| u32::from_le_bytes(header[offset..offset + 4].try_into().unwrap());
    if cfg!(windows) {
        let pe = dword(60) as usize;
        header.starts_with(b"MZ")
            && pe <= header.len() - 26
            && dword(pe) == 0x4550
            && word(pe + 4) == if arm { 0xaa64 } else { 0x8664 }
            && word(pe + 22) & 0x2000 == 0
            && word(pe + 24) == 0x20b
    } else if cfg!(target_os = "linux") {
        header.starts_with(b"\x7fELF\x02\x01")
            && matches!(word(16), 2 | 3)
            && word(18) == if arm { 183 } else { 62 }
    } else {
        cfg!(target_os = "macos")
            && dword(0) == 0xfeedfacf
            && dword(12) == 2
            && dword(4) == if arm { 0x100000c } else { 0x1000007 }
    }
}

/// Só aceita arquivo regular local em diretório confiável e caminho físico explícito.
fn verify(path: &Path, expected: &str, end: Instant) -> Result<(), Error> {
    if !path.is_absolute()
        || expected.len() != 64
        || !path.is_file()
        || (cfg!(windows) && path.extension().and_then(|v| v.to_str()) != Some("exe"))
    {
        return Err(Error::Artifact);
    }
    let physical = path.canonicalize().map_err(|_| Error::Artifact)?;
    let actual = physical.to_str().ok_or(Error::Artifact)?;
    let actual = if cfg!(windows) {
        actual.strip_prefix(r"\\?\").unwrap_or(actual)
    } else {
        actual
    };
    if Path::new(actual) != path {
        return Err(Error::Artifact);
    }
    let mut file = File::open(path).map_err(|_| Error::Artifact)?;
    let mut bytes = [0u8; 16384];
    let mut hash = Context::new(&SHA256);
    let mut total = 0;
    loop {
        if Instant::now() >= end {
            return Err(Error::Timeout);
        }
        let n = file.read(&mut bytes).map_err(|_| Error::Artifact)?;
        if n == 0 {
            break;
        }
        if total == 0 && !executable(&bytes[..n]) {
            return Err(Error::Artifact);
        }
        total += n;
        if total > 256 << 20 {
            return Err(Error::Artifact);
        }
        hash.update(&bytes[..n]);
    }
    let digest = hash
        .finish()
        .as_ref()
        .iter()
        .map(|v| format!("{v:02x}"))
        .collect::<String>();
    if total == 0 || digest != expected {
        return Err(Error::Artifact);
    }
    Ok(())
}

/// Encerra e recolhe o processo em qualquer saída antecipada, inclusive panic.
struct Running(Child);
impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// Leitura e escrita independentes impedem bloqueio mútuo nos pipes.
fn run(path: &Path, input: &[u8], end: Instant) -> Result<Reply, Error> {
    if Instant::now() >= end {
        return Err(Error::Timeout);
    }
    let child = Command::new(path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| Error::Process)?;
    thread::scope(|scope| {
        let mut running = Running(child);
        let mut stdin = running.0.stdin.take().ok_or(Error::Process)?;
        let stdout = running.0.stdout.take().ok_or(Error::Process)?;
        let writer = thread::Builder::new()
            .spawn_scoped(scope, move || stdin.write_all(input))
            .map_err(|_| Error::Process)?;
        let reader = thread::Builder::new()
            .spawn_scoped(scope, move || {
                let mut bytes = Vec::new();
                stdout
                    .take(MAX_OUTPUT + 1)
                    .read_to_end(&mut bytes)
                    .map(|_| bytes)
            })
            .map_err(|_| Error::Process)?;
        let status = loop {
            if Instant::now() >= end {
                return Err(Error::Timeout);
            }
            if let Some(status) = running.0.try_wait().map_err(|_| Error::Process)? {
                break status;
            }
            thread::sleep(Duration::from_millis(2));
        };
        writer
            .join()
            .map_err(|_| Error::Process)?
            .map_err(|_| Error::Process)?;
        let bytes = reader
            .join()
            .map_err(|_| Error::Process)?
            .map_err(|_| Error::Process)?;
        if bytes.len() as u64 > MAX_OUTPUT {
            return Err(Error::Protocol);
        }
        decode(status.code().ok_or(Error::Process)?, &bytes)
    })
}

/// Uma sondagem local sem efeitos precede o único envio da operação real.
pub fn request(path: &str, digest: &str, input: &[u8], end: Instant) -> Result<Reply, Error> {
    let path = Path::new(path);
    verify(path, digest, end)?;
    let probe = run(path, PROBE, end)?;
    if probe.status != 0
        || probe.body["value"] != "false"
        || probe.body["metadata"]["network"] != false
    {
        return Err(Error::Protocol);
    }
    run(path, input, end)
}
