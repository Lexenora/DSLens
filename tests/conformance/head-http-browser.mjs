/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

import { publicSamples } from './public-data.mjs';

const samplePayload = Buffer.from(JSON.stringify(await publicSamples()));
const browser = process.env.DSLENS_BROWSER_EXECUTABLE;
if (!browser) throw new Error('Configure DSLENS_BROWSER_EXECUTABLE com um navegador Chromium.');
const bundle = await readFile('package/dslens/dist/javascript/browser.js');
const minified = await readFile('package/dslens/dist/javascript/browser.min.js');
const xmlVectors = await readFile('tests/conformance/selectors-v4-xml.json');
const discovery = await readFile('package/dslens/dist/typescript/provenance/discovery.js');
const css = await readFile('package/dslens/dist/css/dslens-plugin.css');
const hostModules = new Map([
  ['/plugin-global-check.mjs', await readFile('tests/conformance/plugin-global-browser.mjs')],
  ['/all-in-one.js', await readFile('package/dslens/dist/javascript/all-in-one.js')],
  ['/plugin-layout-check.mjs', await readFile('tests/conformance/plugin-layout-browser.mjs')],
  ['/plugin.js', await readFile('package/dslens/dist/javascript/plugin.js')],
  ['/plugin-esm-check.mjs', await readFile('tests/conformance/plugin-esm-browser.mjs')],
  ['/plugin/lifecycle.js', await readFile('package/dslens/dist/typescript/plugin/lifecycle.js')],
  ['/plugin/lifecycle-check.mjs', await readFile('tests/conformance/plugin-lifecycle-browser.mjs')],
  ['/plugin/controller.js', await readFile('package/dslens/dist/typescript/plugin/controller.js')],
  ['/plugin/controller-check.mjs', await readFile('tests/conformance/plugin-controller-browser.mjs')],
  ['/plugin/view.js', await readFile('package/dslens/dist/typescript/plugin/view.js')],
  ['/plugin/view-check.mjs', await readFile('tests/conformance/plugin-view-browser.mjs')],
  ['/plugin/host.js', await readFile('package/dslens/dist/typescript/plugin/host.js')],
  ['/plugin/pipeline.js', await readFile('package/dslens/dist/typescript/plugin/pipeline.js')],
  ['/plugin/check.mjs', await readFile('tests/conformance/plugin-host-browser.mjs')],
]);
for (const name of ['dslens', 'dslens-plugin', 'dslens-all']) {
  for (const variant of ['.browser.js', '.browser.min.js']) {
    hostModules.set('/' + name + variant, await readFile('package/dslens/dist/javascript/' + name + variant));
  }
}
const frameworks = process.env.DSLENS_FRAMEWORKS === '1';
if (frameworks) {
  const { buildExamples } = await import('./frameworks/readme.mjs');
  for (const client of ['react', 'preact']) {
    hostModules.set('/' + client + '-example.js', await buildExamples(client));
    hostModules.set('/' + client + '-all-example.js', await buildExamples(client, true));
  }
}
const xmlCalls = [];
const observations = [];
let pageOrigin;
let report;
let pendingImage;
let layoutReady = false;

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
async function browserCases(origin, frameworks) {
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
    const vectors = await (await fetch('/xml.json')).json();
    const samples = await (await fetch('/samples.json')).json();
    const min = await import('/browser.min.js');
    const failures = [];
    for (const realm of [window, frame.contentWindow]) {
      const root = new realm.DOMParser().parseFromString(
        '<r><item id="a">luz</item></r>', 'application/xml',
      ).documentElement;
      values.push(resolveDslData(root, '.item.@id'), resolveDslData(root, '.item.text()'));
      const parse = xml => new realm.DOMParser().parseFromString(xml, 'application/xml').documentElement;
      const catalog = parse(vectors.xml);
      const deep = parse('<r>' + '<i>'.repeat(33) + 'x' + '</i>'.repeat(33) + '</r>');
      const dense = parse('<r><row>' + '<k>x</k>'.repeat(1024) + '</row></r>');
      const wide = parse('<r>' + '<i/>'.repeat(10000) + '</r>');
      // O filtro e a projeção devem compartilhar a leitura do mesmo texto.
      const longText = parse('<r><i>' + '<!--x-->'.repeat(5200) + 'sol</i></r>');
      const mixed = parse('<r><i>a<!--ignorar--><![CDATA[b]]><k>c</k>d</i>fora</r>');
      let reads = 0;
      for (const element of [mixed, mixed.firstChild]) {
        for (const key of ['nodeType', 'childNodes', 'textContent', 'localName', 'namespaceURI', 'getAttributeNS']) {
          Object.defineProperty(element, key, { get() { reads++; throw new Error(key); } });
        }
      }
      for (const resolve of [resolveDslData, min.resolveDslData]) {
        function check(node, path, expected) {
          const actual = resolve(node, path);
          if (actual !== expected) failures.push([realm === window ? 'main' : 'frame',
            resolve === resolveDslData ? 'esm' : 'min', path, expected, actual]);
        }
        for (const { path, expected } of vectors.cases) check(catalog, path, expected);
        for (const { format, data, cases } of samples) {
          const input = format === 'xml' ? parse(data) : data;
          for (const { path, expected } of cases) check(input, path, expected);
        }
        for (const path of vectors.invalid) check(catalog, path, null);
        check(mixed, '.i.text()', 'abcd');
        check(mixed, '.i', 'abcd');
        check(mixed, 'count(.i.@id)', '0');
        check(deep, '.text()', null);
        check(deep, '.i.text()', 'x');
        check(wide, 'count(.ausente)', null);
        check(longText, 'all(.r[?(@.i)]->value)', '[]');
        check(longText, 'all([?(literal(@.i,"sol"))]->value)', '["sol"]');
        check(catalog, 'all(..@{https://example.test/ns}id)', '["ns-c"]');
        check(catalog, 'all(.livro[?(regex(@.@class,"^BOTAO","i"))].@id)', '["a","c"]');
        check(catalog, 'all(.livro[?(regex(name(@.titulo),"^TITULO$","i"))]->value)', '["sol","sol","lua","sol"]');
        check(catalog, 'all(.livro[?(!regex(@.titulo.text(),"sol",""))].@id)', '["b","d"]');
        check(catalog, 'count(.livro[?(regex(@.text(),"(a+)+$",""))])', null);
        check(dense, 'count(.row[?(@.k)]->value)', '1024');
        check(dense, 'count(.row[?(@.k)]->item)', '1');
        const extra = dense.firstChild.appendChild(dense.firstChild.firstChild.cloneNode(true));
        check(dense, 'count(.row[?(@.k)]->value)', null);
        extra.remove();
      }
      if (reads) failures.push(['acessos ao dado', reads]);
    }
    // A fachada deve entregar o elemento nativo ao seletor, sem achatar atributos ou texto.
    const url = location.origin + '/catalog.xml';
    const get = '${"' + url + '"}';
    const post = '${"' + url + '";request=' + JSON.stringify({
      method: 'POST', body: { encoding: 'json', value: { id: 1 } },
    }) + '}';
    for (const resolve of [resolveParserExpression, min.resolveParserExpression]) {
      if (await resolve(get + '.book.title.text()') !== 'Luz & <b>cor</b>') failures.push('GET XML');
      if (await resolve(post + '.book.@{urn:catalog}id') !== 'b1') failures.push('POST XML');
      const original = DOMParser.prototype.parseFromString;
      let parses = 0;
      DOMParser.prototype.parseFromString = function (...args) {
        parses++;
        return original.apply(this, args);
      };
      try {
        for (const [type, data, expectedParses] of [
          ['application/xml', '<!DOCTYPE r><r>private</r>', 0],
          ['text/xml', '<!DoCtYpE r><r>private</r>', 0],
          ['text/html; charset=utf-8', '{"x":"private"}', 0],
          ['application/xhtml+xml', '{"x":"private"}', 0],
          ['application/xml', '<r><unclosed>private</r>', 1],
          ['application/xml', '<HTML><body>private</body></HTML>', 1],
          ['text/xml', '<body xmlns="http://www.w3.org/1999/xhtml">private</body>', 1],
        ]) {
          parses = 0;
          const errors = [];
          const fetcher = async () => new Response(data, { headers: { 'Content-Type': type } });
          const result = await resolve(get + '.text()', { fetcher }, (msg) => errors.push(msg));
          if (result !== null || parses !== expectedParses || errors.length !== 1 ||
              errors[0] !== 'Source resolution failed') failures.push(['XML inválido', type, parses]);
        }
        parses = 0;
        const head = '${"' + url + '";{"method":"HEAD"}}.status';
        const fetcher = async () => new Response('<r/>', { headers: { 'Content-Type': 'application/xml' } });
        if (await resolve(head, { fetcher }) !== '200' || parses) failures.push('HEAD XML');
      } finally {
        DOMParser.prototype.parseFromString = original;
      }
    }
    values.push(failures);

    // Listas de outro contexto DOM não dependem do protótipo da página.
    const { discoverHistory } = await import('/discovery.js');
    const source = 'https://example.invalid/history';
    const sources = frame.contentWindow.Array.of(source);
    const requests = [];
    sources[Symbol.iterator] = function* () { yield 'http://unexpected.invalid'; };
    const options = { sources, maxBytes: 32, timeoutMs: 3000 };
    const result = await discoverHistory(options, async (url, init) => {
      requests.push([url, init.credentials, init.redirect, init.cache]);
      return new Response('{"trusted":true}');
    });
    const aborted = await discoverHistory({ ...options, signal: AbortSignal.abort() },
      async () => { requests.push('unexpected'); });
    const malformed = await discoverHistory(options,
      async () => new Response('{"x":1,"x":2}'));
    const accessor = await discoverHistory({
      ...options, get sources() { requests.push('getter'); return sources; },
    }, async () => { requests.push('unexpected'); });
    values.push(result, aborted, malformed, accessor, requests);
    const { verifyHosts } = await import('/plugin/check.mjs');
    values.push(verifyHosts(frame.contentWindow));
    const { verifyRendering } = await import('/plugin/view-check.mjs');
    values.push(verifyRendering(frame.contentWindow));
    const { verifyController } = await import('/plugin/controller-check.mjs');
    values.push(await verifyController(frame.contentWindow, resolveParserExpression));
    const { verifyLifecycle } = await import('/plugin/lifecycle-check.mjs');
    values.push(await verifyLifecycle(frame.contentWindow, resolveParserExpression));
    const { verifyPlugin } = await import('/plugin-esm-check.mjs');
    values.push(await verifyPlugin(frame.contentWindow));
    const { verifyLayout } = await import('/plugin-layout-check.mjs');
    values.push(await verifyLayout());
    const { verifyGlobals } = await import('/plugin-global-check.mjs');
    values.push(await verifyGlobals());
    if (frameworks) {
      for (const client of ['react', 'preact', 'react-all', 'preact-all']) {
        const example = await import('/' + client + '-example.js');
        values.push(await example.verify());
      }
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
  if (hostModules.has(request.url)) {
    response.writeHead(200, { 'content-type': 'text/javascript' }).end(hostModules.get(request.url));
    return;
  }
  switch (request.url) {
    case '/layout-before':
    case '/layout-after': {
      const after = request.url === '/layout-after';
      const lines = ['serif', 'monospace'].flatMap(family =>
        ['ltr', 'rtl'].map(direction =>
          '<p dir="' + direction + '" style="width:14em;font:700 23px/1.3 ' + family + '">' +
          'Antes <span data-dslens-plugin data-dslens-expression=\'${"' + pageOrigin + '/controller.json"}.item\'>' +
          '<span data-dslens-result>&lt;b&gt;texto&lt;/b&gt;</span></span> depois do resultado</p>',
        ),
      );
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(
        '<!doctype html><meta charset="utf-8">' +
        (after ? '<link rel="stylesheet" href="/plugin.css">' : '') +
        '<body>' + lines.join('') +
        (after ? '<script type="module">import {scan} from "/plugin.js";' +
          'const report=await scan();if(report.resolved===4)await fetch("/layout-ready",{method:"POST"});</script>' : ''),
      );
      break;
    }
    case '/layout-ready':
      if (request.method === 'POST' && request.headers.origin === pageOrigin) layoutReady = true;
      response.writeHead(204).end();
      break;
    case '/plugin.css':
      response.writeHead(200, { 'content-type': 'text/css' }).end(css);
      break;
    case '/discovery.js':
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(discovery);
      break;
    case '/dados.json':
      response.writeHead(200, { 'content-type': 'application/json' })
        .end('{"cidade":"Recife","outra":"<b>Natal</b>"}');
      break;
    case '/controller.json':
      response.writeHead(200, { 'content-type': 'application/json' }).end('{"item":"<b>texto</b>"}');
      break;
    case '/samples.json':
      response.writeHead(200, { 'content-type': 'application/json' }).end(samplePayload);
      break;
    case '/catalog.xml': {
      const post = request.method === 'POST';
      xmlCalls.push([request.method, await readBody(request), request.headers['content-type'] ?? null]);
      response.writeHead(200, { 'content-type': post ? 'TeXt/XmL; charset=UTF-8' : 'application/xml' })
        .end('<catalog xmlns:n="urn:catalog"><book n:id="b1"><title>Luz &amp; <![CDATA[<b>cor</b>]]></title></book></catalog>');
      break;
    }
    case '/xml.json':
      response.writeHead(200, { 'content-type': 'application/json' }).end(xmlVectors);
      break;
    case '/browser.min.js':
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(minified);
      break;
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
        ')(' + JSON.stringify(api) + ',' + frameworks + ').catch(e=>[e.name,e.message]);await fetch("/report",{method:"POST",body:JSON.stringify(result)});</script>',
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
    '404', 'exposto', null, null, null, '204', 'a', 'luz', 'a', 'luz', [],
    { state: 'discovered-unvalidated', code: 'TRUST_ANCHOR_REQUIRED' },
    { state: 'unavailable', code: 'CANCELLED' },
    { state: 'unavailable', code: 'INVALID_DOCUMENT' },
    { state: 'unavailable', code: 'INVALID_CONFIGURATION' },
    [['https://example.invalid/history', 'omit', 'error', 'no-store']],
    'HOSTS_OK', 'RENDERING_OK', 'CONTROLLER_OK', 'LIFECYCLE_OK', 'ESM_OK', 'LAYOUT_OK', 'GLOBALS_OK',
    ...(frameworks ? ['react_OK', 'preact_OK', 'react-all_OK', 'preact-all_OK'] : []), 'campo', null, 0,
  ]);
  assert.deepEqual(observations.map(([method]) => method), ['HEAD', 'HEAD', 'HEAD', 'HEAD', 'HEAD', 'OPTIONS', 'POST']);
  assert.deepEqual(observations.at(-1), ['POST', '/data', 'fixture', '{"id":7}']);
  console.log('BROWSER_HEAD_CORS_OK');
  const getXml = ['GET', '', null];
  const postXml = ['POST', '{"id":1}', 'application/json'];
  assert.deepEqual(xmlCalls, [getXml, postXml, getXml, postXml, getXml]);
  console.log('BROWSER_XML_HTTP_PLUGIN_OK');
  console.log('BROWSER_XML_DOM_OK');
  console.log('BROWSER_DISCOVERY_OK');
  console.log('BROWSER_PLUGIN_HOST_OK');
  console.log('BROWSER_PLUGIN_RENDERING_OK');
  console.log('BROWSER_PLUGIN_CONTROLLER_OK');
  console.log('BROWSER_PLUGIN_LIFECYCLE_OK');
  console.log('BROWSER_PLUGIN_ESM_OK');
  console.log('BROWSER_PLUGIN_LAYOUT_OK');
  console.log('BROWSER_PLUGIN_GLOBALS_OK');
  if (frameworks) console.log('BROWSER_PLUGIN_REACT_PREACT_SEPARATE_AND_COMBINED_OK');
  const captures = [];
  for (const state of ['before', 'after']) {
    const png = join(profile, state + '.png');
    await promisify(execFile)(browser, [
      '--headless', '--disable-extensions', '--disable-background-networking', '--no-first-run',
      '--disable-sync', '--no-proxy-server', '--user-data-dir=' + profile,
      '--window-size=740,520', '--force-device-scale-factor=1', '--virtual-time-budget=3000',
      '--screenshot=' + png, pageOrigin + '/layout-' + state,
    ], { timeout: 25000, windowsHide: true });
    const data = await readFile(png);
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16), 740);
    assert.equal(data.readUInt32BE(20), 520);
    captures.push(data);
  }
  assert.ok(layoutReady, 'o plugin deve resolver os quatro resultados antes da captura');
  assert.ok(captures[0].equals(captures[1]), 'a renderização alterou os pixels para texto idêntico');
  console.log('BROWSER_PLUGIN_SCREENSHOTS_OK');
} finally {
  for (const server of [site, endpoint]) {
    server.closeAllConnections();
    await new Promise(accept => server.close(accept));
  }
  if (profile && dirname(resolve(profile)) === runtime)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
