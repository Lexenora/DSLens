/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
let reads = 0;
function trap() {
  reads++;
  throw new Error('unexpected access');
}
for (const name of [
  'window',
  'document',
  'MutationObserver',
  'FormulaKit',
  'fetch',
]) {
  Object.defineProperty(globalThis, name, {
    get: trap,
    configurable: true,
  });
}
const { defaults, resolveOptions, inspectHost } = await import(
  '../../package/dslens/dist/typescript/plugin/host.js'
);
const expected = {
  placeholder: true,
  loading: true,
  loadingPosition: 'after',
  loader: 'default',
  pipeline: null,
  timeoutMs: 30000,
  errorMode: 'preserve',
  observe: true,
  accessibility: false,
  formulaKitPolicy: 'ignore',
  formulaKitFallback: '[error]',
};
assert.deepEqual(defaults, expected);
assert.ok(Object.isFrozen(defaults));
assert.deepEqual(resolveOptions(null), {
  ok: true,
  options: expected,
  pipeline: null,
});
let accepted = 1;
let rejected = 0;
function refuse(args, code = 'INVALID_OPTIONS') {
  assert.deepEqual(resolveOptions(...args), { ok: false, code });
  rejected++;
}
for (const value of [
  '',
  '[]',
  'null',
  'false',
  '1',
  '"x"',
  '{',
  '{}[]',
  '{ "a": }',
  '{"loading":true,"loading":false}',
  '{"loading":true,"load\\u0069ng":false}',
  '{"__proto__":{}}',
  '{"constructor":1}',
  '{"prototype":1}',
  '{"timeoutMs":Infinity}',
  '{"pipeline":null,}',
  ' '.repeat(16383) + '{}',
]) {
  refuse([value]);
}
for (const [key, bad] of Object.entries({
  placeholder: 'true',
  loading: 0,
  loadingPosition: 'left',
  loader: '<b>',
  timeoutMs: 0,
  errorMode: 'fail',
  observe: null,
  accessibility: 'polite',
  formulaKitPolicy: 'allow',
  formulaKitFallback: 1,
  keyId: 'public',
  sources: [],
  anchor: {},
  trustAnchor: {},
  minima: {},
  force: true,
  nonce: 'x',
  unknown: null,
  constructor: 1,
  prototype: true,
})) {
  const options = { [key]: bad };
  refuse([JSON.stringify(options)]);
  refuse([null, options]);
  refuse([null, {}, options]);
}
for (const timeoutMs of [
  1.5,
  -1,
  60001,
  NaN,
  Infinity,
  '1',
  undefined,
])
  refuse([null, { timeoutMs }]);
for (const loader of [
  '',
  'constructor',
  'prototype',
  '__proto__',
  'a'.repeat(65),
  'a b',
])
  refuse([null, { loader }]);
for (const pipeline of ['', 'x', '$.x(@).y', 1, [], {}, false]) {
  refuse(
    [JSON.stringify({ pipeline }), {}, { pipeline: null }],
    'INVALID_PIPELINE',
  );
}
const revoked = Proxy.revocable({}, {});
revoked.revoke();
for (const obj of [
  null,
  [],
  1,
  'x',
  new Date(),
  Object.create({ loading: false }),
  revoked.proxy,
  {
    get loading() {
      return trap();
    },
  },
  Object.defineProperty({}, 'observe', { value: true }),
  { [Symbol()]: true },
]) {
  refuse([null, obj]);
}
refuse(['{"observe":1}', { observe: false }, { observe: true }]);
refuse([null, { formulaKitFallback: 'a'.repeat(4097) }]);
for (const placeholder of [false, true])
  for (const loading of [false, true]) {
    for (const loadingPosition of ['before', 'after'])
      for (const errorMode of ['preserve', 'empty', 'message']) {
        const global = Object.freeze({
          timeoutMs: 1,
          placeholder: !placeholder,
          pipeline: '$.first(@)',
          observe: false,
        });
        const host = {
          timeoutMs: 20,
          placeholder,
          loadingPosition,
          loading: !loading,
          pipeline: '$.second(@)',
        };
        const manual = Object.freeze({
          timeoutMs: 60000,
          loading,
          errorMode,
          loader: 'custom-a',
          formulaKitPolicy: 'fail',
          formulaKitFallback: '<b>',
          accessibility: true,
        });
        const result = resolveOptions(
          JSON.stringify(host),
          global,
          manual,
        );
        assert.ok(result.ok);
        assert.deepEqual(result.options, {
          ...expected,
          ...global,
          ...host,
          ...manual,
        });
        assert.ok(
          Object.isFrozen(result.options) && Object.isFrozen(result),
        );
        assert.equal(result.pipeline.name, 'second');
        assert.equal(
          resolveOptions(JSON.stringify(host), global, {
            pipeline: null,
          }).pipeline,
          null,
        );
        assert.equal(
          resolveOptions(JSON.stringify(host), global, {
            pipeline: '$.last(@)',
          }).pipeline.name,
          'last',
        );
        accepted++;
      }
  }
for (const value of [null, undefined, {}, 'span', 1])
  assert.deepEqual(inspectHost(value), {
    ok: false,
    code: 'INVALID_HOST',
  });
assert.equal(reads, 0);
console.log(
  JSON.stringify({ stage: 'plugin-host', accepted, rejected, reads }),
);
