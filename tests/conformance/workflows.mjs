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
// O operador inicia a mesma suíte sem parametrizar comandos nem interromper a CI de push.
assert.deepEqual(Object.keys(tests.on).sort(), ['push', 'workflow_dispatch']);
assert.equal(tests.on.workflow_dispatch, null);
assert.deepEqual(tests.permissions, { contents: 'read' });
assert.deepEqual(tests.concurrency, {
  group: 'tests-${{ github.event_name }}-${{ github.ref }}',
  'cancel-in-progress': "${{ github.event_name == 'push' }}",
});
assert.deepEqual(Object.keys(tests.jobs).sort(), ['rust', 'test']);
for (const [id, minutes] of [['test', 10], ['rust', 25]]) {
  const profile = tests.jobs[id];
  assert.ok(!Object.hasOwn(profile, 'permissions') && !Object.hasOwn(profile, 'concurrency'));
  assert.equal(profile['timeout-minutes'], minutes);
  assert.equal(profile.strategy['fail-fast'], false);
  const checkouts = profile.steps.filter(step => step.uses?.startsWith('actions/checkout@'));
  assert.deepEqual(checkouts, [{ uses: 'actions/checkout@v6', with: { 'persist-credentials': false } }]);
}
assert.equal(tests.jobs.test['runs-on'], 'ubuntu-latest');
assert.deepEqual(tests.jobs.test.strategy.matrix, { node: ['20.19.0', '22'], python: ['3.11', '3.14'] });
assert.ok(tests.on.push?.['paths-ignore']?.includes('**/*.md'),
  'documentação Markdown isolada não deve disparar a CI');
const readme = await readFile('README.md', 'utf8');
const repository = 'https://github.com/Lexenora/DSLens';
assert.deepEqual(pkg.repository, { type: 'git', url: 'git+' + repository + '.git' });
assert.equal(pkg.bugs, repository + '/issues');
assert.equal(pkg.homepage, repository + '#readme');
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
for (const entry of [lock, lock.packages['']]) {
  assert.equal(entry.name, pkg.name);
  assert.equal(entry.version, pkg.version);
}
const workflowUrl = repository + '/actions/workflows/tests.yml';
assert.ok(readme.includes('[![Tests em dev](' + workflowUrl + '/badge.svg?branch=dev)](' +
  workflowUrl + '?query=branch%3Adev)'), 'indicador da branch dev ausente ou divergente');
const job = tests.jobs.test;
const step = job.steps.find(item => item.run === 'npm test');
assert.ok(step, 'CI deve executar npm test');
assert.equal(step.env?.DSLENS_BROWSER_EXECUTABLE, 'google-chrome',
  'CI deve executar a suíte do plugin no Chrome do runner Ubuntu');
const siteInstall = 'npm ci --prefix site --ignore-scripts --no-audit --no-fund';
const compiler = job.steps.find(item => item.run === siteInstall);
assert.ok(compiler && job.steps.indexOf(compiler) < job.steps.indexOf(step), 'CI sem compilador do site');
const clients = job.steps.find(item => item['working-directory'] === 'tests/conformance/frameworks');
assert.equal(clients?.run, 'npm ci --ignore-scripts --no-audit --no-fund');
assert.ok(job.steps.indexOf(clients) < job.steps.indexOf(step));
assert.equal(step.env?.DSLENS_FRAMEWORKS, '1');
const installCheck = job.steps.find(item => item.run === 'npm run npm:verify');
assert.ok(installCheck && job.steps.indexOf(installCheck) > job.steps.indexOf(step),
  'CI deve verificar a instalação do pacote após os testes');
