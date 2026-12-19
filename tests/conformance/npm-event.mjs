/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { verifyRelease } from '../../scripts/release/npm-event.mjs';

const pkg = { name: '@jeancarloem/dslens', version: '0.0.2', private: false };
const tag = 'v0.0.2';
const head = 'a'.repeat(40);
const other = 'b'.repeat(40);
const env = {
  GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'Lexenora/DSLens', GITHUB_EVENT_NAME: 'release',
  GITHUB_REF: 'refs/tags/' + tag, GITHUB_SHA: head, GITHUB_REF_NAME: tag,
  RELEASE_TAG: tag, RELEASE_ID: '123',
};
const published = { id: 123, tag_name: tag, draft: false, prerelease: false, published_at: '2026-01-01T00:00:00Z' };
const commit = { type: 'commit', sha: head };
const ref = { ref: env.GITHUB_REF, object: commit };
const annotated = { type: 'tag', sha: other };
const object = { tag, sha: other, object: commit };

// O transporte de teste aceita somente as rotas esperadas e nunca consulta o provedor.
async function check({ change, release = published, reference = ref, annotation = object }, error, count) {
  const calls = [];
  const request = async path => {
    calls.push(path);
    return [release, reference, annotation][calls.length - 1];
  };
  const result = verifyRelease(pkg, { ...env, ...change }, head, request);
  if (error) await assert.rejects(result, error);
  else assert.deepEqual(await result, { tag, revision: head, release: published.id });
  assert.deepEqual(calls, ['releases/tags/' + tag, 'git/ref/tags/' + tag, 'git/tags/' + other].slice(0, count));
}

await check({}, null, 2);
await check({ change: { GITHUB_EVENT_NAME: 'workflow_dispatch', RELEASE_ID: '' },
  reference: { ...ref, object: annotated } }, null, 3);
for (const change of [{ GITHUB_EVENT_NAME: 'push' }, { GITHUB_ACTIONS: 'false' },
  { GITHUB_REPOSITORY: 'other/repo' }]) await check({ change }, /NPM_EVENTO_INVALIDO/u, 0);
for (const change of [{ RELEASE_TAG: '../bad' }, { GITHUB_REF_NAME: 'v0.0.1' },
  { GITHUB_REF: 'refs/heads/' + tag }, { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/dev' }])
  await check({ change }, /NPM_TAG_DIVERGENTE/u, 0);
await check({ change: { GITHUB_SHA: other } }, /NPM_CHECKOUT_DIVERGENTE/u, 0);
for (const change of [{ tag_name: 'v0.0.1' }, { draft: true }, { prerelease: true }, { id: 456 },
  { published_at: null }, { published_at: 'bad' }])
  await check({ release: { ...published, ...change } }, /NPM_RELEASE_INVALIDA/u, 1);
for (const reference of [{ ...ref, ref: 'refs/heads/dev' }, { ...ref, object: { type: 'tag', sha: '../bad' } }])
  await check({ reference }, /NPM_REF_INVALIDA/u, 2);
for (const target of [{ type: 'tree', sha: head }, { ...commit, sha: other }])
  await check({ reference: { ...ref, object: target } }, /NPM_COMMIT_DIVERGENTE/u, 2);
for (const change of [{ tag: 'v0.0.1' }, { sha: head }])
  await check({ reference: { ...ref, object: annotated }, annotation: { ...object, ...change } }, /NPM_REF_INVALIDA/u, 3);
await check({ reference: { ...ref, object: annotated }, annotation: { ...object, object: annotated } },
  /NPM_COMMIT_DIVERGENTE/u, 3);
await assert.rejects(verifyRelease(pkg, env, head, async () => { throw Error('offline'); }), /offline/u);
console.log('NPM_EVENT_OK');
