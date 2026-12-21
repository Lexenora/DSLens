/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import { git, hash, json } from './assembly.mjs';
import { banner, versionedGlobals } from '../build/browser-globals.mjs';
import { measurePlugin } from '../manifests/plugin.mjs';
import { packageFilename } from './npm-archive.mjs';

/** Atualiza apenas as declarações do produto, preservando dependências e versões históricas. */
const boundary = boundaryApi.resolveRepositoryBoundary(process.cwd());
const source = name => readFileSync(boundaryApi.assertRepositoryTarget(boundary, name,
  { allowHardlink: name === 'package-lock.json' }), 'utf8');

export function projectVersion(next, load = source) {
  const root = JSON.parse(load('package.json'));
  packageFilename(root);
  packageFilename({ ...root, version: next });
  const before = root.version;
  const [a, b, c] = before.split('.').map(Number);
  assert.ok([a + '.' + b + '.' + (c + 1), a + '.' + (b + 1) + '.0'].includes(next),
    'Incremento incompatível com a versão atual');
  const edits = new Map();
  function change(record) {
    assert.equal(record.version, before);
    record.version = next;
  }
  for (const prefix of ['', 'src/rust/bindings/node/']) {
    for (const name of ['package.json', 'package-lock.json']) {
      const data = JSON.parse(load(prefix + name));
      change(data);
      if (name === 'package-lock.json') change(data.packages['']);
      edits.set(prefix + name, JSON.stringify(data, null, 2) + '\n');
    }
  }
  const contract = JSON.parse(load('manifests/dslens.json'));
  for (const id of ['browser-plugin', 'rust']) change(contract.implementations.find(item => item.id === id));
  edits.set('manifests/dslens.json', JSON.stringify(contract, null, 2) + '\n');
  function replace(name, start, end = '') {
    const source = load(name);
    const marker = start + before + end;
    assert.equal(source.split(marker).length, 2, 'Declaração ausente ou ambígua em ' + name);
    edits.set(name, source.replace(marker, start + next + end));
  }
  for (const [base, name] of [['src/rust/', 'dslens'], ['src/rust/bindings/process/', 'dslens-process']]) {
    for (const file of ['Cargo.toml', 'Cargo.lock']) {
      const sep = load(base + file).includes('\r\n') ? '\r\n' : '\n';
      replace(base + file, 'name = "' + name + '"' + sep + 'version = "', '"');
    }
  }
  replace('src/rust/bindings/node/protocol.mjs', "export const version = '", "';");
  replace('src/rust/bindings/python/dslens_rust.py', 'VERSION = "', '"');
  return edits;
}

/** Projeta também as saídas do build. Os hashes correspondem aos blobs Git em LF. */
export async function versionFiles(next) {
  const edits = projectVersion(next);
  const pkg = json('package/dslens/package.json');
  assert.equal(pkg.version, json('package.json').version);
  edits.set('package/dslens/package.json', JSON.stringify({ ...pkg, version: next }, null, 2) + '\n');
  const contract = edits.get('manifests/dslens.json');
  edits.set('package/dslens/dist/manifest.json', contract);
  const target = json('package/dslens/dist/build-target.json').target.toLowerCase();
  const projected = await versionedGlobals({ version: next, target, banner, write: false });
  const measured = await measurePlugin(JSON.parse(contract), { version: next, projected });
  const plugin = JSON.stringify(measured, null, 2) + '\n';
  edits.set('manifests/plugin.json', plugin);
  edits.set('package/dslens/dist/manifests/plugin.json', plugin);
  for (const [path, bytes] of projected) edits.set(path, bytes);
  return [...edits].map(([path, bytes]) => ({
    path, sha256: hash(typeof bytes === 'string' ? bytes.replaceAll('\r\n', '\n') : bytes),
  }));
}

/** Confere cada saída antes de permitir que o preparo entre no histórico. */
export function prepareVersion(next, files) {
  assert.equal(git('status', '--porcelain'), '');
  const edits = projectVersion(next);
  for (const [name, content] of edits) boundaryApi.replaceRepositoryFile(boundary, name, content);
  execFileSync(process.execPath, ['scripts/build/build.mjs', '--release-version', next],
    { stdio: 'inherit', timeout: 180000 });
  execFileSync(process.execPath, ['scripts/manifests/validate.mjs'], { stdio: 'inherit', timeout: 30000 });
  assert.equal(json('package/dslens/package.json').version, next);
  assert.equal(json('manifests/plugin.json').version, next);
  const paths = files.map(item => item.path);
  for (const { path, sha256 } of files)
    assert.equal(hash(source(path).replaceAll('\r\n', '\n')), sha256, 'Projeção divergente ' + path);
  git('add', '--', ...paths);
  git('diff', '--cached', '--check');
  git('commit', '-m', 'chore: prepara release v' + next, '--', ...paths);
  assert.equal(git('status', '--porcelain'), '');
}
