/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { discoverHistory } from '../../package/dslens/dist/typescript/provenance/discovery.js';

const source = 'https://one.invalid/history';
const mirror = 'https://two.invalid/history';
const config = Object.freeze({
  sources: Object.freeze([source]),
  timeoutMs: 3000,
  maxBytes: 128,
});
const both = { sources: [source, mirror] };
let checks = 0;
async function verify(code, options, transport) {
  const result = await discoverHistory(
    { ...config, ...options },
    transport,
  );
  const state =
    code === 'TRUST_ANCHOR_REQUIRED' ?
      'discovered-unvalidated'
    : 'unavailable';
  assert.deepEqual(result, { state, code });
  checks++;
}

let attempts = 0;
const forbidden = () => {
  attempts++;
  throw new Error('unexpected request');
};
for (const sources of [
  null,
  [],
  source,
  [null],
  [''],
  ['https://'],
  ['https:///one.invalid'],
  ['http://one.invalid'],
  ['//one.invalid'],
  ['file:///history'],
  ['https://a@one.invalid'],
  ['https://one.invalid/?'],
  [source + '#'],
  [source + '\\path'],
  [source + '\n'],
  [source + ' '],
  [source + 'a'.repeat(4100)],
  [source, 'data:,{}'],
  [source, 'https://ONE.invalid:443/history'],
  Array.from({ length: 9 }, (_, i) => source + i),
])
  await verify('INVALID_CONFIGURATION', { sources }, forbidden);
for (const key of ['maxBytes', 'timeoutMs']) {
  for (const n of [
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    '1',
    null,
    key === 'maxBytes' ? 1048577 : 60001,
  ]) {
    await verify('INVALID_CONFIGURATION', { [key]: n }, forbidden);
  }
}
await verify('INVALID_CONFIGURATION', { signal: {} }, forbidden);
await verify('CANCELLED', { signal: AbortSignal.abort() }, forbidden);
let reads = 0;
// O próprio contêiner também deve ser lido sem efeitos e sem herança.
for (const key of ['sources', 'timeoutMs', 'maxBytes', 'signal']) {
  const value =
    key === 'signal' ? new AbortController().signal : config[key];
  const getter = Object.defineProperty({ ...config }, key, {
    get() {
      reads++;
      return value;
    },
  });
  const inherited = Object.assign(
    Object.create({ [key]: value }),
    config,
  );
  delete inherited[key];
  for (const invalid of [getter, inherited]) {
    assert.deepEqual(await discoverHistory(invalid, forbidden), {
      state: 'unavailable',
      code: 'INVALID_CONFIGURATION',
    });
    checks++;
  }
}
const accessor = Object.defineProperty([], 0, {
  get() {
    reads++;
    return source;
  },
});
const sparse = Array(1);
Object.setPrototypeOf(sparse, [source]);
for (const sources of [accessor, sparse, Array(1)]) {
  await verify('INVALID_CONFIGURATION', { sources }, forbidden);
}
assert.equal(reads, 0);
assert.equal(attempts, 0);

// Apenas os índices configurados determinam as consultas.
for (const n of [0, 9]) {
  const sources = [source];
  sources[Symbol.iterator] = function* () {
    reads++;
    for (let i = 0; i < n; i++) yield mirror + i;
  };
  const requested = [];
  await verify('TRUST_ANCHOR_REQUIRED', { sources }, async (url) => {
    requested.push(url);
    return new Response('{}');
  });
  assert.deepEqual(requested, [source]);
  assert.equal(reads, 0);
}
for (const size of [1048576, 1048577]) {
  const body = '{"t":"' + 'a'.repeat(size - 8) + '"}';
  assert.equal(body.length, size);
  await verify(
    size === 1048576 ? 'TRUST_ANCHOR_REQUIRED' : 'SIZE_LIMIT',
    { maxBytes: 1048576 },
    async () => new Response(body),
  );
}
let concurrent = 0;
const eight = Array.from({ length: 8 }, (_, i) => source + i);
await Promise.all(
  Array.from({ length: 16 }, () =>
    verify('TRUST_ANCHOR_REQUIRED', { sources: eight }, async () => {
      concurrent++;
      return new Response('{}');
    }),
  ),
);
assert.equal(concurrent, 128);

