/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF de distribuição */
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mock } from 'node:test';
import { transform } from 'esbuild';

const require = createRequire(import.meta.url);
const source = await readFile('.ia.rules/hooks/publish.ts', 'utf8');
const artifact = await readFile('.ia.rules/hooks/publish.js', 'utf8');
const { code } = await transform(source, { loader: 'ts', format: 'cjs', target: 'node20.19' });
assert.equal(artifact, code, 'hook de Pages desatualizado');

// Intercepta o subprocesso antes de carregar a extensão. Apenas a guarda Git roda de fato.
const spawn = childProcess.spawnSync;
const calls = [];
let status = 0;
// O orquestrador registra sucesso até na simulação. Conferir a resposta sem anunciá-la como envio.
const events = [];
mock.method(console, 'log', line => events.push(JSON.parse(line)));
mock.method(childProcess, 'spawnSync', (program, args, options) => {
  if (program === 'git' && args.includes('rev-parse')) return spawn(program, args, options);
  calls.push([program, args, options.cwd]);
  return { status };
});
try {
  const { main } = require('../../.ia.rules/core/runtime/scripts/shared-lifecycle.js');
  const publish = require('../../.ia.rules/hooks/publish.js');
  const root = process.cwd();
  const flow = resolve(root, 'scripts/publish/flow.mjs');
  for (const args of [['--dry-run'], []]) {
    assert.equal(await main(['publish', ...args]), 0);
    assert.deepEqual(calls.splice(0), [[process.execPath, [flow, 'pages', ...args], root]]);
    const event = events.shift();
    assert.equal(event.code, 'PUBLISH_OK');
    // O lifecycle expõe somente os nomes das fases. O estado pertence ao retorno CT-6.
    assert.deepEqual(event.hooks, ['main']);
    const result = await publish({ operation: 'publish', rootDir: root, args });
    assert.equal(result.contract, 'CT-6');
    assert.deepEqual(result.state, { target: 'pages', dispatched: !args.length });
    assert.equal(result.changed, !args.length);
    assert.deepEqual(calls.splice(0), [[process.execPath, [flow, 'pages', ...args], root]]);
  }
  for (const arg of ['--dryrun', '--ci', '--release']) {
    await assert.rejects(main(['publish', arg]), /PAGES_ARGUMENTO_INVALIDO/u);
  }
  assert.equal(calls.length, 0);
  status = 7;
  await assert.rejects(main(['publish', '--dry-run']), /PAGES_FALHOU:7/u);
  assert.equal(calls.length, 1, 'falha não deve repetir o envio');
} finally {
  mock.restoreAll();
}
console.log('PAGES_HOOK_OK');
