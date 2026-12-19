/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF: docs/rcf/head.md */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const origin = 'https://example.invalid/items';

/** Injeta um transporte sem rede e observa separadamente chamada, leitura e cancelamento. */
function metadataTransport(status, headers = {}) {
  const calls = [];
  const events = { reads: 0, cancellations: 0 };
  const fetcher = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return {
      status,
      ok: status >= 200 && status < 300,
      statusText: 'fixture',
      redirected: false,
      url: String(url),
      headers: new Headers(headers),
      body: status === 204 ? null : {
        async cancel() { events.cancellations += 1; },
      },
      async json() { events.reads += 1; return { result: 'legacy' }; },
    };
  };
  return { calls, events, fetcher };
}

/** Compara a API distribuída com o contrato de metadados e os controles legados. */
export async function verifyHead(resolve) {
  const run = (request, path, options, callback) =>
    resolve('${"' + origin + '";' + JSON.stringify(request) + '}' + path, options, callback);
  // Um seletor inválido não pode iniciar pedidos nem ler valores de ambiente.
  const invalid = [
    ['all(.items[?(@.id)]->bogus)', 'INVALID_PATH select 21'],
    ['count(.items[?(' + ' '.repeat(2030) + '@.id)])', 'INVALID_PATH select 0'],
    ['.a'.repeat(65), 'INVALID_PATH select 128'],
    ['count(.x[?(regex(@,"segredo[","i"))])', 'INVALID_PATH regex 11'],
  ];
  for (const method of ['GET', 'HEAD', 'POST']) {
    for (const [path, expected] of invalid) {
      const transport = metadataTransport(200);
      const messages = [];
      let reads = 0;
      const env = { get KEY() { reads++; return 'nao-ler'; } };
      const request = { method, headers: { 'X-Key': { env: 'KEY' } } };
      const result = await run(request, path, { ...transport, env }, (message, level) => {
        messages.push([message, level]);
        throw new Error('observador');
      });
      assert.equal(result, null);
      assert.deepEqual(messages, [[expected, 'error']]);
      assert.equal(reads, 0);
      assert.equal(transport.calls.length, 0);
    }
  }
  const head = { method: 'HEAD' };
  const missing = metadataTransport(404);
  assert.equal(await run({ ...head, query: { page: 2 } }, '.status', missing), '404');
  assert.equal(missing.calls.length, 1);
  assert.equal(missing.calls[0].init.method, 'HEAD');
  assert.equal(missing.calls[0].url.searchParams.get('page'), '2');
  assert.deepEqual(missing.events, { reads: 0, cancellations: 1 });

  const withHeaders = metadataTransport(200, { 'Content-Type': 'text/xml' });
  assert.equal(await run(head, '.headers.["content-type"]', withHeaders), 'text/xml');
  assert.equal(await run(head, '.headers.["x-unexposed"]', withHeaders), null);
  assert.equal(await run(head, '.body', withHeaders), null);
  assert.equal(withHeaders.events.reads, 0);

  const privatePost = metadataTransport(204);
  assert.equal(await run({
    ...head,
    body: { encoding: 'json', value: { id: 7 } },
    headers: { 'X-Key': { env: 'TEST_KEY' } },
  }, '.status', { ...privatePost, env: { TEST_KEY: 'fixture-value' } }), '204');
  const [{ url, init }] = privatePost.calls;
  assert.equal(init.method, 'POST');
  assert.equal(init.body, '{"id":7}');
  assert.equal(new Headers(init.headers).get('content-type'), 'application/json');
  assert.equal(new Headers(init.headers).get('x-key'), 'fixture-value');
  assert.equal(init.redirect, 'error');
  assert.equal(url.href, origin);
  assert.deepEqual(privatePost.events, { reads: 0, cancellations: 0 });

  for (const headers of [{ Authorization: 'test-only' }, { 'X-Key': { env: 'KEY' } }]) {
    const secured = metadataTransport(200);
    assert.equal(await run({ ...head, headers }, '.status', { ...secured, env: { KEY: 'value' } }), '200');
    assert.equal(secured.calls[0].init.method, 'POST');
    assert.equal(secured.calls[0].init.redirect, 'error');
  }

  for (const status of [405, 501]) {
    const unavailable = metadataTransport(status);
    const warnings = [];
    assert.equal(await run(head, '.status', unavailable, (message, level) => {
      if (level === 'warning') warnings.push(message);
    }), String(status));
    assert.equal(unavailable.calls.length, 1);
    assert.equal(warnings.length, 1);
  }

  const filtered = {
    fetcher: async () => ({
      status: 200,
      url: 'https://user:fixture@example.invalid/items?token=fixture#fragment',
      headers: new Headers({ authorization: 'fixture', 'set-cookie': 'private=fixture', 'x-key': 'fixture' }),
      body: null,
    }),
    env: { KEY: 'fixture' },
  };
  assert.equal(await run(head, '.url', filtered), origin);
  for (const key of ['authorization', 'set-cookie', 'x-key']) {
    assert.equal(await run({ ...head, headers: { 'X-Key': { env: 'KEY' } } },
      '.headers.["' + key + '"]', filtered), null);
  }

  const external = new AbortController();
  let deadline;
  try {
    const waiting = (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('fixture')), { once: true });
    });
    deadline = setTimeout(() => external.abort(), 1000);
    assert.equal(await run(head, '.status', { timeoutMs: 10, signal: external.signal, fetcher: waiting }), null);
    assert.equal(external.signal.aborted, false, 'timeout deve funcionar com sinal externo');
  } finally {
    clearTimeout(deadline);
  }

  const aborted = new AbortController();
  aborted.abort();
  const neverOpened = metadataTransport(200);
  assert.equal(await run(head, '.status', { ...neverOpened, signal: aborted.signal }), null);
  assert.equal(neverOpened.calls.length, 0);

  const inFlight = new AbortController();
  let aborts = 0;
  const beforeHeaders = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => { aborts += 1; reject(new Error('fixture')); }, { once: true });
    inFlight.abort();
  });
  assert.equal(await run(head, '.status', { fetcher: beforeHeaders, signal: inFlight.signal }), null);
  assert.equal(aborts, 1);

  let finishCancel;
  let release;
  let cancellations = 0;
  const pending = new Promise(resolveCancel => { finishCancel = resolveCancel; });
  const delayed = {
    fetcher: async () => ({
      status: 404, url: origin, headers: new Headers(),
      body: { cancel() { cancellations += 1; return pending; } },
    }),
  };
  try {
    const expired = new Promise(resolveWait => { release = setTimeout(() => resolveWait('expired'), 1000); });
    assert.equal(await Promise.race([run(head, '.status', delayed), expired]), '404');
    assert.equal(cancellations, 1);
  } finally {
    clearTimeout(release);
    finishCancel();
  }

  for (const method of ['GET', 'POST']) {
    const legacy = metadataTransport(200);
    assert.equal(await run({ method }, '.result', legacy), 'legacy');
    assert.equal(legacy.calls[0].init.method, method);
    assert.deepEqual(legacy.events, { reads: 1, cancellations: 0 });
  }
}

// Em execução isolada, testa a fonte atual sem substituir artefatos de distribuição.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { build } = await import('esbuild');
  const output = await build({
    entryPoints: ['src/ts/browser.ts'],
    platform: 'browser',
    format: 'esm',
    bundle: true,
    write: false,
  });
  const bytes = Buffer.from(output.outputFiles[0].contents);
  const api = await import('data:text/javascript;base64,' + bytes.toString('base64'));
  await verifyHead(api.resolveParserExpression);
  console.log('HEAD_TRANSPORT_OK');
}
