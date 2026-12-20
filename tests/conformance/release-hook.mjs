/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF de validação e portal */
import assert from 'node:assert/strict';
import child from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mock } from 'node:test';
import { transform } from 'esbuild';

const require = createRequire(import.meta.url);
const source = await readFile('.ia.rules/hooks/release.ts', 'utf8');
const { code } = await transform(source, { loader: 'ts', format: 'cjs', target: 'node20.19' });
assert.equal(await readFile('.ia.rules/hooks/release.js', 'utf8'), code);
const root = process.cwd();
const commit = child.execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const { version } = require('../../package.json');
const payload = { version, commit };
const spawn = child.spawnSync;
const calls = [];
let outcome = { status: 0 };
let head;
// Exercitar o carregador real sem disparar a distribuição ou enviar credenciais.
mock.method(child, 'spawnSync', (file, args, options) => {
  if (file === 'git' && args.includes('rev-parse')) {
    if (args.includes('HEAD') && head) return head;
    return spawn(file, args, options);
  }
  calls.push([file, args]);
  assert.equal(options.cwd, root);
  assert.equal(options.stdio, 'ignore');
  assert.ok(!options.shell && options.timeout > 0 && options.timeout <= 300000);
  return outcome;
});
try {
  const { runReleaseHook } = require('../../.ia.rules/scenarios/release/scripts/release-hooks.js');
  for (const [event, task] of [['prepare', 'prepare'], ['verify', 'pack']]) {
    const invoke = (overrides = {}) => runReleaseHook(event, { ...payload, ...overrides });
    outcome = { status: 0 };
    head = undefined;
    assert.throws(() => invoke({ version: version + '-indevida' }), /DSLENS_RELEASE_VERSAO/u);
    assert.throws(() => invoke({ commit: 'HEAD' }), /DSLENS_RELEASE_REVISAO/u);
    for (head of [{ status: 1 }, { status: 0, stdout: 'HEAD' }, { error: Error('git') }])
      assert.throws(() => invoke({ commit: 'HEAD' }), /DSLENS_RELEASE_REVISAO/u);
    head = undefined;
    assert.equal(calls.length, 0);
    const receipt = invoke({ command: 'publish', args: ['--confirm-publish'] });
    assert.deepEqual(receipt, { event, executed: true, result: [
      { id: 'release', result: { task, ...payload, changed: task === 'pack' } },
    ] });
    assert.deepEqual(calls.splice(0), [[process.execPath, [resolve('scripts/release/flow.mjs'), task]]]);
    for (outcome of [{ status: 1, stderr: 'privado' }, { signal: 'SIGTERM' }, { error: Error('privado') }]) {
      assert.throws(() => invoke(), error =>
        error.message.includes('DSLENS_RELEASE_FALHOU_' + task) && !error.message.includes('privado'));
      assert.equal(calls.splice(0).length, 1);
    }
  }
  assert.equal(runReleaseHook('published', payload).executed, false);
  assert.equal(calls.length, 0);
} finally {
  mock.restoreAll();
}
console.log('RELEASE_HOOK_OK');
