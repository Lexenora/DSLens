/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { inventoryProof, verifyServed } from '../../scripts/publish/pages-served.mjs';

const revision = 'a'.repeat(40);
const base = 'https://lexenora.github.io/DSLens/';
const proof = await inventoryProof(revision);
assert.equal(proof, await inventoryProof(revision));
const data = JSON.parse(gunzipSync(Buffer.from(proof, 'base64')));
const total = data.files.length + 2;
const entries = new Map();
for (const [name] of data.files) entries.set(name, await readFile('site/dist/' + name));
const sent = [];
const delays = [];
const wait = async delay => delays.push(delay);
let mode;
let count;
async function request(url, options) {
  sent.push({ url, options });
  const path = decodeURIComponent(url.pathname.slice(base.length - url.origin.length));
  const file = path === '' || path === 'docs/' ? path + 'index.html' : path;
  let body = entries.get(file);
  let type = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' :
    file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
  if (path === 'assets/home.js') {
    ++count;
    if (mode === 'retry' && count === 1) throw Error('detalhe privado');
    if (mode === 'retry' && count === 2) return new Response(null, { status: 503 });
    if (mode === '404') return new Response(null, { status: 404 });
    if (mode === 'redirect') return new Response(null, { status: 302 });
    if (mode === 'stale') body = Buffer.alloc(body.length);
    if (mode === 'short') body = body.subarray(1);
    if (mode === 'long') body = Buffer.concat([body, Buffer.from('x')]);
    if (mode === 'mime') type = 'text/html';
    if (mode === 'timeout') throw Error('detalhe privado');
  }
  return new Response(body, { headers: { 'Content-Type': type + '; charset=utf-8' } });
}

for (const url of ['http://dslens.jcem.pro/', base + '../', 'https://example.invalid/', base + '?next=1'])
  await assert.rejects(verifyServed(url, revision, proof, request, wait), /PAGES_DESTINO/u);
await assert.rejects(verifyServed(base, 'b'.repeat(40), proof, request, wait), /PAGES_REVISAO/u);
for (const files of [[], [...data.files, data.files[0]], ...['../test', '.git/config', '%2e%2e/file', 'a\\b']
  .map(name => [...data.files, [name, 1, '0'.repeat(64)]])]) {
  const bad = gzipSync(JSON.stringify({ revision, files })).toString('base64');
  await assert.rejects(verifyServed(base, revision, bad, request, wait), /PAGES_IN/u);
}
assert.equal(sent.length, 0);
for (mode of ['ok', 'retry', '404', 'redirect', 'timeout', 'mime', 'short', 'long', 'stale']) {
  count = sent.length = delays.length = 0;
  const check = verifyServed(base, revision, proof, request, wait);
  if (mode === 'ok' || mode === 'retry') assert.equal(await check, total);
  else await assert.rejects(check, error => error.message === 'PAGES_ENTREGA_DIVERGENTE 1/' + total + ' assets/home.js');
  assert.equal(count, mode === 'ok' ? 1 : 3);
  assert.deepEqual(delays, mode === 'ok' ? [] : [3000, 10000]);
  assert.equal(sent.length, total + count - 1);
  for (const { url, options } of sent) {
    assert.ok(url.href.startsWith(base));
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers, undefined);
    assert.ok(options.signal instanceof AbortSignal);
  }
}
console.log('PAGES_SERVED_OK', total);
