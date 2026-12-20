/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

/** Deriva o nome local do contrato do produto, sem aceitar um caminho vindo do npm. */
export function packageFilename(pkg) {
  assert.equal(pkg.name, '@jeancarloem/dslens');
  assert.equal(pkg.private, false);
  assert.match(pkg.version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);
  return 'jeancarloem-dslens-' + pkg.version + '.tgz';
}

/** Confronta o ensaio, a saída do empacotador e os bytes efetivamente instalados. */
export function checkArchive(pkg, preview, packed, bytes) {
  const filename = packageFilename(pkg);
  assert.ok(Buffer.isBuffer(bytes) && bytes.length > 0);
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  for (const list of [preview, packed]) {
    assert.ok(Array.isArray(list) && list.length === 1);
    const [item] = list;
    assert.equal(item.name, pkg.name);
    assert.equal(item.version, pkg.version);
    assert.equal(item.filename, filename);
    assert.equal(item.size, bytes.length);
    assert.equal(item.integrity, integrity);
    assert.ok(Array.isArray(item.files));
    assert.equal(item.entryCount, item.files.length);
  }
  const [archive] = packed;
  assert.deepEqual(archive.files, preview[0].files);
  checkPackagePaths(archive.files);
  return archive;
}

/** Usar a mesma seleção no mapa de distribuição e na verificação do tarball. */
export function checkPackagePaths(files) {
  const required = new Set(['package.json', 'LICENSE', 'README.md',
    'docs/i18n/en-US/README.md', 'docs/i18n/es/README.md']);
  const seen = new Set();
  for (const { path } of files) {
    assert.equal(typeof path, 'string');
    assert.ok(!seen.has(path), 'caminho duplicado no pacote');
    seen.add(path);
    if (!required.delete(path)) assert.match(path, /^(?:dist|src)\/.+$/u);
    assert.doesNotMatch(path, /\\|\/\/|\/$|(?:^|\/)(?:\.{1,2}|\.git|\.ia\.rules|node_modules)(?:\/|$)/u);
  }
  assert.deepEqual([...required], []);
  return seen;
}
