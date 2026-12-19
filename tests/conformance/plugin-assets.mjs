/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import { installedAssets, stageAssets } from '../../scripts/release/plugin-assets.mjs';

const boundary = boundaryApi.resolveRepositoryBoundary(process.cwd());
const checked = path => boundaryApi.assertRepositoryTarget(boundary, path);
const runtime = checked('.runtime');
await mkdir(runtime, { recursive: true });
const dir = await mkdtemp(join(runtime, 'plugin-assets-'));
try {
  const dist = join(dir, 'dist');
  const cache = join(dir, 'cache');
  const record = JSON.parse(await readFile(checked('manifests/plugin.json'), 'utf8'));
  const files = [];
  const archive = { version: record.version, files };
  const names = ['css/dslens-plugin.css', 'manifests/plugin.json'];
  for (const stem of ['dslens', 'dslens-plugin', 'dslens-all']) {
    for (const suffix of ['.browser.js', '.browser.min.js']) {
      const path = 'javascript/' + stem + suffix;
      names.push(path, path + '.map');
    }
  }
  for (const folder of ['manifests', 'javascript', 'css'])
    await mkdir(join(dist, folder), { recursive: true });
  for (const name of names) {
    const bytes = await readFile(checked('package/dslens/dist/' + name));
    files.push({ path: 'dist/' + name, size: bytes.length });
    await writeFile(join(dist, name), bytes);
  }
  const load = () => installedAssets(dist, record, archive);
  const assets = await load();
  assert.equal(assets.size, 13);
  assert.ok(!assets.has('plugin.js'));
  await assert.rejects(installedAssets(dist, record, { ...archive, version: 'invalid' }));
  await assert.rejects(installedAssets(dist, record, { ...archive, files: files.slice(0, -1) }));
  for (const name of names) {
    const path = join(dist, name);
    const original = await readFile(path);
    const changed = Buffer.from(original);
    changed[0] ^= 1;
    await writeFile(path, changed);
    await assert.rejects(load);
    await writeFile(path, original);
    if (name !== 'manifests/plugin.json')
      assert.deepEqual(assets.get(name.split('/').at(-1)), original);
  }
  const stage = () => stageAssets(boundary, cache, Buffer.from('archive'), assets);
  const first = await stage();
  assert.equal(await stage(), first);
  assert.notEqual(await stageAssets(boundary, cache, Buffer.from('other'), assets), first);
  assert.deepEqual((await readdir(first)).sort(), [...assets.keys()].sort());
  const bad = new Map(assets);
  bad.delete('dslens.browser.js');
  await assert.rejects(stageAssets(boundary, cache, Buffer.alloc(1), bad));
  bad.set('../dslens.browser.js', Buffer.alloc(1));
  await assert.rejects(stageAssets(boundary, cache, Buffer.alloc(1), bad));
  const extra = join(first, 'extra.txt');
  await writeFile(extra, 'foreign');
  await assert.rejects(stage);
  assert.equal(await readFile(extra, 'utf8'), 'foreign');
  await rm(extra);
  const map = join(first, 'dslens.browser.js.map');
  await writeFile(map, 'changed');
  await assert.rejects(stage);
  await rm(map);
  await assert.rejects(stage);
  assert.equal((await readdir(cache)).length, 2);
  console.log('PLUGIN_ASSETS_OK', assets.size);
} finally {
  await rm(checked(dir), { recursive: true, force: true });
}
