/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { readAsset, siteTarget } from '../../scripts/site/asset-file.mjs';
import { sourceBytes } from '../../scripts/site/home-assets.mjs';
import { measureQueries } from './home-assets.mjs';

const executable = process.env.DSLENS_BROWSER_EXECUTABLE;
if (!executable || process.argv.length !== 2) throw Error('DSLENS_BROWSER_EXECUTABLE');
const root = siteTarget('.runtime');
const site = 'site/dist/';
const cases = {
  json: { file: 'users.json', method: 'GET', value: 'Ana' },
  xml: { file: 'catalog.xml', method: 'GET', value: 'Ana' },
  head: { file: 'users.json', method: 'HEAD', value: '200' },
  pipeline: { file: 'users.json', method: 'GET', value: 'Ana' },
};
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8',
  '.json': 'application/json', '.xml': 'application/xml' };
const prefix = '/DSLens/';
const assets = new Map();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const hashes = {};
const { artifacts } = JSON.parse(await readAsset('manifests/plugin.json'));
for (const name of [
  'assets/query.js', 'assets/query.css', 'assets/plugin/dslens.browser.min.js',
  'assets/plugin/dslens-plugin.browser.min.js', 'assets/plugin/dslens-plugin.css',
  'demos/json.html', 'demos/xml.html', 'demos/head.html', 'demos/pipeline.html', 'fixtures/users.json', 'fixtures/catalog.xml',
]) {
  const bytes = await readAsset(site + name);
  assets.set(prefix + name, bytes);
  hashes[name] = digest(bytes);
  if (name.startsWith('assets/plugin/')) {
    const format = name.endsWith('.css') ? 'css' : 'javascript';
    const path = 'package/dslens/dist/' + format + '/' + name.split('/').at(-1);
    assert.equal(hashes[name], artifacts.find(item => item.entryPoint === path)?.sha256, name);
    assert.deepEqual(bytes, await readAsset(path), name);
  } else {
    const path = name.startsWith('fixtures/') ? 'demo/offline/' + name
      : 'site/src/' + name.replace(/\.js$/u, '.ts').replace(/\.css$/u, '.scss');
    assert.deepEqual(bytes, await sourceBytes(path), name);
  }
}
const limits = await measureQueries(site);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
const revision = git('rev-parse', 'HEAD');
const dirty = Boolean(git('status', '--porcelain'));
// Só uma página por vez. Registrar o método recebido, inclusive na recuperação.
const fixtureRequests = [];
const server = createServer((req, res) => {
  const bytes = assets.get(req.url);
  const fixture = req.url.startsWith(prefix + 'fixtures/');
  if (!bytes || (req.method !== 'GET' && !(fixture && req.method === 'HEAD')))
    return res.writeHead(404).end();
  if (fixture) fixtureRequests.push([req.method, req.url]);
  res.writeHead(200, { 'content-type': mime[extname(req.url)], 'content-length': bytes.length,
    'cache-control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
});

// O protocolo via pipe não escuta em porta de depuração. Somente chamadas fixas deste teste.
function connect(child) {
  const requests = new Map();
  let sequence = 0;
  let buffer = '';
  let failure;
  function stop() {
    failure = Error('CDP_CLOSED');
    for (const { reject } of requests.values()) reject(failure);
    requests.clear();
  }
  child.once('error', stop);
  child.once('close', stop);
  child.stdio[3].on('error', stop);
  child.stdio[4].on('error', stop).setEncoding('utf8').on('data', chunk => {
    const frames = (buffer + chunk).split('\0');
    buffer = frames.pop();
    for (const frame of frames) {
      const { id, error, result } = JSON.parse(frame);
      const pending = requests.get(id);
      if (!pending) continue;
      requests.delete(id);
      if (error) pending.reject(Error('CDP_' + pending.method));
      else pending.resolve(result);
    }
  });
  return (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (failure) return reject(failure);
    const id = ++sequence;
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(Error('CDP_TIMEOUT ' + method));
    }, 15000);
    requests.set(id, { method, resolve: value => { clearTimeout(timer); resolve(value); },
      reject: error => { clearTimeout(timer); reject(error); } });
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}

async function sample(send, origin, route, width) {
  const slow = width < 1280;
  const cpuRate = slow ? 4 : 1;
  const latency = slow ? 800 : 0;
  const downloadThroughput = slow ? 18750 : -1;
  const uploadThroughput = slow ? 6250 : -1;
  const url = origin + prefix + 'demos/' + route + '.html';
  const { file, method, value } = cases[route];
  const path = prefix + 'fixtures/' + file;
  const source = origin + path;
  fixtureRequests.length = 0;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const inspect = async expression => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true });
    assert.ok(!exceptionDetails, route + ' DOM');
    return result.value;
  };
  async function until(expression, label) {
    for (let i = 0; i < 240; i++) {
      if (await inspect(expression)) return;
      await delay(60);
    }
    throw Error(route + ' ' + label);
  }
  const key = async (key, code) => {
    const event = { key, code: key, windowsVirtualKeyCode: code };
    await call('Input.dispatchKeyEvent', key === 'Enter'
      ? { ...event, type: 'keyDown', text: String.fromCharCode(13) }
      : { ...event, type: 'rawKeyDown' });
    await call('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  };
  const result = 'document.querySelector("#output").textContent';
  const success = result + ' === ' + JSON.stringify(value) + ' && document.querySelector("#output [data-dslens-state=resolved]") !== null';
  const pipeline = route === 'pipeline';
  const unavailable = result + ' === "Nome indisponível" && document.querySelector("#output [data-dslens-state=error]") !== null' +
    ' && document.querySelector("#trace").textContent === "DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE"';
  const bytes = () => inspect('performance.getEntriesByType("resource").concat(performance.getEntriesByType("navigation")).reduce((n,e)=>n+e.transferSize,0)');
  const focus = 'document.activeElement.id === "selector" && document.activeElement.matches(":focus-visible")';
  const layout = 'document.documentElement.scrollWidth === document.documentElement.clientWidth';
  await call('Network.enable');
  await call('Network.setCacheDisabled', { cacheDisabled: true });
  await call('Network.setBlockedURLs', { urls: ['https://*'] });
  await call('Emulation.setDeviceMetricsOverride', { width, height: 900, mobile: false, deviceScaleFactor: 1 });
  await call('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  await call('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput, uploadThroughput,
    connectionType: slow ? 'cellular2g' : 'wifi' });
  await call('Performance.enable');
  // Soma dos processos do Chrome ainda presentes na segunda amostra, em segundos de CPU.
  const snapshot = async () => (await send('SystemInfo.getProcessInfo')).processInfo;
  const baseline = new Map((await snapshot()).map(item => [item.id, item.cpuTime]));
  await call('Page.navigate', { url });
  await until('document.readyState === "complete" && document.querySelector("[type=submit]")?.disabled === false', 'entrada');
  const readyMs = Math.round(await inspect('performance.now()'));
  assert.equal(await inspect('document.querySelector("#source").href'), source);
  assert.equal(await inspect('performance.getEntriesByName(document.querySelector("#source").href).length'), 0);
  const cold = await bytes();
  for (let i = 0; i < 9 && !await inspect(focus); i++) await key('Tab', 9);
  assert.ok(await inspect(focus));
  const start = await inspect('performance.now()');
  await key('Enter', 13);
  await until(pipeline ? unavailable : success, 'consulta');
  const end = await inspect('performance.now()');
  const cpuMs = Math.round(1000 * (await snapshot()).reduce((sum, item) =>
    sum + Math.max(0, item.cpuTime - (baseline.get(item.id) ?? 0)), 0));
  assert.ok(Number.isFinite(cpuMs) && cpuMs >= 0);
  const total = await bytes();
  const metric = Object.fromEntries((await call('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  assert.ok(await inspect(focus + ' && ' + layout));
  assert.equal(await inspect('performance.getEntriesByName(document.querySelector("#source").href).length'), 1);
  assert.deepEqual(fixtureRequests, [[method, path]]);
  if (method === 'HEAD') {
    const size = await inspect('performance.getEntriesByName(document.querySelector("#source").href)[0].encodedBodySize');
    assert.equal(size, 0);
  }
  assert.deepEqual({ cold, total }, limits[route], route + ' transferência');
  await until('performance.getEntriesByName("first-contentful-paint").length > 0', 'pintura');
  const paintMs = await inspect('performance.getEntriesByName("first-contentful-paint")[0]?.startTime');
  assert.ok(paintMs > 0 && metric.JSHeapUsedSize > 0 && metric.TaskDuration > 0);
  // Falhar e recuperar com os mesmos controles, sem trocar a fixture nem os limites.
  await call('Network.setBlockedURLs', { urls: ['https://*', source] });
  await key('Enter', 13);
  await until(result + '.startsWith("DSLENS_PLUGIN_RESOLVE_")', 'falha');
  assert.ok(await inspect(focus + ' && ' + layout));
  await call('Network.setBlockedURLs', { urls: ['https://*'] });
  // Sem FormulaKit, voltar à consulta direta só pelo teclado, depois da falha de rede.
  let directMs;
  if (pipeline) {
    await key('Tab', 9);
    assert.ok(await inspect('document.activeElement.matches("#pipeline:focus-visible")'));
    await key('End', 35);
    assert.equal(await inspect('document.activeElement.value'), '');
    await key('Tab', 9);
    assert.ok(await inspect('document.activeElement.matches("button[type=submit]:focus-visible")'));
  }
  const retry = await inspect('performance.now()');
  await key('Enter', 13);
  await until(success, 'recuperação');
  if (pipeline) {
    directMs = Math.round(await inspect('performance.now()') - retry);
    assert.ok(await inspect('!document.querySelector("#output [data-dslens-options], #output [data-dslens-loader], #output[aria-busy]")'));
  }
  assert.deepEqual(fixtureRequests, [[method, path], [method, path]]);
  const recoveredFocus = pipeline ? 'document.activeElement.matches("button[type=submit]:focus-visible")' : focus;
  assert.ok(await inspect(recoveredFocus + ' && ' + layout));
  const summary = 'document.activeElement.matches("summary:focus-visible")';
  for (let i = 0; i < 4 && !await inspect(summary); i++) await key('Tab', 9);
  assert.ok(await inspect(summary));
  const open = 'document.querySelector("details").open';
  assert.equal(await inspect(open), false);
  await key('Enter', 13);
  await until(open, 'diagnóstico');
  assert.ok(await inspect(layout + ' && document.querySelector("#trace").textContent === "resolved"'));
  await key('Enter', 13);
  await until('!' + open, 'resultado');
  assert.ok(await inspect(summary + ' && ' + success));
  await send('Target.closeTarget', { targetId });
  console.log(JSON.stringify({ route, method, width, cpuRate, latency, downloadThroughput, uploadThroughput,
    firstState: pipeline ? 'formulakit-unavailable' : 'resolved', directMs,
    cold, total, readyMs, paintMs, queryMs: Math.round(end - start), firstMs: Math.round(end),
    cpuMs, heapBytes: metric.JSHeapUsedSize, taskMs: Math.round(metric.TaskDuration * 1000), recovery: true }));
}

const profile = await mkdtemp(join(root, 'query-profile-'));
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = spawn(executable, [
    '--headless', '--no-first-run', '--disable-extensions', '--disable-sync', '--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--no-proxy-server',
    '--user-data-dir=' + profile, '--remote-debugging-pipe', 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(done => browser.once('close', done));
  const send = connect(browser);
  const deadline = setTimeout(() => browser.kill(), 120000);
  try {
    const { product } = await send('Browser.getVersion');
    console.log(JSON.stringify({ revision, dirty, product, platform: platform(), release: release(), arch: arch(),
      cpu: cpus()[0].model, processors: cpus().length, memory: totalmem(), hashes }));
    for (const route of Object.keys(cases))
      for (const width of [320, 390, 1280]) await sample(send, origin, route, width);
  } finally {
    clearTimeout(deadline);
    const timeout = setTimeout(() => browser.kill(), 3000);
    await send('Browser.close').catch(() => {});
    await closed;
    clearTimeout(timeout);
  }
} finally {
  server.close();
  server.closeAllConnections();
  if (dirname(resolve(profile)) === root && await realpath(profile) === profile)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
}
