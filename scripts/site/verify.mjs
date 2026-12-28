/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { identitySources } from './identity.mjs';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { verifyBrowserMap } from './browser-map.mjs';
import { portalFiles } from './portal.mjs';
import { sourceBytes } from './home-assets.mjs';

export { sourceBytes };

// O núcleo global tem nome parecido com o módulo ESM distribuído, mas bytes e contrato distintos.
const plugin = [
  ['plugin-esm', 'javascript/plugin.js'],
  ['plugin-global-core-min', 'javascript/dslens.browser.min.js'],
  ['plugin-global-plugin-min', 'javascript/dslens-plugin.browser.min.js'],
  ['plugin-css', 'css/dslens-plugin.css'],
].map(([id, path]) => ({
  id, source: 'package/dslens/dist/' + path, name: (id === 'plugin-esm' ? 'assets/' : 'assets/plugin/') + path.split('/')[1],
}));

// Lista fechada para impedir a cópia de configurações, caches e arquivos temporários.
export const sources = [
  ...identitySources,
  ['site/src/uso.html', 'uso.html'],
  ['site/src/demos/url.html', 'demos/url.html'],
  ['site/src/assets/url.ts', 'assets/url.js'],
  ['site/src/assets/browser.ts', 'assets/browser.js'],
  ['site/src/assets/yaml.ts', 'assets/yaml.js'],
  ['site/src/ci.html', 'ci.html'],
  ['site/src/assets/ci.ts', 'assets/ci.js'],
  ['site/src/suite.html', 'suite.html'],
  ['site/src/assets/suite.ts', 'assets/suite.js'],
  ['site/src/assets/suite.scss', 'assets/suite.css'],
  ['site/src/demos/github.html', 'demos/github.html'],
  ['site/src/demos/pipeline.html', 'demos/pipeline.html'],
  ['site/src/demos/xml.html', 'demos/xml.html'],
  ['site/src/demos/head.html', 'demos/head.html'],
  ['site/src/demos/json.html', 'demos/json.html'],
  ['site/src/assets/query.ts', 'assets/query.js'],
  ['site/src/assets/query.scss', 'assets/query.css'],
  ...plugin.map(({ source, name }) => [source, name]),
  ...plugin.filter(item => item.name.endsWith('.js')).map(({ source, name }) => [source + '.map', name + '.map']),
  ['site/src/index.html', 'index.html'],
  ['site/src/assets/home.ts', 'assets/home.js'],
  ...['users.json', 'catalog.xml', 'users.yaml'].map(name => ['demo/offline/fixtures/' + name, 'fixtures/' + name]),
  ['site/src/assets/site.tsx', 'assets/site.js'],
  ['site/src/assets/site.scss', 'assets/site.css'],
  ...['portal.css', 'signal.svg'].map(name => ['site/src/assets/' + name, 'assets/' + name]),
  ['demo/shared/demo-core.js', 'assets/demo-core.js'],
  ['package/dslens/dist/javascript/browser.min.js', 'assets/dslens.browser.min.js'],
  // O ESM é renomeado no site, mas seu comentário aponta para o nome original do mapa.
  ['package/dslens/dist/javascript/browser.min.js.map', 'assets/browser.min.js.map'],
  ...['dslens.json', 'plugin.json', 'components/index.json', 'components/detect.json',
    'components/resolve-data.json', 'components/resolve-source.json']
    .map(name => ['manifests/' + name, 'manifests/' + name]),
];

/** Examina os diretórios sem seguir links. Cada arquivo deve corresponder a uma única entrada. */
async function inventory(path, names, prefix = '') {
  for (const item of await readdir(path, { withFileTypes: true })) {
    const name = prefix + item.name;
    const file = join(path, item.name);
    if (item.isSymbolicLink() || item.name.startsWith('.') || await realpath(file) !== file)
      throw Error('SITE_ENTRADA');
    if (item.isDirectory()) await inventory(file, names, name + '/');
    else if (item.isFile() && (await lstat(file)).nlink === 1) names.add(name);
    else throw Error('SITE_ENTRADA');
  }
}

/** Mesmo que a origem e a cópia coincidam, recusar bytes não identificados pelo manifesto. */
export async function verifyPlugin(root, manifest) {
  if (!Array.isArray(manifest?.artifacts)) throw Error('SITE_PLUGIN');
  for (const { id, source, name } of plugin) {
    const entries = manifest.artifacts.filter(item => item?.id === id);
    const bytes = await readFile(join(root, name));
    if (entries.length !== 1 || entries[0].entryPoint !== source || entries[0].bytes !== bytes.length ||
        entries[0].sha256 !== createHash('sha256').update(bytes).digest('hex'))
      throw Error('SITE_PLUGIN');
    if (name.endsWith('.js')) {
      const map = await readFile(join(root, name + '.map'));
      if (entries[0].sourceMap !== true ||
          entries[0].mapSha256 !== createHash('sha256').update(map).digest('hex'))
        throw Error('SITE_PLUGIN');
    }
  }
}

/** Inventário comum ao build e à conferência da entrega em Pages. */
export async function siteInventory(output) {
  const root = resolve(output);
  if (await realpath(root) !== root) throw Error('SITE_RAIZ');
  const names = new Set();
  await inventory(root, names);
  return names;
}

/** Confere o produto, a demo, os manifestos e cada página contra o mesmo estado Git da geração. */
export async function verifySite(output, data) {
  const root = resolve(output);
  const names = await siteInventory(root);
  const check = async (name, expected) => {
    if (!names.delete(name)) throw Error('SITE_AUSENTE');
    const bytes = await readFile(join(root, name));
    if (!bytes.length || !bytes.equals(Buffer.from(expected))) throw Error('SITE_DIVERGENTE');
  };
  for (const [source, name] of sources) {
    const expected = await sourceBytes(source);
    await check(name, expected);
    if (name.endsWith('.js.map')) await verifyBrowserMap(source, expected);
  }
  const manifest = JSON.parse(await readFile(join(root, 'manifests/plugin.json'), 'utf8'));
  await verifyPlugin(root, manifest);
  for (const [name, bytes] of portalFiles(data)) await check('docs/' + name, bytes);
  if (names.size) throw Error('SITE_EXCEDENTE');
}
