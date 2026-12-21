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
assert.equal(step.name, 'Test');
assert.equal(installCheck.name, 'Verify installed npm package');
for (const command of [step, installCheck]) {
  assert.equal(job.steps.filter(candidate => candidate.run === command.run).length, 1);
  assert.equal(job.steps.filter(candidate => candidate.name === command.name).length, 1);
}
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
// O fluxo de distribuição npm só consome uma release já publicada e conferida.
assert.deepEqual(Object.keys(release.on).sort(), ['push', 'release', 'workflow_dispatch']);
assert.deepEqual(release.on.push, { branches: ['dev'], paths: ['release'] });
assert.deepEqual(release.on.release, { types: ['published'] });
assert.equal(release.on.workflow_dispatch.inputs.tag.required, true);
assert.equal(release.on.workflow_dispatch.inputs.tag.type, 'string');
assert.deepEqual(release.permissions, { contents: 'read' });
assert.deepEqual(release.concurrency, {
  group: 'dslens-release-${{ github.event.release.tag_name || inputs.tag || github.ref_name }}',
  'cancel-in-progress': false,
});
assert.deepEqual(Object.keys(release.jobs).sort(), ['assemble', 'publish', 'verify']);
const { assemble, verify, publish } = release.jobs;
assert.equal(assemble.if, "github.event_name == 'push' && github.repository == 'Lexenora/DSLens' && github.ref == 'refs/heads/dev'");
assert.deepEqual(assemble.permissions, { actions: 'read', contents: 'write', issues: 'write' });
assert.equal(assemble['runs-on'], 'ubuntu-latest');
assert.equal(assemble.needs, undefined);
assert.deepEqual(assemble.steps, [
  { uses: 'actions/checkout@v6', with: { ref: '${{ github.sha }}', 'fetch-depth': 0 } },
  { uses: 'actions/setup-node@v6', with: { 'node-version': '22.21.0' } },
  { uses: 'actions/setup-python@v6', with: { 'python-version': '3.14' } },
  { name: 'Verify trigger and qualify native artifacts', env: { GH_TOKEN: '${{ github.token }}' },
    run: 'node scripts/release/github.mjs qualify' },
  { name: 'Publish verified release', env: { GH_TOKEN: '${{ github.token }}' },
    run: [
      'node .ia.rules/core/runtime/scripts/repo-tools.js agent:release "$VERSION"',
      'node .ia.rules/scenarios/release/scripts/release-hooks.js publisher "$VERSION"',
      'node .ia.rules/scenarios/release/scripts/release-hooks.js published "$VERSION"', '',
    ].join('\n') },
  { name: 'Finalize published trigger', env: { GH_TOKEN: '${{ github.token }}' },
    run: 'node scripts/release/github.mjs finalize' },
]);
assert.equal(pkg.scripts.release, 'npm run shared:lifecycle:release --');
assert.equal(pkg.agentsGovernance.release.publisher, 'scripts/release/publisher.mjs');
assert.equal(verify.if, "github.event_name == 'release' || github.event_name == 'workflow_dispatch'");
assert.equal(verify.permissions, undefined);
assert.equal(publish.needs, 'verify');
assert.deepEqual(publish.permissions, { contents: 'read', 'id-token': 'write' });
for (const task of [verify, publish]) {
  assert.equal(task['runs-on'], 'ubuntu-latest');
  assert.ok(task['timeout-minutes'] > 0 && task['timeout-minutes'] <= 25);
  assert.equal(task.steps[0].uses, 'actions/checkout@v6');
  assert.deepEqual(task.steps[0].with, { ref: '${{ github.sha }}', 'persist-credentials': false });
  assert.equal(task.steps[1].uses, 'actions/setup-node@v6');
  assert.equal(task.steps[1].with['node-version'], task === publish ? '24.14.0' : '20.19.0');
  for (const scope of [release, task, ...task.steps]) {
    for (const key of (scope === verify ? [] : ['if']).concat('continue-on-error', 'shell'))
      assert.ok(!Object.hasOwn(scope, key), 'desvio do fluxo de publicação npm');
    if (scope !== task.steps.at(-1)) assert.equal(scope.env, undefined);
  }
}
assert.equal(verify.steps.length, 3);
assert.equal(verify.steps[2].run, 'node scripts/release/npm-event.mjs');
assert.deepEqual(verify.steps[2].env, {
  GH_TOKEN: '${{ github.token }}',
  RELEASE_TAG: '${{ github.event.release.tag_name || inputs.tag }}',
  RELEASE_ID: '${{ github.event.release.id }}',
});
assert.equal(publish.steps[1].with['registry-url'], 'https://registry.npmjs.org');
assert.equal(publish.steps[2].uses, 'actions/setup-python@v6');
assert.equal(publish.steps[2].with['python-version'], '3.11');
assert.deepEqual(publish.steps.slice(3).map(item => item.run), [
  'npm ci --ignore-scripts', siteInstall, 'npm ci --ignore-scripts --no-audit --no-fund',
  'node scripts/release/npm-release.mjs --ci',
]);
assert.equal(publish.steps[5]['working-directory'], 'tests/conformance/frameworks');
assert.deepEqual(publish.steps.at(-1).env, {
  CI: 'true', DSLENS_FRAMEWORKS: '1', DSLENS_BROWSER_EXECUTABLE: 'google-chrome',
  NODE_AUTH_TOKEN: '${{ secrets.NPM_TOKEN }}',
});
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
  'test "$GITHUB_REF" = refs/heads/main',
  'npm ci --ignore-scripts',
  siteInstall,
  'npm run publish:check',
  'node tests/conformance/workflows.mjs',
  'npm run build:dslens',
  'npm run manifests:validate',
  'npm run site:build -- --published',
  'node scripts/publish/pages-served.mjs inventory >> "$GITHUB_OUTPUT"',
]);
const docs = steps.at(-3);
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

