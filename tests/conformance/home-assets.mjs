/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicPage } from '../../scripts/site/identity.mjs';
import { sourceBytes } from '../../scripts/site/home-assets.mjs';

// Reserva própria para o HTML da identidade, o SVG da assinatura e o favicon vetorial.
const identityBudget = 8100;
async function identityBytes() {
  const bytes = await Promise.all(['horizontal/negativa.svg', 'horizontal/cor.svg', 'icons/favicon.svg']
    .map(async file => (await sourceBytes('brand/' + file)).length + 300));
  return Math.max(bytes[0], bytes[1]) + bytes[2];
}

// Mesma transformação do build, sem importar o portal, ler traduções ou escrever em site/dist.
const paths = [
  ['site/src/index.html', 'index.html'],
  ['site/src/assets/home.ts', 'assets/home.js'],
  ['site/src/assets/site.scss', 'assets/site.css'],
  ['site/src/assets/signal.svg', 'assets/signal.svg'],
  ['site/src/assets/site.tsx', 'assets/site.js'],
  ['demo/shared/demo-core.js', 'assets/demo-core.js'],
];

export async function measureHome(site) {
  let cold = 0;
  let total = await identityBytes();
  for (const [source, file] of paths) {
    const data = await sourceBytes(source);
    assert.ok(data.length, file);
    if (site) assert.deepEqual(await readFile(site + file), data);
    else assert.deepEqual(await sourceBytes(source), data);
    // Neste perfil o Chrome contabiliza 300 bytes adicionais por resposta sem cache.
    total += data.length + 300;
    if (file === 'assets/signal.svg') cold = total;
  }
  assert.ok(cold > 0 && cold <= 10522 + identityBudget && total <= 25694 + identityBudget, 'Home acima da referência ' + cold + '/' + total);
  return { cold, total };
}

/** Orçamento por rota sem cache. Manter a mesma aproximação de 300 bytes por resposta. */
export async function measureQueries(site) {
  const assets = [
    'assets/plugin/dslens-plugin.css', 'assets/query.css', 'assets/plugin/dslens.browser.min.js',
    'assets/plugin/dslens-plugin.browser.min.js', 'assets/query.js',
  ];
  const size = async path => (await readFile(site + path)).length + 300;
  const shared = await identityBytes() + (await Promise.all(assets.map(size))).reduce((sum, bytes) => sum + bytes, 0);
  const costs = {};
  for (const page of ['json', 'github', 'pipeline', 'xml', 'head']) {
    const path = 'demos/' + page + '.html';
    const html = await readFile(site + path, 'utf8');
    const source = (await readFile('site/src/' + path, 'utf8')).replaceAll('\r\n', '\n');
    const literals = text => text.match(/<pre\b[^>]*>[\s\S]*?<\/pre>/gu);
    assert.deepEqual(literals(html), literals(source));
    assert.ok(!html.includes('\r') && html.length < publicPage(path, source).length);
    const urls = [...html.matchAll(/<(?:link(?= rel="stylesheet")|script)\b[^>]*?(?:href|src)="([^"]+)"/gu)];
    assert.deepEqual(urls.map(match => match[1]), assets.map(asset => '../' + asset));
    assert.deepEqual(urls.slice(2).map(match => match[0].split(' src=')[0]),
      ['<script defer', '<script defer', '<script type="module"']);
    assert.ok(urls.at(-1).index < html.indexOf('</head>'));
    const cold = shared + await size(path);
    // O corpo variável da API pública não faz parte dos ativos do site.
    const response = page === 'head' ? 300 : page === 'github' ? 0
      : await size(page === 'xml' ? 'fixtures/catalog.xml' : 'fixtures/users.json');
    const total = cold + response;
    const [opening, limit] = page === 'pipeline' ? [41100, 41600] : [40600, 41000];
    assert.ok(cold <= opening + identityBudget && total <= limit + identityBudget, path + ' acima do orçamento ' + cold + '/' + total);
    costs[page] = { cold, total };
  }
  return costs;
}
