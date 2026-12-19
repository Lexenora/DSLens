/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkArchive, packageFilename } from '../../scripts/release/npm-archive.mjs';

// Metadados simulados. npm:verify exercita o pacote real em instalações descartáveis.
const pkg = { name: '@jeancarloem/dslens', version: '0.2.3', private: false };
const bytes = Buffer.from('fixture');
const paths = ['package.json', 'LICENSE', 'README.md', 'docs/i18n/en-US/README.md',
  'docs/i18n/es/README.md', 'dist/browser.js', 'src/browser.ts'];
const sample = (names = paths) => ({
  name: pkg.name, version: pkg.version, filename: 'jeancarloem-dslens-0.2.3.tgz',
  integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
  size: bytes.length, files: names.map(path => ({ path })), entryCount: names.length,
});
const valid = sample();
assert.equal(packageFilename(pkg), valid.filename);
assert.equal(checkArchive(pkg, [sample()], [valid], bytes), valid);
let rejected = 0;
function reject(fn) {
  assert.throws(fn, assert.AssertionError);
  rejected++;
}

for (const change of [{ name: 'other' }, { private: true }, { version: '0.2.03' }, { version: '../bad' }])
  reject(() => packageFilename({ ...pkg, ...change }));
for (const change of [{ name: 'other' }, { version: '0.2.4' }, { filename: '../bad' },
  { size: 0 }, { integrity: 'sha512-bad' }, { entryCount: 0 }, { files: [...valid.files].reverse() }]) {
  const changed = { ...valid, ...change };
  reject(() => checkArchive(pkg, [changed], [valid], bytes));
  reject(() => checkArchive(pkg, [valid], [changed], bytes));
}
for (const list of [[], [valid, valid]]) {
  reject(() => checkArchive(pkg, list, [valid], bytes));
  reject(() => checkArchive(pkg, [valid], list, bytes));
}
for (const path of ['dist/browser.js', 'src/../internal', 'src//file', 'dist/a\\b', 'src/.git/file',
  'dist/.ia.rules/file', 'src/node_modules/a', 'tests/internal.mjs', 'dist/folder/']) {
  const changed = sample([...paths, path]);
  reject(() => checkArchive(pkg, [changed], [changed], bytes));
}
for (const name of paths.slice(0, 5)) {
  const changed = sample(paths.filter(path => path !== name));
  reject(() => checkArchive(pkg, [changed], [changed], bytes));
}
reject(() => checkArchive(pkg, [valid], [valid], Buffer.from('Fixture')));
reject(() => checkArchive(pkg, [valid], [valid], bytes.subarray(1)));
console.log('NPM_ARCHIVE_OK', rejected);
