/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { cp, link, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sourceBytes, verifyPlugin, verifySite } from '../../scripts/site/verify.mjs';
import { verifyBrowserMap } from '../../scripts/site/browser-map.mjs';
import { loadHistory } from '../../scripts/site/portal.mjs';

for (const name of ['browser.js.map', 'browser.min.js.map', 'plugin.js.map',
  'dslens.browser.min.js.map', 'dslens-plugin.browser.min.js.map']) {
  const source = 'package/dslens/dist/javascript/' + name;
  const bytes = await readFile(source);
  await verifyBrowserMap(source, bytes);
  for (const mutate of [
    map => { map.sourceRoot = 'https://example.invalid/'; },
    map => { map.sources[0] = 'C:/private/source.ts'; },
    map => { map.sources[1] = map.sources[0]; },
    map => { map.sourcesContent.pop(); },
    map => { map.sourcesContent[0] += 'changed'; },
    map => { map.mappings = ''; },
  ]) {
    const map = JSON.parse(bytes);
    mutate(map);
    await assert.rejects(verifyBrowserMap(source, Buffer.from(JSON.stringify(map))), /SITE_MAP/u);
  }
}

const data = loadHistory(false);
await verifySite('site/dist', data);
const manifest = JSON.parse(await readFile('site/dist/manifests/plugin.json', 'utf8'));
for (const id of ['plugin-global-core-min', 'plugin-global-plugin-min', 'plugin-css']) {
  const item = manifest.artifacts.find(entry => entry.id === id);
  const rest = manifest.artifacts.filter(entry => entry.id !== id);
  if (id !== 'plugin-css') {
    for (const fields of [{ mapSha256: '0'.repeat(64) }, { sourceMap: false }])
      await assert.rejects(verifyPlugin('site/dist', { artifacts: [...rest, { ...item, ...fields }] }), /SITE_PLUGIN/u);
  }
  for (const changed of [[], [item, item], [{ ...item, bytes: item.bytes + 1 }],
    [{ ...item, sha256: '0'.repeat(64) }], [{ ...item, entryPoint: 'other.js' }]]) {
    await assert.rejects(verifyPlugin('site/dist', { artifacts: [...rest, ...changed] }), /SITE_PLUGIN/u);
  }
}
const cache = resolve('.runtime');
assert.equal(await realpath(cache), cache);
const root = await mkdtemp(join(cache, 'site-integrity-'));
try {
  // Dois nomes para o mesmo arquivo temporário não podem servir de insumo ao build.
  const sample = join(root, 'sample.scss');
  const alias = join(root, 'alias.scss');
  await writeFile(sample, 'a { color: red; }', { flag: 'wx' });
  assert.deepEqual(await sourceBytes(sample), await readFile(sample));
  await link(sample, alias);
  for (const path of [sample, alias])
    await assert.rejects(sourceBytes(path), { code: 'HARDLINK_NAO_AUTORIZADO' });
  await unlink(alias);
  await unlink(sample);
  await assert.rejects(sourceBytes(root), /SITE_FILE/u);
  await cp('site/dist', root, { recursive: true });
  for (const name of ['index.html', 'ci.html', 'assets/ci.js', 'suite.html', 'assets/suite.js', 'assets/suite.css', 'assets/home.js', 'assets/site.js', 'fixtures/users.json',
    'demos/github.html', 'demos/json.html', 'demos/head.html', 'demos/pipeline.html', 'demos/xml.html', 'fixtures/catalog.xml', 'assets/query.js', 'assets/query.css',
    'assets/plugin/dslens.browser.min.js', 'assets/plugin/dslens-plugin.browser.min.js',
    'assets/browser.min.js.map', 'assets/plugin/dslens.browser.min.js.map', 'assets/plugin/dslens-plugin.browser.min.js.map',
    'assets/plugin/dslens-plugin.css', 'assets/dslens.browser.min.js', 'assets/demo-core.js',
    'assets/portal.css', 'manifests/plugin.json', 'docs/history.json', 'docs/index.html',
    'docs/states/' + data.latest + '/README.md.html']) {
    const file = join(root, name);
    const before = await readFile(file);
    await writeFile(file, 'divergente');
    await assert.rejects(verifySite(root, data), /SITE_DIVERGENTE/u);
    await unlink(file);
    await assert.rejects(verifySite(root, data), /SITE_AUSENTE/u);
    await writeFile(file, before, { flag: 'wx' });
  }
  for (const [name, error] of [['extra.js', /SITE_EXCEDENTE/u], ['.env', /SITE_ENTRADA/u]]) {
    const file = join(root, name);
    await writeFile(file, 'ignorar', { flag: 'wx' });
    await assert.rejects(verifySite(root, data), error);
    await unlink(file);
  }
  await verifySite(root, data);
} finally {
  await rm(root, { recursive: true, force: true });
}
console.log('SITE_INTEGRITY_OK');