assert.deepEqual(Object.keys(pages.jobs).sort(), ['build', 'deploy', 'verify']);
assert.deepEqual(pages.concurrency, { group: 'pages', 'cancel-in-progress': false });
assert.equal(steps.at(-2).id, 'inventory');
assert.deepEqual(pages.jobs.build.outputs, { proof: '${{ steps.inventory.outputs.proof }}' });
assert.deepEqual(pages.jobs.deploy.outputs, { page_url: '${{ steps.deployment.outputs.page_url }}' });
assert.equal(pages.jobs.deploy.steps.at(-1).id, 'deployment');
for (const scope of [pages.jobs.deploy, ...pages.jobs.deploy.steps, pages.jobs.build, ...steps])
  for (const option of ['if', 'continue-on-error']) assert.ok(!Object.hasOwn(scope, option));
assert.deepEqual(pages.jobs.verify, {
  needs: ['build', 'deploy'], 'runs-on': 'ubuntu-latest', 'timeout-minutes': 5,
  steps: [
    { uses: 'actions/checkout@v6', with: { ref: '${{ github.sha }}', 'persist-credentials': false } },
    { uses: 'actions/setup-node@v6', with: { 'node-version': '20.19.0' } },
    { name: 'Verify served files', env: {
      PAGE_URL: '${{ needs.deploy.outputs.page_url }}', PAGE_PROOF: '${{ needs.build.outputs.proof }}',
    }, run: 'node scripts/publish/pages-served.mjs verify' },
  ],
});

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
assert.deepEqual(rust.steps.slice(-2), [
  {
    name: 'Verify staged native distribution',
    env: { DSLENS_KEEP_NATIVE: '1' },
    run: 'python -I -B tests/conformance/rust_distribution.py',
  },
  {
    uses: 'actions/upload-artifact@v7',
    with: {
      name: 'dslens-${{ matrix.target }}-${{ github.sha }}-${{ github.run_attempt }}',
      path: '${{ env.CARGO_TARGET_DIR }}/qualified/',
      'if-no-files-found': 'error',
      'retention-days': 1,
    },
  },
]);
for (const scope of [rust, ...rust.steps]) {
  assert.ok(!Object.hasOwn(scope, 'if') && !scope['continue-on-error'], 'verificação nativa opcional');
}
// O teto inclui a preparação do SDK, os dois builds, as execuções e a limpeza.
assert.deepEqual(rust.steps.find(s => s.name === 'Test C and C++ process consumers'), {
  name: 'Test C and C++ process consumers', 'timeout-minutes': 8,
  run: 'python -I -B tests/conformance/rust_process.py',
});
// Os nomes ligam o retorno do Actions aos comandos conferidos na sequência abaixo.
assert.deepEqual(rust.steps.filter(s => s.run).map(s => s.name), [
  'Install pinned Rust', 'Identify host', 'Test local profile', 'Test HTTP on loopback',
  'Build native CLI and library', 'Verify native artifacts', 'Test Python consumer',
  'Install locked FFI without scripts', 'Test Node consumer', 'Compile and exercise C and C++ consumers',
  'Test static process adapter', 'Build static process adapter', 'Test C and C++ process consumers',
  'Build optimized Rust artifacts', 'Build optimized process adapter', 'Verify staged native distribution',
]);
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
