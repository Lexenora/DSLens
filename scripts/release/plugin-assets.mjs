/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';

const filename = /^dslens(?:-plugin\.css|(?:-plugin|-all)?\.browser(?:\.min)?\.js(?:\.map)?)$/u;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// A instalação é descartável. Só lemos caminhos fixos, sem seguir links.
async function regular(path) {
  const info = await lstat(path);
  assert.ok(info.isFile() && info.nlink === 1, 'arquivo irregular');
  return readFile(path);
}

/** Extrai somente os globais e o CSS da instalação vinculada ao manifesto validado. */
export async function installedAssets(dist, record, archive) {
  assert.equal(record.version, archive.version);
  for (const folder of ['manifests', 'css', 'javascript']) {
    const path = join(dist, folder);
    assert.equal(await realpath(path), path, 'diretório redirecionado');
  }
  const entries = new Map(archive.files.map(item => [item.path, item.size]));
  async function read(path) {
    const bytes = await regular(join(dist, path));
    assert.equal(bytes.length, entries.get('dist/' + path), path);
    return bytes;
  }
  assert.deepEqual(JSON.parse(await read('manifests/plugin.json')), record);
  const assets = new Map();
  for (const item of record.artifacts) {
    if (item.format === 'ESM') continue;
    assert.ok(['CSS', 'IIFE'].includes(item.format));
    const css = item.format === 'CSS';
    const prefix = css ? 'css/' : 'javascript/';
    const name = item.entryPoint.split('/').at(-1);
    assert.match(name, css ? /^dslens-plugin\.css$/u : /^dslens(?:-plugin|-all)?\.browser(?:\.min)?\.js$/u);
    assert.equal(item.entryPoint, 'package/dslens/dist/' + prefix + name);
    assert.equal(item.sourceMap, !css);
    const bytes = await read(prefix + name);
    assert.equal(bytes.length, item.bytes);
    assert.equal(sha(bytes), item.sha256, name);
    assert.ok(!assets.has(name), name);
    assets.set(name, bytes);
    if (item.sourceMap) {
      const map = await read(prefix + name + '.map');
      assert.equal(sha(map), item.mapSha256, name + '.map');
      assets.set(name + '.map', map);
    }
  }
  assert.equal(assets.size, 13, 'seleção incompleta de arquivos para navegador');
  return assets;
}

/** Prepara em cache por tarball. Nunca mistura versões nem reutiliza um conjunto divergente. */
export async function stageAssets(boundary, cache, tarball, assets) {
  assert.equal(assets.size, 13);
  for (const name of assets.keys()) assert.match(name, filename);
  const target = path => boundaryApi.assertRepositoryTarget(boundary, path);
  const parent = target(cache);
  await mkdir(parent, { recursive: true });
  assert.equal(await realpath(parent), parent);
  const path = cache + '/browser-' + sha(tarball);
  const destination = target(path);
  async function verify(folder) {
    assert.equal(await realpath(folder), folder);
    assert.deepEqual((await readdir(folder)).sort(), [...assets.keys()].sort());
    for (const [name, bytes] of assets)
      assert.ok(bytes.equals(await regular(target(join(folder, name)))), name);
  }
  const existing = await lstat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (existing) assert.ok(existing.isDirectory(), 'cache de navegador irregular');
  else {
    const pending = await mkdtemp(join(parent, '.browser-'));
    let moved = false;
    try {
      for (const [name, bytes] of assets) {
        await writeFile(target(join(pending, name)), bytes, { flag: 'wx' });
      }
      await verify(pending);
      await rename(pending, target(path));
      moved = true;
    } finally {
      if (!moved) await rm(target(pending), { force: true, recursive: true });
    }
  }
  await verify(destination);
  return path;
}
