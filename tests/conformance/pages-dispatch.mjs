/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import child from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mock } from 'node:test';

// Processo exclusivo da suíte. Interceptar toda saída antes de importar a CLI real.
const calls = [];
const requests = [];
const logs = [];
const errors = [];
const args = process.argv;
const env = process.env;
const exitCode = process.exitCode;
let transport;
let count = 0;
mock.method(console, 'log', line => logs.push(line));
mock.method(console, 'error', line => errors.push(line));
mock.method(child, 'spawnSync', (program, params) => {
  calls.push([program, ...params]);
  if (program === 'git')
    return { status: 0, stdout: transport === 'helper' ? 'password=teste-local\n' : '' };
  return { status: transport === 'build-error' ? 1 : 0 };
});
syncBuiltinESMExports();
mock.method(globalThis, 'fetch', async (url, options) => {
  requests.push([url, options]);
  return { status: transport === 'api-error' ? 403 : 204 };
});

async function run(argv, mode = 'api') {
  calls.length = requests.length = logs.length = errors.length = 0;
  transport = mode;
  process.env = mode.startsWith('api') ? { GH_TOKEN: 'teste-local' } : {};
  process.argv = [process.execPath, 'flow.mjs', ...argv];
  process.exitCode = 0;
  await import('../../scripts/publish/flow.mjs?case=' + ++count);
  assert.ok(!JSON.stringify([calls, logs, errors]).includes('teste-local'));
  return process.exitCode;
}

try {
  for (const bad of [[], ['--dry-run'], ['toString'], ['constructor'], ['__proto__'],
    ['pages', '--dryrun'], ['pages', '--ci'], ['pages', '--dry-run', '--dry-run'],
    ['pages', '--dry-run', 'extra'], ['pages', 'extra', '--dry-run'], ['pages', '--dry-run=false'],
    ['check', '--dry-run'], ['dry-run', 'pages'], ['verify', '--release'], ['build', '--force']]) {
    assert.equal(await run(bad), 1);
    assert.deepEqual(errors, ['FAIL PAGES_ARGUMENTO_INVALIDO']);
    assert.deepEqual([calls, requests, logs], [[], [], []]);
  }
  for (const dry of [['pages', '--dry-run'], ['dry-run']]) {
    assert.equal(await run(dry, 'cli'), 0);
    assert.equal(requests.length, 0);
    assert.deepEqual(calls.map(call => call.at(-1)), ['build:dslens', 'manifests:validate', 'site:build']);
    assert.ok(logs.at(-1).includes('published=false'));
  }
  assert.equal(await run(['pages'], 'build-error'), 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].at(-1), 'build:dslens');
  assert.equal(requests.length, 0);

  for (const mode of ['api', 'helper', 'api-error']) {
    assert.equal(await run(['pages'], mode), mode === 'api-error' ? 1 : 0);
    assert.equal(requests.length, 1);
    const [[url, options]] = requests;
    assert.equal(url, 'https://api.github.com/repos/Lexenora/DSLens/actions/workflows/pages.yml/dispatches');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers.authorization, 'Bearer teste-local');
    assert.deepEqual(JSON.parse(options.body), { ref: 'main' });
    assert.equal(calls.filter(c => c[0] === 'git').length, mode === 'helper' ? 1 : 0);
    assert.equal(logs.some(line => line.includes('dispatched workflow=pages.yml ref=main ')), mode !== 'api-error');
  }
  assert.equal(await run(['pages'], 'cli'), 0);
  assert.deepEqual(calls.filter(c => c[1] === 'workflow'), [
    ['gh', 'workflow', 'run', 'pages.yml', '--repo', 'Lexenora/DSLens', '--ref', 'main'],
  ]);
  assert.equal(requests.length, 0);
} finally {
  process.argv = args;
  process.env = env;
  process.exitCode = exitCode;
  mock.restoreAll();
  syncBuiltinESMExports();
}
console.log('PAGES_DISPATCH_OK', count);