// Os objetos de teste não simulam um schema de chaves.
const calls = [];
const transport = async (url, init) => {
  const { signal, ...options } = init;
  calls.push([url, options, signal.aborted]);
  return new Response('{}');
};
for (let i = 0; i < 2; i++) {
  await verify(
    'TRUST_ANCHOR_REQUIRED',
    { ...both, maxBytes: 2 },
    transport,
  );
}
assert.deepEqual(
  calls,
  [source, mirror, source, mirror].map((url) => [
    url,
    {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    },
    false,
  ]),
);
// A configuração é capturada inteira antes do primeiro acesso.
const mutable = [source, mirror];
const urls = [];
await verify(
  'TRUST_ANCHOR_REQUIRED',
  { sources: mutable },
  async (url) => {
    urls.push(url);
    mutable[1] = 'http://changed.invalid';
    return new Response('{"text":"á"}', {
      headers: { 'content-type': 'text/plain' },
    });
  },
);
assert.deepEqual(urls, [source, mirror]);
for (const sources of [
  [source, mirror],
  [mirror, source],
]) {
  for (const body of ['{ }', '{"a":1}']) {
    await verify(
      'DIVERGENT_SOURCES',
      { sources },
      async (url) => new Response(url === source ? '{"a":2}' : body),
    );
  }
  await verify(
    'SOURCE_UNAVAILABLE',
    { sources },
    async (url) =>
      new Response('{}', { status: url === source ? 200 : 404 }),
  );
}
for (const body of [
  '',
  'null',
  '[]',
  '1',
  '"text"',
  '{',
  '<html>',
  '{"x":1,"x":2}',
  '{"items":[{"x":1,"\\u0078":2}]}',
  '{"x":1e999}',
  '{"\\ud800":0}',
  '{"items":["\\udfff"]}',
  new Uint8Array([123, 34, 255, 34, 58, 49, 125]),
]) {
  await verify(
    'INVALID_DOCUMENT',
    {},
    async () => new Response(body),
  );
}
await verify(
  'TRUST_ANCHOR_REQUIRED',
  both,
  async () =>
    new Response(
      JSON.stringify({
        'a:b': [{ x: '":' }, { x: '\\":' }],
        '': '🧪',
      }),
    ),
);
for (const status of [206, 301, 401, 429, 500]) {
  await verify(
    'SOURCE_UNAVAILABLE',
    {},
    async () => new Response('{}', { status }),
  );
}
for (const fields of [{ redirected: true }, { url: mirror }]) {
  const response = new Response('{}');
  for (const [name, value] of Object.entries(fields))
    Object.defineProperty(response, name, { value });
  await verify('SOURCE_UNAVAILABLE', {}, async () => response);
}
await verify(
  'SOURCE_UNAVAILABLE',
  {},
  async () => new Response(null),
);
await verify('SOURCE_UNAVAILABLE', {}, async () => {
  throw new Error(source);
});
await verify(
  'SOURCE_UNAVAILABLE',
  {},
  async () =>
    new Response(
      new ReadableStream({
        pull(controller) {
          controller.error(new Error(mirror));
        },
      }),
    ),
);
for (const [length, code] of [
  ['129', 'SIZE_LIMIT'],
  ['-1', 'INVALID_DOCUMENT'],
]) {
  await verify(
    code,
    {},
    async () =>
      new Response('{}', { headers: { 'content-length': length } }),
  );
}

// O limite também vale para os bytes recebidos quando o tamanho declarado é menor.
let cancelled = 0;
function streaming(chunks) {
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks)
          controller.enqueue(new TextEncoder().encode(chunk));
      },
      cancel() {
        cancelled++;
      },
    }),
    { headers: { 'content-length': '2' } },
  );
}
await verify('SIZE_LIMIT', { maxBytes: 8 }, async () =>
  streaming(['{"x":"', 'á"}']),
);
await verify('INVALID_DOCUMENT', {}, async () => streaming(['']));
assert.equal(cancelled, 2);

const inflight = new AbortController();
let transportSignal;
await verify(
  'CANCELLED',
  { signal: inflight.signal },
  (url, init) => {
    transportSignal = init.signal;
    inflight.abort();
    return new Promise(() => {});
  },
);
assert.equal(transportSignal.aborted, true);
assert.equal(getEventListeners(inflight.signal, 'abort').length, 0);

let pending;
let complete;
let requests = 0;
await verify(
  'TIMEOUT',
  { ...both, timeoutMs: 30 },
  (url, { signal }) => {
    requests++;
    pending = signal;
    return new Promise((resolve) => {
      complete = resolve;
    });
  },
);
assert.equal(pending.aborted, true);
complete(streaming(['{}']));
await new Promise((resolve) => setImmediate(resolve));
assert.equal(requests, 1);
assert.equal(cancelled, 3);
await verify('TIMEOUT', { timeoutMs: 30 }, async () =>
  streaming(['{']),
);
assert.equal(cancelled, 4);

const controller = new AbortController();
const { signal } = controller;
await verify(
  'TRUST_ANCHOR_REQUIRED',
  { signal },
  async () => new Response('{"trusted":true}'),
);
assert.equal(getEventListeners(signal, 'abort').length, 0);
await verify('CANCELLED', { signal }, async () => {
  setImmediate(() => controller.abort(new Error(mirror)));
  return streaming(['{']);
});
assert.equal(getEventListeners(signal, 'abort').length, 0);
assert.equal(cancelled, 5);
console.log(
  JSON.stringify({
    stage: 'provenance-discovery',
    checks,
    cancelled,
  }),
);
