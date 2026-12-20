// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use std::io::{self, Read, Write};
use std::process::ExitCode;

// A CLI pode escrever em um pipe com capacidade inferior ao envelope JSON.
// Finalize a linha e confirme a descarga antes de comunicar o status ao cliente.
fn write_response(mut writer: impl Write, output: &[u8]) -> io::Result<()> {
    for chunk in output.chunks(16 * 1024) {
        writer.write_all(chunk)?;
    }
    writer.write_all(b"\n")?;
    writer.flush()
}

fn main() -> ExitCode {
    let mut input = Vec::new();
    if std::env::args_os().len() != 1
        || io::stdin()
            .lock()
            .take(dslens::MAX_INPUT as u64 + 1)
            .read_to_end(&mut input)
            .is_err()
    {
        input.clear();
    }
    let (code, output) = dslens::execute(&input);
    if write_response(io::stdout().lock(), &output).is_err() {
        return ExitCode::FAILURE;
    }
    ExitCode::from(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct Pipe {
        bytes: Vec<u8>,
        fail_flush: bool,
    }

    impl Write for Pipe {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            assert!(bytes.len() <= 16 * 1024);
            let size = bytes.len().min(997);
            self.bytes.extend_from_slice(&bytes[..size]);
            Ok(size)
        }

        fn flush(&mut self) -> io::Result<()> {
            if self.fail_flush {
                return Err(io::ErrorKind::BrokenPipe.into());
            }
            Ok(())
        }
    }

    #[test]
    fn large_response_preserves_partial_writes_and_reports_flush_failure() {
        let mut pipe = Pipe::default();
        let mut body = "a🌍".repeat(16000).into_bytes();
        write_response(&mut pipe, &body).unwrap();
        body.push(b'\n');
        assert_eq!(pipe.bytes, body);
        pipe.fail_flush = true;
        let error = write_response(&mut pipe, b"{}").unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::BrokenPipe);
    }
}
