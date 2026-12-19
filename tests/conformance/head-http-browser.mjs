/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const browser = process.env.DSLENS_BROWSER_EXECUTABLE;
if (!browser) throw new Error('Configure DSLENS_BROWSER_EXECUTABLE com um navegador Chromium.');
const bundle = await readFile('package/dslens/dist/javascript/browser.js');
const observations = [];
let pageOrigin;
let report;
let pendingImage;

function listen(server) {
  return new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => accept('http://127.0.0.1:' + server.address().port));
  });
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
}

// Esta função é enviada como módulo à página e executada pelo navegador.
async function browserCases(origin) {
  const { resolveParserExpression, resolveDslData } = await import('/browser.js');
  const run = (request, path, options) =>
    resolveParserExpression('${"' + origin + '/data";request=' + JSON.stringify(request) + '}' + path, options);
  const values = [];
  for (const path of ['.status', '.headers.["x-visible"]', '.headers.["x-unexposed"]', '.headers.["set-cookie"]', '.body']) {
    values.push(await run({ method: 'HEAD' }, path));
  }
  values.push(await run({
    method: 'HEAD', headers: { 'X-Key': { env: 'KEY' } }, body: { encoding: 'json', value: { id: 7 } },
  }, '.status', { env: { KEY: 'fixture' } }));
  // A identificação de XML precisa aceitar elementos nativos inclusive de outro realm.
  const frame = document.body.appendChild(document.createElement('iframe'));
  try {
    for (const realm of [window, frame.contentWindow]) {
      const root = new realm.DOMParser().parseFromString(
        '<r><item id="a">luz</item></r>', 'application/xml',
      ).documentElement;
      values.push(resolveDslData(root, '.item.@id'), resolveDslData(root, '.item.text()'));
    }
    let calls = 0;
    const fake = {
      nodeType: 1, tagName: 'campo',
      get childNodes() { calls++; return []; },
      getAttribute() { calls++; return 'acesso'; },
    };
    values.push(resolveDslData(fake, '.tagName'), resolveDslData(fake, '.@id'), calls);
  } finally {
    frame.remove();
  }
  return values;
}

const endpoint = createServer(async (request, response) => {
  if (request.headers.origin !== pageOrigin || request.url !== '/data') {
    response.writeHead(403).end();
    return;
  }
  observations.push([request.method, request.url, request.headers['x-key'], await readBody(request)]);
  response.writeHead(request.method === 'HEAD' ? 404 : 204, {
    'access-control-allow-origin': pageOrigin,
    'access-control-allow-methods': 'HEAD, POST, OPTIONS',
    'access-control-allow-headers': 'Content-Type, X-Key',
    'access-control-expose-headers': 'X-Visible',
    'x-visible': 'exposto', 'x-unexposed': 'oculto', 'set-cookie': 'private=fixture',
  }).end();
});

const api = await listen(endpoint);
const site = createServer(async (request, response) => {
  switch (request.url) {
    case '/browser.js':
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(bundle);
      break;
    case '/pending':
      // O dump do DOM aguarda a imagem até o módulo devolver o resultado real.
      if (report) response.end();
      else pendingImage = response;
      break;
    case '/report':
      if (request.method !== 'POST' || request.headers.origin !== pageOrigin) {
        response.writeHead(403).end();
        break;
      }
      report = await readBody(request);
      response.end();
      pendingImage?.end();
      break;
    case '/':
      response.writeHead(200, { 'content-type': 'text/html' }).end(
        '<img src="/pending"><script type="module">const result=await (' + browserCases.toString() +
        ')(' + JSON.stringify(api) + ').catch(e=>[e.name]);await fetch("/report",{method:"POST",body:JSON.stringify(result)});</script>',
      );
      break;
    default:
      response.writeHead(404).end();
  }
});

const runtime = resolve('.runtime');
let profile;
try {
  pageOrigin = await listen(site);
  await mkdir(runtime, { recursive: true });
  profile = await mkdtemp(join(runtime, 'head-browser-profile-'));
  await promisify(execFile)(browser, [
    '--headless', '--dump-dom', '--disable-extensions', '--disable-background-networking', '--no-first-run',
    '--disable-sync', '--no-proxy-server', '--user-data-dir=' + profile, pageOrigin,
  ], { timeout: 25000, windowsHide: true });
  assert.deepEqual(JSON.parse(report), [
    '404', 'exposto', null, null, null, '204', 'a', 'luz', 'a', 'luz', 'campo', null, 0,
  ]);
  assert.deepEqual(observations.map(([method]) => method), ['HEAD', 'HEAD', 'HEAD', 'HEAD', 'HEAD', 'OPTIONS', 'POST']);
  assert.deepEqual(observations.at(-1), ['POST', '/data', 'fixture', '{"id":7}']);
  console.log('BROWSER_HEAD_CORS_OK');
} finally {
  for (const server of [site, endpoint]) {
    server.closeAllConnections();
    await new Promise(accept => server.close(accept));
  }
  if (profile && dirname(resolve(profile)) === runtime)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
