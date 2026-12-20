/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assemble, collect, file, json, stage, verifyFolder } from '../../scripts/release/assembly.mjs';

const pkg = json('package.json');
const { version } = pkg;
const commit = 'a'.repeat(40);
const map = { version, files: [{}] };
assert.throws(() => collect({ version, commit }, {}, pkg, '', { ...map, version: 'abc' }));
assert.throws(() => collect({ version, commit }, { revision: 'HEAD' }, pkg, '', map));
assert.throws(() => collect({ version, commit }, { revision: commit, asset: 'incorreto' }, pkg, '', map));
await assert.rejects(assemble('invalida', assert.fail), /Versão do produto divergente/u);

const runtime = file('.runtime');
mkdirSync(runtime, { recursive: true });
const temp = mkdtempSync(join(runtime, 'assembly-'));
try {
  const folder = join(temp, 'output');
  const files = new Map([['dslens.tgz', Buffer.from('123')], ['index.json', Buffer.from('{}')]]);
  assert.equal(stage(folder, files), folder);
  assert.equal(stage(folder, files), folder);
  const extra = join(folder, 'extra');
  writeFileSync(extra, 'excedente');
  assert.throws(() => verifyFolder(folder, files));
  rmSync(extra);
  writeFileSync(join(folder, 'index.json'), '[]');
  assert.throws(() => stage(folder, files), /Ativo divergente/u);
  assert.deepEqual(json(join(folder, 'index.json')), []);
  rmSync(join(folder, 'index.json'));
  assert.throws(() => stage(folder, files));
  assert.throws(() => stage(join(temp, 'unsafe'), new Map([['../file', Buffer.from('x')]])));
} finally {
  rmSync(file(temp), { recursive: true, force: true });
}
console.log('RELEASE_ASSEMBLY_OK');
