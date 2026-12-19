/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';

const destinations = new Set(['https://dslens.jcem.pro/', 'https://lexenora.github.io/DSLens/']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const required = ['index.html', 'docs/index.html', 'docs/history.json', 'manifests/plugin.json',
  'assets/home.js', 'assets/browser.min.js.map', 'demos/head.html', 'demos/json.html', 'demos/xml.html'];

function validate(revision, files) {
  if (!/^[0-9a-f]{40}$/u.test(revision) || !Array.isArray(files)) throw Error('PAGES_REVISAO');
  const names = new Set();
  for (const [name, size, hash] of files) {
    if (typeof name !== 'string' || names.has(name) || /[\\%?#\u0000-\u001f]/u.test(name) ||
        name.split('/').some(part => !part || part.startsWith('.')) ||
        !Number.isSafeInteger(size) || size <= 0 || !/^[0-9a-f]{64}$/u.test(hash))
      throw Error('PAGES_INVENTARIO');
    names.add(name);
  }
  if (required.some(name => !names.has(name))) throw Error('PAGES_INCOMPLETO');
}

/** A lista segue entre jobs, fora da árvore enviada ao Pages. */
export async function inventoryProof(revision) {
  const { siteInventory } = await import('../site/verify.mjs');
  const { readAsset } = await import('../site/asset-file.mjs');
  const files = [];
  for (const name of [...await siteInventory('site/dist')].sort()) {
    const bytes = await readAsset('site/dist/' + name);
    files.push([name, bytes.length, digest(bytes)]);
  }
  validate(revision, files);
  const proof = gzipSync(JSON.stringify({ revision, files })).toString('base64');
  if (proof.length > 100000) throw Error('PAGES_INVENTARIO_LIMITE');
  return proof;
}

async function matches(request, url, size, hash) {
  const response = await request(url, {
    redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    return false;
  }
  const type = response.headers.get('content-type')?.split(';')[0].toLowerCase();
  const path = url.pathname;
  if (((path.endsWith('/') || path.endsWith('.html')) && type !== 'text/html') ||
      (path.endsWith('.js') && !['text/javascript', 'application/javascript'].includes(type)) ||
      (path.endsWith('.css') && type !== 'text/css')) {
    await response.body?.cancel();
    return false;
  }
  const sum = createHash('sha256');
  let count = 0;
  for await (const chunk of response.body) {
    count += chunk.length;
    if (count > size) return false;
    sum.update(chunk);
  }
  return count === size && sum.digest('hex') === hash;
}

/** Só refaz leituras públicas pendentes. Nunca repete o deploy. */
export async function verifyServed(base, revision, proof, request = fetch, wait = pause) {
  if (base === 'https://dslens.jcem.pro' || base === 'https://lexenora.github.io/DSLens') base += '/';
  if (!destinations.has(base)) throw Error('PAGES_DESTINO');
  if (!proof || proof.length > 100000) throw Error('PAGES_INVENTARIO');
  const data = JSON.parse(gunzipSync(Buffer.from(proof, 'base64'), { maxOutputLength: 1048576 }));
  if (data.revision !== revision) throw Error('PAGES_REVISAO');
  validate(revision, data.files);
  const pending = new Map();
  for (const [name, size, hash] of data.files) {
    const path = name.split('/').map(encodeURIComponent).join('/');
    pending.set(path, [size, hash]);
    if (name === 'index.html' || name === 'docs/index.html')
      pending.set(path.slice(0, -'index.html'.length), [size, hash]);
  }
  const total = pending.size;
  for (const delay of [0, 3000, 10000]) {
    if (delay) await wait(delay);
    const paths = [...pending.keys()].values();
    const verify = async () => {
      for (const path of paths) {
        try {
          if (await matches(request, new URL(path, base), ...pending.get(path))) pending.delete(path);
        } catch {
          // Manter a rota pendente sem registrar corpo, cabeçalhos ou exceções de transporte.
        }
      }
    };
    await Promise.all(Array.from({ length: 4 }, verify));
    if (!pending.size) return total;
  }
  throw Error('PAGES_ENTREGA_DIVERGENTE ' + pending.size + '/' + total + ' ' + (pending.keys().next().value || '/'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_SHA, PAGE_URL, PAGE_PROOF } = process.env;
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', timeout: 10000 }).trim();
  if (revision !== GITHUB_SHA || process.argv.length !== 3) throw Error('PAGES_REVISAO');
  if (process.argv[2] === 'inventory') console.log('proof=' + await inventoryProof(revision));
  else if (process.argv[2] === 'verify')
    console.log('PAGES_ENTREGA_OK', revision, await verifyServed(PAGE_URL, revision, PAGE_PROOF));
  else throw Error('PAGES_MODO');
}
