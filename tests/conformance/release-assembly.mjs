/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assemble, collect, file, hash, json, stage, verifyFolder } from '../../scripts/release/assembly.mjs';
import { missingAssets, validateRun, verifyBundle } from '../../scripts/release/github.mjs';
import { projectVersion } from '../../scripts/release/version.mjs';
import { packageFilename } from '../../scripts/release/npm-archive.mjs';

const pkg = json('package.json');
const { version } = pkg;
const commit = 'a'.repeat(40);
const map = { version, files: [{}] };
assert.throws(() => collect({ version, commit }, {}, pkg, '', { ...map, version: 'abc' }));
assert.throws(() => collect({ version, commit }, { revision: 'HEAD' }, pkg, '', map));
assert.throws(() => collect({ version, commit }, { revision: commit, asset: 'incorreto' }, pkg, '', map));
await assert.rejects(assemble('invalida', assert.fail), /Versão do produto divergente/u);

const [major, minor, patch] = version.split('.').map(Number);
const next = [major, minor, patch + 1].join('.');
const edits = projectVersion(next);
assert.equal(edits.size, 11);
assert.equal(JSON.parse(edits.get('package-lock.json')).packages[''].version, next);
assert.ok(edits.get('src/rust/Cargo.toml').includes('version = "' + next + '"'));
assert.throws(() => projectVersion(version));
assert.throws(() => projectVersion([major, minor, patch + 2].join('.')));
assert.throws(() => projectVersion(next, name => name === 'package.json' ?
  JSON.stringify(pkg) : JSON.stringify({ version: next })));

const names = [packageFilename(pkg), 'documentation-v' + version + '.pkzip', 'release-note.txt', 'dslens-plugin.css'];
for (const variant of ['', '-all', '-plugin'])
  for (const suffix of ['.js', '.js.map', '.min.js', '.min.js.map'])
    names.push('dslens' + variant + '.browser' + suffix);
const bytes = name => Buffer.from(name);
const assets = names.map(name => ({ name, size: bytes(name).length, sha256: hash(bytes(name)) }));
const index = { schemaVersion: 1, commit, version, tag: 'v' + version, name: pkg.name, assets };
verifyBundle(index, pkg, commit, bytes);
for (const invalid of [{ commit: 'b'.repeat(40) }, { tag: 'v' + next }, { version: next },
  { assets: assets.slice(1) }, { assets: [...assets, assets[0]] },
  { assets: [{ name: '../secret' }, ...assets] }])
  assert.throws(() => verifyBundle({ ...index, ...invalid }, pkg, commit, bytes));
assert.throws(() => verifyBundle(index, pkg, commit, name => Buffer.alloc(name.length)));
const run = { head_sha: commit, head_branch: 'dev', event: 'push', path: '.github/workflows/tests.yml',
  conclusion: 'success', run_attempt: 1 };
validateRun(run, commit);
for (const invalid of [{ head_sha: 'other' }, { head_branch: 'main' }, { event: 'workflow_dispatch' },
  { path: 'other' }, { conclusion: 'cancelled' }, { run_attempt: 0 }])
  assert.throws(() => validateRun({ ...run, ...invalid }, commit));
const expected = new Map(assets.map(a => [a.name, { ...a, path: a.name }]));
const uploaded = assets.map(a => ({ ...a, state: 'uploaded', digest: 'sha256:' + a.sha256 }));
assert.deepEqual(missingAssets(uploaded, expected), []);
assert.deepEqual(missingAssets(uploaded.slice(1), expected), [names[0]]);
for (const invalid of [{ state: 'pending' }, { digest: null }, { name: 'extra' }, { size: 0 }])
  assert.throws(() => missingAssets([{ ...uploaded[0], ...invalid }], expected));
assert.throws(() => missingAssets([...uploaded, uploaded[0]], expected));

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
