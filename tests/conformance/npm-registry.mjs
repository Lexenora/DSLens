/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { candidate, npmEnvironment, publishFailure, publishOnce } from '../../scripts/release/npm-registry.mjs';

for (const [line, expected] of [
  ['npm verbose oidc Failed token exchange request with body message: privado', 'OIDC_TROCA_RECUSADA'],
  ['npm verbose oidc Successfully retrieved and set token', 'OIDC_AUTENTICADO'],
  ['npm verbose oidc Failed to fetch id_token from GitHub', 'OIDC_IDENTIDADE_INDISPONIVEL'],
  ['npm error privado', 'OIDC_NAO_CONFIRMADO'],
]) {
  const failure = publishFailure({ stderr: line + '\r\nnpm error code E403\r\nnpm error privado' });
  assert.ok(failure.message.includes('E403 ' + expected));
  assert.ok(!failure.message.includes('privado'));
}
assert.match(publishFailure({ stderr: 'npm error code E401privado' }).message, /INDETERMINADO/u);
assert.match(publishFailure({ error: { code: 'ETIMEDOUT' } }).message, /ETIMEDOUT/u);

const oidc = { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example.invalid/', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test' };
const job = Object.freeze({ ...oidc, NODE_AUTH_TOKEN: '', GH_TOKEN: 'gh', GITHUB_TOKEN: 'github', CI: 'true' });
assert.deepEqual(npmEnvironment(job, true), { ...oidc, CI: 'true' });
assert.deepEqual(npmEnvironment({ ...job, NPM_TOKEN: 'test' }), { CI: 'true' });
assert.deepEqual(npmEnvironment({ NPM_TOKEN: 'test' }, true), { NODE_AUTH_TOKEN: 'test' });
assert.deepEqual(npmEnvironment({ ...job, NODE_AUTH_TOKEN: 'a', NPM_TOKEN: 'b' }, true),
  { ...oidc, CI: 'true', NODE_AUTH_TOKEN: 'a' });
for (const partial of [{}, { NODE_AUTH_TOKEN: '' }, { GH_TOKEN: 'gh' },
  { ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test' }, { ACTIONS_ID_TOKEN_REQUEST_URL: oidc.ACTIONS_ID_TOKEN_REQUEST_URL }])
  assert.throws(() => npmEnvironment(partial, true), /NPM_AUTENTICACAO_AUSENTE/u);

const pkg = { name: '@jeancarloem/dslens', version: '0.0.2', private: false };
const bytes = Buffer.from('simulado');
const item = candidate(pkg, bytes, 'v0.0.2');
for (const tag of [undefined, '', '0.0.2', 'v0.0.1', 'refs/tags/v0.0.2'])
  assert.throws(() => candidate(pkg, bytes, tag), /NPM_TAG_DIVERGENTE/u);
assert.throws(() => candidate(pkg, Buffer.alloc(0), 'v0.0.2'), /NPM_PACOTE_AUSENTE/u);
assert.notEqual(candidate(pkg, Buffer.from('alterado'), 'v0.0.2').integrity, item.integrity);
assert.equal(item.filename, 'jeancarloem-dslens-0.0.2.tgz');

const missing = { status: 404 };
const match = { name: item.name, version: item.version, dist: { integrity: item.integrity } };
const response = data => ({ status: 200, json: async () => data });
const existing = response(match);
const changed = response({ ...match, dist: { integrity: 'sha512-other' } });
let count = 0;

/** Transporte inteiramente simulado. Confere a ordem e o número de consultas e escritas. */
async function check(responses, expected, writes, fail = false) {
  const calls = [];
  const request = async (url, options) => {
    calls.push('get');
    assert.equal(url, 'https://registry.npmjs.org/@jeancarloem%2Fdslens/0.0.2');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers, undefined);
    assert.ok(options.signal instanceof AbortSignal);
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const result = publishOnce(item, async () => {
    calls.push('send');
    if (fail) throw Error('ENVIO_INTERROMPIDO');
  }, request);
  if (typeof expected === 'string') assert.equal(await result, expected);
  else await assert.rejects(result, expected);
  assert.deepEqual(calls, !writes ? ['get'] : fail ? ['get', 'send'] : ['get', 'send', 'get']);
  assert.equal(responses.length, 0);
  count++;
}

await check([existing], 'existing', false);
await check([missing, existing], 'published', true);
await check([missing], /ENVIO_INTERROMPIDO/u, true, true);
await check([missing, missing], /NPM_PUBLICACAO_NAO_CONFIRMADA/u, true);
await check([missing, changed], /NPM_VERSAO_DIVERGENTE/u, true);
await check([missing, new Error('timeout')], /NPM_REGISTRO_INDISPONIVEL/u, true);
for (const bad of [changed, response(null), response({ ...match, name: 'other' }),
  response({ ...match, version: '0.0.3' }), response({ ...match, dist: null })])
  await check([bad], /NPM_VERSAO_DIVERGENTE/u, false);
await check([{ status: 200, json: () => { throw Error('json'); } }], /NPM_RESPOSTA_INVALIDA/u, false);
for (const status of [301, 401, 403, 408, 429, 500, 503])
  await check([{ status }], /NPM_REGISTRO_INDISPONIVEL/u, false);
await check([new Error('timeout')], /NPM_REGISTRO_INDISPONIVEL/u, false);
console.log('NPM_REGISTRY_OK', count);