// Mesmo um booleano false no YAML desativa a execução da etapa.
for (const scope of [job, clients, compiler, step, installCheck]) {
  assert.ok(!Object.hasOwn(scope, 'if'), 'a matriz, os testes e a instalação devem ser incondicionais');
}
assert.equal(pkg.scripts['npm:verify'], 'node scripts/release/flow.mjs npm-verify');
for (const scope of [tests, job, clients, compiler, step, installCheck]) {
  if (Object.hasOwn(scope, 'continue-on-error')) {
    assert.equal(scope['continue-on-error'], false, 'falha de teste ignorada');
  }
  assert.notEqual(String(scope.env?.DSLENS_TEST_REAL), '1',
    'CI determinística não usa APIs reais');
}
assert.ok(release.on?.release?.types?.includes('published'),
  'workflow npm não reage a release publicada');
assert.deepEqual(Object.keys(pages.on), ['workflow_dispatch'],
  'publicação Pages deve ser exclusivamente manual');
assert.deepEqual(pages.permissions, { contents: 'read' });
assert.equal(pages.jobs.build.permissions, undefined);
assert.equal(pages.jobs.deploy.needs, 'build');
assert.deepEqual(pages.jobs.deploy.permissions, { contents: 'read', pages: 'write', 'id-token': 'write' });
const steps = pages.jobs.build.steps;
const checkout = steps.find(s => s.uses?.startsWith('actions/checkout@'));
assert.equal(checkout.with['fetch-depth'], 0);
assert.equal(checkout.with['persist-credentials'], false);
assert.deepEqual(steps.map(s => s.run).filter(Boolean), [
  'test "$GITHUB_REF" = refs/heads/dev',
  'npm ci --ignore-scripts',
  siteInstall,
  'npm run publish:check',
  'node tests/conformance/workflows.mjs',
  'npm run build:dslens',
  'npm run manifests:validate',
  'npm run site:build -- --published',
]);
const docs = steps.at(-2);
assert.equal(docs.run, 'npm run site:build -- --published');
assert.deepEqual(docs.env, { GH_TOKEN: '${{ github.token }}' });
assert.equal(steps.at(-1).uses, 'actions/upload-pages-artifact@v4');
assert.equal(steps.at(-1).with.path, 'site/dist');
for (const item of [pages.jobs.build, ...steps]) {
  assert.ok(!item.if && !item['continue-on-error']);
  if (item !== docs) assert.equal(item.env?.GH_TOKEN, undefined);
}
assert.deepEqual(pages.jobs.deploy.steps.map(s => s.uses),
  ['actions/configure-pages@v6', 'actions/deploy-pages@v5']);

// A prova nativa deve consumir os dois binários do mesmo build em cada sistema.
const rust = tests.jobs.rust;
assert.deepEqual(rust.strategy.matrix, { include: [
  { os: 'ubuntu-latest', target: 'x86_64-unknown-linux-gnu' },
  { os: 'windows-latest', target: 'x86_64-pc-windows-msvc' },
  { os: 'macos-latest', target: 'aarch64-apple-darwin' },
  { os: 'ubuntu-24.04-arm', target: 'aarch64-unknown-linux-gnu' },
  { os: 'macos-26-intel', target: 'x86_64-apple-darwin' },
  { os: 'windows-11-arm', target: 'aarch64-pc-windows-msvc' },
] });
assert.equal(rust['runs-on'], '${{ matrix.os }}');
assert.equal(rust.env.CARGO_TARGET_DIR, '${{ github.workspace }}/.runtime/rust-ci');
assert.equal(rust.env.npm_config_cache, '${{ github.workspace }}/.runtime/rust-npm-cache');
assert.equal(rust.env.DSLENS_EXPECTED_TARGET, '${{ matrix.target }}');
assert.equal(rust.env.RUSTUP_TOOLCHAIN, '1.100.1-${{ matrix.target }}');
for (const scope of [rust, ...rust.steps]) {
  assert.ok(!scope.if && !scope['continue-on-error'], 'verificação nativa opcional');
}
assert.deepEqual(rust.steps.map(s => s.run).filter(Boolean), [
  'rustup toolchain install ${{ env.RUSTUP_TOOLCHAIN }} --profile minimal',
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
