/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createHash } from 'node:crypto';
import { readAsset, siteTarget } from '../site/asset-file.mjs';
import { offlineFiles } from '../site/preview.mjs';
import { loadHistory } from '../site/portal.mjs';
import { sources, siteInventory, verifySite } from '../site/verify.mjs';
import { checkPackagePaths, packageFilename } from './npm-archive.mjs';

/** Não publicar uma seleção parcial se faltar o catálogo compartilhado, um mapa ou o portal. */
export async function distributionFiles(pkg, preview) {
  const archive = preview?.[0];
  if (!Array.isArray(preview) || preview.length !== 1 || archive?.name !== pkg.name ||
      archive.version !== pkg.version || archive.filename !== packageFilename(pkg) ||
      !Array.isArray(archive.files) || archive.entryCount !== archive.files.length)
    throw Error('MAPA_PACOTE');
  const paths = new Set();
  const include = path => {
    if (paths.has(path)) throw Error('MAPA_DUPLICADO');
    paths.add(path);
  };
  for (const path of checkPackagePaths(archive.files)) include('package/dslens/' + path);
  for (const url of offlineFiles) {
    const path = url.slice(1);
    if (path.startsWith('demo/')) include(path);
    else if (!paths.has(path)) throw Error('MAPA_DEMO');
  }

  const inventory = await siteInventory(siteTarget('package/dslens'));
  if (inventory.size !== archive.entryCount || archive.files.some(file => !inventory.has(file.path)))
    throw Error('MAPA_INVENTARIO');

  for (const [path] of sources) if (path.startsWith('manifests/')) include(path);
  const index = JSON.parse(await readAsset('manifests/components/index.json'));
  if (index.package !== pkg.name || !index.components?.length) throw Error('MAPA_COMPONENTES');
  for (const { id, manifest, documentation } of index.components) {
    if (!/^[a-z][a-z0-9-]*$/u.test(id) || manifest !== 'manifests/components/' + id + '.json' ||
        !paths.has(manifest) || documentation !== 'docs/components/' + id + '.md')
      throw Error('MAPA_COMPONENTE');
    include(documentation);
  }

  const site = siteTarget('site/dist');
  await verifySite(site, loadHistory(false));
  for (const name of await siteInventory(site)) include('site/dist/' + name);
  const files = [];
  for (const path of [...paths].sort()) {
    const content = await readAsset(path);
    files.push({ path, size: content.length, sha256: createHash('sha256').update(content).digest('hex'),
      policy: 'replace-generated' });
  }
  return files;
}
