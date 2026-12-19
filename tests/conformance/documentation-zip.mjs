/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';

const root = process.cwd();
const require = createRequire(join(root, 'package.json'));
const { resolveRepositoryBoundary, assertRepositoryTarget } =
  require('./.ia.rules/core/runtime/scripts/repository-boundary.js');
const { documentationAsset } = require('./.ia.rules/scenarios/release/scripts/release-workflow.js');
const { snapshot } = require('./.ia.rules/scenarios/content-publication/scripts/documentation-portal.js');
const boundary = resolveRepositoryBoundary(root);
const head = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8', timeout: 10000, windowsHide: true,
}).trim();
const portal = JSON.parse(readFileSync('site/dist/docs/history.json', 'utf8'));
assert.equal(portal.mode, 'preview');
assert.equal(portal.states[0].revision, head);
const source = snapshot(root, head);
assert.equal(source.revision, head);
assert.equal(source.digest, portal.latest);
// O gerador e o portal compartilham a seleção. Confira os Markdown também pelo inventário do Git.
const tracked = execFileSync('git', ['ls-tree', '-r', '-z', '--name-only', head, '--', 'docs'], {
  encoding: 'utf8', timeout: 10000, windowsHide: true,
}).split('\0').filter(name => /\.md$/iu.test(name));
const markdown = [...source.files.keys()].filter(name => /\.md$/iu.test(name));
assert.deepEqual(markdown, [...tracked, 'README.md', 'RCF.md', 'src/ts/browser.ts.md'].sort());
const modules = [...source.files.keys()].filter(name => name.startsWith('docs/rcf/') && name.endsWith('.md'));
assert.ok(modules.includes('docs/rcf/validacao-portal.md'));
for (const prefix of ['', 'docs/i18n/en-US/', 'docs/i18n/es/']) {
  for (const name of ['README.md', 'RCF.md']) assert.ok(source.files.has(prefix + name), prefix + name);
  if (!prefix) continue;
  for (const name of modules) {
    const translated = prefix + name.slice('docs/'.length);
    assert.ok(source.files.has(translated), translated);
  }
}
assert.ok(source.files.has('src/ts/browser.ts.md'));

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const expected = new Map();
for (const [name, bytes] of source.files) {
  assert.ok(!posix.isAbsolute(name) && posix.normalize(name) === name && !name.startsWith('../'), name);
  expected.set(name, sha256(bytes));
  for (let dir = posix.dirname(name); dir !== '.'; dir = posix.dirname(dir))
    expected.set(dir + '/', sha256(''));
}

// Um leitor independente valida os CRCs sem extrair arquivos nem perder entradas duplicadas.
function inspect(bytes) {
  const script = [
    'import hashlib, io, json, sys, zipfile',
    'with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:',
    '    print(json.dumps([[e.filename, hashlib.sha256(archive.read(e)).hexdigest()]',
    '                      for e in archive.infolist()]))',
  ].join('\n');
  const output = execFileSync(process.platform === 'win32' ? 'python' : 'python3',
    ['-I', '-B', '-c', script], {
      input: bytes, encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: 'pipe',
    });
  return JSON.parse(output);
}

function verify(metadata, bytes, entries) {
  assert.equal(metadata.revision, head);
  assert.equal(metadata.contentSha256, source.digest);
  assert.equal(metadata.sha256, sha256(bytes));
  assert.deepEqual(metadata.files, [...source.files.keys()]);
  assert.equal(entries.length, expected.size);
  assert.deepEqual(new Map(entries), expected);
}

// Duas versões de ensaio com a mesma revisão precisam de anexos próprios e conteúdo idêntico.
function build() {
  const version = '0.0.1-test-' + randomUUID();
  const path = '.ia.rules/cache/documentation/documentation-v' + version + '.pkzip';
  const file = assertRepositoryTarget(boundary, path);
  assert.equal(existsSync(file), false);
  const metadata = documentationAsset(root, version, head);
  try {
    assert.equal(metadata.asset, path);
    const bytes = readFileSync(assertRepositoryTarget(boundary, path));
    const entries = inspect(bytes);
    verify(metadata, bytes, entries);
    return { metadata, bytes, entries };
  } finally {
    unlinkSync(assertRepositoryTarget(boundary, path));
  }
}

const { metadata, bytes, entries } = build();
const second = build();
assert.notEqual(metadata.asset, second.metadata.asset);
assert.ok(bytes.equals(second.bytes));
for (const key of ['revision', 'contentSha256', 'sha256'])
  assert.throws(() => verify({ ...metadata, [key]: 'invalid' }, bytes, entries), assert.AssertionError);
const rest = entries.slice(1);
for (const changed of [rest, [...rest, rest[0]], [...rest, ['extra.js', sha256('')]],
  [...rest, [entries[0][0], 'invalid']]])
  assert.throws(() => verify(metadata, bytes, changed), assert.AssertionError);
assert.throws(() => inspect(bytes.subarray(0, -22)), /BadZipFile/u);
console.log('DOCUMENTATION_ZIP_OK', head, metadata.files.length, metadata.contentSha256, metadata.sha256);
