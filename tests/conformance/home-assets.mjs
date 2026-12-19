/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sourceBytes } from '../../scripts/site/home-assets.mjs';

// Mesma transformação do build, sem importar o portal, ler traduções ou escrever em site/dist.
const paths = [
  ['site/src/index.html', 'index.html'],
  ['site/src/assets/home.ts', 'assets/home.js'],
  ['site/src/assets/site.scss', 'assets/site.css'],
  ['site/src/assets/signal.svg', 'assets/signal.svg'],
  ['site/src/assets/site.tsx', 'assets/site.js'],
  ['demo/shared/demo-core.js', 'assets/demo-core.js'],
  ['package/dslens/dist/javascript/browser.min.js', 'assets/dslens.browser.min.js'],
];

export async function measureHome(site) {
  let cold = 0;
  let total = 0;
  for (const [source, file] of paths) {
    const data = await sourceBytes(source);
    assert.ok(data.length, file);
    if (site) assert.deepEqual(await readFile(site + file), data);
    else assert.deepEqual(await sourceBytes(source), data);
    if (file === 'assets/dslens.browser.min.js') assert.deepEqual(data, await readFile(source));
    // Neste perfil o Chrome contabiliza 300 bytes adicionais por resposta sem cache.
    total += data.length + 300;
    if (file === 'assets/signal.svg') cold = total;
  }
  assert.ok(cold > 0 && cold <= 10522 && total <= 25694, 'Home acima da referência ' + cold + '/' + total);
  return { cold, total };
}
