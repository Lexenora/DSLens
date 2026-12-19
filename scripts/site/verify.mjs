/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { portalFiles } from './portal.mjs';
import { sourceBytes } from './home-assets.mjs';

export { sourceBytes };

// Lista fechada para impedir a cópia de configurações, caches e arquivos temporários.
export const sources = [
  ['site/src/index.html', 'index.html'],
  ['site/src/assets/home.ts', 'assets/home.js'],
  ...['users.json', 'catalog.xml', 'users.yaml'].map(name => ['demo/offline/fixtures/' + name, 'fixtures/' + name]),
  ['site/src/assets/site.tsx', 'assets/site.js'],
  ['site/src/assets/site.scss', 'assets/site.css'],
  ...['portal.css', 'signal.svg'].map(name => ['site/src/assets/' + name, 'assets/' + name]),
  ['demo/shared/demo-core.js', 'assets/demo-core.js'],
  ['package/dslens/dist/javascript/browser.min.js', 'assets/dslens.browser.min.js'],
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

/** Confere o produto, a demo, os manifestos e cada página contra o mesmo estado Git da geração. */
export async function verifySite(output, data) {
  const root = resolve(output);
  if (await realpath(root) !== root) throw Error('SITE_RAIZ');
  const names = new Set();
  await inventory(root, names);
  const check = async (name, expected) => {
    if (!names.delete(name)) throw Error('SITE_AUSENTE');
    const bytes = await readFile(join(root, name));
    if (!bytes.length || !bytes.equals(Buffer.from(expected))) throw Error('SITE_DIVERGENTE');
  };
  for (const [source, name] of sources) await check(name, await sourceBytes(source));
  for (const [name, bytes] of portalFiles(data)) await check('docs/' + name, bytes);
  if (names.size) throw Error('SITE_EXCEDENTE');
}
