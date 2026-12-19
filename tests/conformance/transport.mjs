/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

const invalid = 'Source resolution failed';
const failure = 'Source request failed';
const cancelled = 'Source request aborted';
const timeout = 'Source request timed out';
const ok = '{"value":"ok"}';
const fixture = 'https://fixture.invalid/query';

/** Registra o diagnóstico antes de simular um observador que falha. */
async function check(resolve, url, method, options, expected, error, path = '.value') {
  const messages = [];
  const source = '${"' + url + '";' + JSON.stringify({ method }) + '}' + path;
  const actual = await resolve(source, options, (message, severity) => {
    messages.push([message, severity]);
    throw Error('observador');
  });
  assert.equal(actual, expected);
  if (method === 'HEAD') {
    assert.equal(messages.length, 2);
    assert.match(messages[0][0], /^Metadata received in \d+ ms$/u);
    assert.equal(messages[0][1], 'info');
    assert.deepEqual(messages[1], ['Response body absent', 'info']);
  } else {
    assert.deepEqual(messages, error ? [[error, 'error']] : []);
  }
}

/** Simula a API no loopback com porta efêmera. Não reutiliza as amostras públicas. */
export async function verifyLoopback(resolve, stage) {
  const calls = [];
  const server = createServer((request, response) => {
    const { method, url } = request;
    calls.push([method, url]);
    request.resume();
    const reply = (status, value, extra = {}) => {
      response.writeHead(status, { 'content-type': 'application/json', ...extra });
      response.end(value);
    };
    switch (url) {
      case '/ok': return reply(200, ok);
      case '/empty': return reply(204);
      case '/missing': return reply(200, '{"other":true}');
      case '/inconsistent': return reply(200, '{"value":{"name":false}}');
      case '/mixed': return reply(200, '{"rows":[{"id":3},null,{},{"id":1},{"id":3}]}');
      // JSON válido em um corpo HTTP incompleto não deve ser aceito por engano.
      case '/partial': return reply(200, ok, { 'content-length': String(ok.length + 8), connection: 'close' });
      case '/broken': return reply(200, '{"value":"privado"');
      case '/xml': return reply(200, '<value>privado</value>', { 'content-type': 'application/xml' });
      case '/denied': return reply(403, '{"value":"privado"}');
      case '/unavailable': return reply(503, ok);
      case '/limit':
        if (method === 'GET' && calls.filter(([m, u]) => m === 'GET' && u === url).length === 2)
          return reply(200, ok);
        return reply(429, ok, { 'retry-after': '60' });
      default: return reply(404, '{}');
    }
  });
  await stage('transport:loopback', async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  });
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const cases = [
      ['get', 'GET', '/ok', 'ok'],
      ['post', 'POST', '/ok', 'ok'],
      ['no-body', 'GET', '/empty', null, invalid],
      ['missing', 'GET', '/missing', null],
      ['wrong-shape', 'GET', '/inconsistent', null, undefined, '.value[0]'],
      // O caminho estrutural deduplica. A projeção explícita conserva cada ocorrência.
      ['order-distinct', 'GET', '/mixed', '[3,1]', undefined, 'all(.rows[*].id)'],
      ['order-duplicates', 'GET', '/mixed', '[3,1,3]', undefined, 'all(.rows[?(@.id)]->value)'],
      ['partial-transfer', 'GET', '/partial', null, invalid],
      ['truncated', 'GET', '/broken', null, invalid],
      ['non-json', 'GET', '/xml', null, invalid],
      ['forbidden', 'GET', '/denied', null, failure],
      ['unavailable', 'POST', '/unavailable', null, failure],
      ['head-limit', 'HEAD', '/limit', '60', undefined, '.headers.["retry-after"]'],
      ['rate-limit', 'GET', '/limit', null, failure],
      // A recuperação exige nova consulta explícita, sem repetição automática.
      ['next-query', 'GET', '/limit', 'ok'],
    ];
    for (const [id, method, path, expected, error, selector] of cases) {
      await stage('transport:' + id, async () => {
        const start = calls.length;
        await check(resolve, origin + path, method, { timeoutMs: 5000 }, expected, error, selector);
        assert.deepEqual(calls.slice(start), [[method, path]]);
      });
    }
  } finally {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

/** Coordena o instante da falha pelo sinal recebido. Nenhum caso depende de latência de rede. */
export async function verifySignals(resolve, stage) {
  await stage('transport:offline', async () => {
    let attempts = 0;
    const fetcher = async () => { attempts++; throw Error('privado'); };
    await check(resolve, fixture, 'POST', { fetcher }, null, invalid);
    assert.equal(attempts, 1);
  });
  await stage('transport:pre-abort', async () => {
    let attempts = 0;
    const external = new AbortController();
    external.abort();
    const fetcher = async () => { attempts++; return new Response(ok); };
    await check(resolve, fixture, 'GET', { fetcher, signal: external.signal }, null, cancelled);
    assert.equal(attempts, 0);
  });
  for (const phase of ['headers', 'body']) {
    for (const reason of ['abort', 'deadline']) {
      await stage('transport:' + phase + '-' + reason, async () => {
        const external = new AbortController();
        const events = [];
        const abort = reason === 'abort';
        let watchdog;
        const fetcher = async (_url, { signal }) => {
          events.push('request');
          const wait = () => new Promise((_resolve, reject) => {
            events.push(phase);
            signal.addEventListener('abort', () => {
              events.push('cancel');
              reject(Error('privado'));
            }, { once: true });
            if (abort) external.abort();
          });
          return phase === 'headers' ? wait() : { ok: true, json: wait };
        };
        try {
          const guard = new Promise((_resolve, reject) => {
            watchdog = setTimeout(() => reject(Error('signal missing')), 5000);
          });
          const options = { fetcher, signal: external.signal, timeoutMs: abort ? 2000 : 10 };
          await Promise.race([check(resolve, fixture, 'GET', options, null, abort ? cancelled : timeout), guard]);
          assert.equal(external.signal.aborted, abort);
          assert.deepEqual(events, ['request', phase, 'cancel']);
        } finally {
          clearTimeout(watchdog);
          external.abort();
        }
      });
    }
  }
  await stage('transport:out-of-order', async () => {
    const pending = [];
    const fetcher = () => new Promise(done => pending.push(done));
    const first = check(resolve, fixture, 'GET', { fetcher }, 'first');
    const second = check(resolve, fixture, 'GET', { fetcher }, 'second');
    assert.equal(pending.length, 2);
    pending[1](new Response('{"value":"second"}'));
    await second;
    pending[0](new Response('{"value":"first"}'));
    await first;
  });
}
