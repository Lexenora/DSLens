/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve, sep } from 'node:path';
import { Worker, parentPort, isMainThread } from 'node:worker_threads';
import { DSLens } from '../../src/rust/bindings/node/index.mjs';
import { decode, version } from '../../src/rust/bindings/node/protocol.mjs';

/** Inicia o receptor fora da thread bloqueada pela chamada síncrona. */
function serve() {
  const seen = [];
  const server = createServer((req, res) => {
    req.resume();
    seen.push(req.method + ' ' + req.url);
    if (req.url === '/drop') return req.socket.destroy();
    if (req.url === '/slow') return;
    res.writeHead(200, { 'content-type': 'application/json', connection: 'close' });
    res.end('{"key":"ok"}');
  });
  server.listen(0, '127.0.0.1', () => {
    parentPort.postMessage('http://127.0.0.1:' + server.address().port);
  });
  parentPort.once('message', () => {
    server.closeAllConnections();
    server.close(() => parentPort.postMessage(seen));
  });
}

/** Calcula o digest apenas para saídas recém-compiladas do próprio teste. */
function artifact(name) {
  const target = realpathSync.native(process.env.CARGO_TARGET_DIR);
  assert(target.startsWith(realpathSync.native(resolve('.runtime')) + sep));
  const path = realpathSync.native(join(target, process.argv[2] === '--release' ? 'release' : 'debug', name));
  return { path, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
}

/** Exercita entradas e saídas compartilhadas com os outros runtimes. */
function vectors(config) {
  const lens = new DSLens(config);
  const cases = JSON.parse(readFileSync('tests/conformance/v1.json'));
  for (const { input, expected } of cases.detection) {
    assert.equal(lens.hasParserExpression(input), expected);
  }
  for (const { path, expected } of cases.cases) {
    assert.equal(lens.resolveDslData(cases.data, path), expected, path);
  }
  const { xml, cases: [first] } = JSON.parse(readFileSync('tests/conformance/selectors-v4-xml.json'));
  assert.equal(lens.resolveDslData(xml, first.path, null, 'xml'), first.expected);
  assert.equal(lens.resolveParserExpression('ação \u{1F30D}'), 'ação \u{1F30D}');
  for (const payload of ['\0' + 'a'.repeat(80000), 'a🌍'.repeat(52429)]) {
    const codes = [];
    const value = lens.resolveDslData({ a: payload }, '.a', code => codes.push(code));
    const mode = config.cli ? 'cli' : 'library';
    assert.ok(value === payload,
      `Large response mode=${mode} bytes=${Buffer.byteLength(payload)} received=${value?.length ?? 'null'} code=${codes[0] ?? 'none'}`);
  }
  const events = [];
  assert.equal(lens.resolveDslData({}, '[x]', (...args) => {
    events.push(args);
    throw Error('private');
  }), null);
  assert.deepEqual(events, [['INVALID_PATH', 'error']]);
  assert.equal(lens.resolveDslData({}, '[x]', async () => { throw Error('private'); }), null);
  assert.equal(lens.resolveDslData({ name: 'DSLens' }, '.name'), 'DSLens');
  assert.equal(lens.execute('resolveDslData', [{}, '[x]']).error.code, 'INVALID_PATH');
  assert.equal(lens.resolveParserExpression('texto', []), null);
  const cycle = {};
  cycle.a = cycle;
  for (const item of [cycle, 1n, Infinity, NaN, undefined, 'x'.repeat(1 << 20)]) {
    const reply = lens.execute('resolveDslData', [item, '.a']);
    assert.equal(reply.error.code, 'INVALID_EXPRESSION');
    assert.deepEqual(reply.metadata.attempts, []);
  }
}

/** Rejeita binários incompatíveis, envelopes inválidos e tentativas fora do prazo. */
function failures(library, cli) {
  const request = ['resolveDslData', [{ a: 'private' }, '.a']];
  const corrupt = { ...library, sha256: '0'.repeat(64) };
  for (const bad of [corrupt, cli, { ...library, path: 'relative' }]) {
    const result = new DSLens({ library: bad, cli }).execute(...request);
    assert.equal(result.value, 'private');
    assert.deepEqual(result.metadata.attempts,
      [{ mode: 'library', stage: 'artifact' }, { mode: 'cli', stage: 'execute' }]);
  }
  const exhausted = new DSLens({ library: corrupt, cli: library }).execute(...request);
  assert.equal(exhausted.error.code, 'UNSUPPORTED_CAPABILITY');
  assert.equal(exhausted.metadata.attempts.length, 2);
  assert(!JSON.stringify(exhausted).includes('private'));
  assert.equal(new DSLens({ library, cli, timeoutMs: 0 }).execute(...request).error.code,
    'INVALID_EXPRESSION');
  for (const text of ['{}', 'null', '{}{}', '[]', 'private']) {
    assert.throws(() => decode({ status: 0, stdout: Buffer.from(text) }));
  }
}

/** Confirma uma única tentativa após iniciar cada POST, inclusive se o servidor cair. */
async function loopback(config) {
  const worker = new Worker(new URL(import.meta.url));
  try {
    const [origin] = await once(worker, 'message');
    const options = { allowedOrigin: origin, allowPost: true, timeoutMs: 10000 };
    for (const path of ['/ok', '/drop', '/slow']) {
      const source = '$' + '{"' + origin + path + '";request={"method":"POST"}}.key';
      const lens = new DSLens({ ...config, timeoutMs: path === '/slow' ? 2000 : 15000 });
      const result = lens.execute('resolveParserExpression', [source, options]);
      if (path === '/ok') assert.equal(result.value, 'ok');
      else if (path === '/drop') assert.equal(result.error.code, 'FETCH_FAILED');
      else {
        assert.equal(result.error.code, 'TIMEOUT');
        assert.equal(result.error.stage, 'binding');
      }
      assert.deepEqual(result.metadata.attempts,
        [{ mode: config.library ? 'library' : 'cli', stage: 'execute' }]);
    }
    worker.postMessage('finish');
    const [seen] = await once(worker, 'message');
    assert.deepEqual(seen, ['POST /ok', 'POST /drop', 'POST /slow']);
  } finally {
    await worker.terminate();
  }
}

/** Executa os consumidores independentes nos binários do mesmo build. */
async function main() {
  const library = artifact({ win32: 'dslens.dll', linux: 'libdslens.so',
    darwin: 'libdslens.dylib' }[process.platform]);
  const cli = artifact(process.platform === 'win32' ? 'dslens-cli.exe' : 'dslens-cli');
  const pkg = JSON.parse(readFileSync(new URL('../../src/rust/bindings/node/package.json', import.meta.url)));
  assert.equal(pkg.version, version);
  vectors({ library });
  vectors({ cli });
  failures(library, cli);
  await loopback({ library, cli });
  await loopback({ cli });
  console.log(JSON.stringify({ stage: 'rust-node', version, abi: 1, node: process.version,
    modes: ['library', 'cli'], posts: 6, timeouts: 2 }));
}

if (isMainThread) await main();
else serve();
