/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { readFile, lstat, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import boundary from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';

const root = boundary.resolveRepositoryBoundary(fileURLToPath(new URL('../../', import.meta.url)));
export const siteTarget = path => boundary.assertRepositoryTarget(root, path);

/** Validar também insumos indiretos como o SCSS comum, que não são copiados para o site. */
export async function readAsset(path) {
  const file = siteTarget(path);
  const info = await lstat(file);
  if (!info.isFile() || info.nlink !== 1 || await realpath(file) !== file) throw Error('SITE_FILE');
  return readFile(file);
}
