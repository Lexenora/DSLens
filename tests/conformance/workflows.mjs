/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF §14.1 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';

/** Lê os documentos versionados sem executar comandos definidos pelo YAML. */
async function workflow(name) {
  return parse(await readFile(`.github/workflows/${name}.yml`, 'utf8'));
}

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const tests = await workflow('tests');
const release = await workflow('release');
const pages = await workflow('pages');

// A CI precisa propagar a falha do mesmo executor determinístico usado localmente.
assert.equal(pkg.scripts.test, 'npm run agent:verify && node scripts/test/run.mjs');
assert.ok(Object.hasOwn(tests.on, 'push'), 'CI sem gatilho de push');
assert.ok(Object.hasOwn(tests.on, 'workflow_dispatch'), 'CI sem gatilho manual');
assert.ok(tests.on.push?.['paths-ignore']?.includes('**/*.md'),
  'documentação Markdown isolada não deve disparar a CI');
const job = tests.jobs.test;
const step = job.steps.find(item => item.run === 'npm test');
assert.ok(step, 'CI deve executar npm test');
const installCheck = job.steps.find(item => item.run === 'npm run npm:verify');
assert.ok(installCheck && job.steps.indexOf(installCheck) > job.steps.indexOf(step),
  'CI deve verificar a instalação do pacote após os testes');
assert.ok(!installCheck.if && !installCheck['continue-on-error']);
assert.equal(pkg.scripts['npm:verify'], 'node scripts/release/flow.mjs npm-verify');
for (const scope of [tests, job, step]) {
  assert.ok(!scope['continue-on-error'], 'falha de teste ignorada');
  assert.notEqual(String(scope.env?.DSLENS_TEST_REAL), '1',
    'CI determinística não usa APIs reais');
}
assert.ok(release.on?.release?.types?.includes('published'),
  'workflow npm não reage a release publicada');
assert.deepEqual(Object.keys(pages.on), ['workflow_dispatch'],
  'publicação Pages deve ser exclusivamente manual');
assert.equal(pages.permissions?.pages, 'write');
assert.equal(pages.permissions?.contents, 'read');

// A prova nativa deve consumir os dois binários do mesmo build em cada sistema.
const rust = tests.jobs.rust;
assert.deepEqual(rust.strategy.matrix.os, ['ubuntu-latest', 'windows-latest', 'macos-latest']);
assert.equal(rust['runs-on'], '${{ matrix.os }}');
assert.equal(rust.env.CARGO_TARGET_DIR, '${{ github.workspace }}/.runtime/rust-ci');
assert.equal(rust.env.npm_config_cache, '${{ github.workspace }}/.runtime/rust-npm-cache');
assert.match(rust.env.RUSTUP_TOOLCHAIN, /^\d+\.\d+\.\d+$/u);
assert.equal(tests.permissions.contents, 'read');
for (const scope of [rust, ...rust.steps]) {
  assert.ok(!scope.if && !scope['continue-on-error'], 'verificação nativa opcional');
}
assert.deepEqual(rust.steps.map(s => s.run).filter(Boolean), [
  `rustup toolchain install ${rust.env.RUSTUP_TOOLCHAIN} --profile minimal`,
  'rustc -vV',
  'cargo test --locked --manifest-path src/rust/Cargo.toml',
  'cargo test --locked --features http --manifest-path src/rust/Cargo.toml',
  'cargo build --locked --features http --manifest-path src/rust/Cargo.toml',
  'python -I -B tests/conformance/rust_native.py',
  'python -I -B tests/conformance/rust_python.py',
  'npm ci --prefix src/rust/bindings/node --ignore-scripts --no-audit --no-fund',
  'node tests/conformance/rust_node.mjs',
  'python -I -B tests/conformance/rust_clients.py',
  'cargo test --locked --manifest-path src/rust/bindings/process/Cargo.toml',
  'cargo build --locked --manifest-path src/rust/bindings/process/Cargo.toml',
  'python -I -B tests/conformance/rust_process.py',
  'cargo build --release --locked --features http --manifest-path src/rust/Cargo.toml',
  'cargo build --release --locked --manifest-path src/rust/bindings/process/Cargo.toml',
  'python -I -B tests/conformance/rust_distribution.py',
]);
