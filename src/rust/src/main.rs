// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use std::io::{self, Read, Write};
use std::process::ExitCode;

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
    let (code, mut output) = dslens::execute(&input);
    output.push(b'\n');
    if io::stdout().lock().write_all(&output).is_err() {
        return ExitCode::FAILURE;
    }
    ExitCode::from(code)
}
