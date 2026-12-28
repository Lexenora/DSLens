/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { siteInventory } from '../../scripts/site/verify.mjs';

const site = 'site/dist/';
const paths = await siteInventory(site);
const read = name => readFile(site + name, 'utf8');
const pages = [...paths].filter(path => path.endsWith('.html'));
const base = 'https://dslens.jcem.pro/';
function checkUrl(url) {
  assert.ok(url.startsWith(base), url);
  const path = decodeURIComponent(url.slice(base.length));
  assert.ok(paths.has(path.endsWith('/') || !path ? path + 'index.html' : path), path);
}
for (const page of pages) {
  const html = await read(page);
  const head = html.split('</head>')[0];
  const urls = [...head.matchAll(/rel="canonical" href="([^"]+)"/gu)];
  assert.equal(urls.length, 1, page);
  checkUrl(urls[0][1]);
  assert.ok(head.includes('property="og:url" content="' + urls[0][1] + '"'));
  assert.match(head, /name="description" content="[^"]+"/u);
  assert.match(head, /name="twitter:card" content="summary_large_image"/u);
  assert.match(head, /sizes="1024x1024"/u);
  assert.match(head, /img-src 'self'/u);
  for (const [, url] of head.matchAll(/(?:hreflang="[^"]+" href|property="og:image" content)="([^"]+)"/gu))
    checkUrl(url);
  const header = html.match(/<header>.*?<\/header>/su)[0];
  assert.match(header, /<img alt="DSLens"/u);
  const local = [...head.matchAll(/href="(?!https:)([^"]+)"/gu)].map(m => m[1]);
  for (const [, set] of header.matchAll(/(?:srcset|src)="([^"]+)"/gu))
    local.push(...set.split(', ').map(item => item.split(' ')[0]));
  for (const href of local) assert.ok(paths.has(posix.join(posix.dirname(page), href)), page + ' -> ' + href);
}
for (const [, url] of (await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/gu)) checkUrl(url);
for (const icon of JSON.parse(await read('site.webmanifest')).icons) {
  const png = await readFile(site + icon.src);
  assert.equal(icon.sizes, png.readUInt32BE(16) + 'x' + png.readUInt32BE(20));
}
const ico = await readFile(site + 'favicon.ico');
assert.equal(ico.readUInt16LE(4), 6);
for (let i = 0; i < 6; ++i) {
  const k = 6 + i * 16;
  const start = ico.readUInt32LE(k + 12);
  const size = [16, 32, 48, 64, 128, 256][i];
  assert.equal(ico[k] || 256, size);
  assert.deepEqual(ico.subarray(start, start + ico.readUInt32LE(k + 8)), await readFile('brand/icons/icon-' + size + '.png'));
}
console.log('IDENTIDADE_OK', pages.length);
