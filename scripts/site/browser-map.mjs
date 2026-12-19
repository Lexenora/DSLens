/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { readAsset } from './asset-file.mjs';

const base = 'package/dslens/dist/javascript/';
const core = ['core.ts', 'browser.ts'];
const plugin = ['pipeline', 'host', 'view', 'controller', 'lifecycle', 'public'].map(name => 'plugin/' + name + '.ts');
const matrix = new Map([
  ['browser.js.map', core],
  ['browser.min.js.map', core],
  ['plugin.js.map', ['plugin.ts', ...plugin]],
  ['dslens.browser.min.js.map', ['plugin/global.ts', ...core, 'dslens.entry.js']],
  ['dslens-plugin.browser.min.js.map', ['plugin/global.ts', ...plugin, 'dslens-plugin.entry.js']],
]);

/** Somente fontes já distribuídas. As entradas virtuais do build são cobertas pelo hash do plugin. */
export async function verifyBrowserMap(source, bytes) {
  const name = source.slice(base.length);
  const expected = matrix.get(name);
  if (!source.startsWith(base) || !expected) throw Error('SITE_MAP');
  const data = JSON.parse(bytes);
  if (data?.version !== 3 || Object.keys(data).sort().join() !== 'mappings,names,sources,sourcesContent,version' ||
      !Array.isArray(data.sources) || !Array.isArray(data.sourcesContent) ||
      data.sources.length !== expected.length || data.sourcesContent.length !== expected.length ||
      typeof data.mappings !== 'string' || !data.mappings || !Array.isArray(data.names))
    throw Error('SITE_MAP');
  for (const path of expected) {
    const index = data.sources.indexOf('../../../../src/ts/' + path);
    const content = data.sourcesContent[index];
    if (index < 0 || typeof content !== 'string' || !content) throw Error('SITE_MAP');
    if (path.endsWith('.ts') && !(await readAsset('package/dslens/src/' + path)).equals(Buffer.from(content)))
      throw Error('SITE_MAP');
  }
}
