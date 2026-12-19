/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { prepareTests } from '../../scripts/test/dispatch.mjs';

const revision = 'a'.repeat(40);
const reference = { ref: 'refs/heads/dev', object: { type: 'commit', sha: revision } };
const receipt = {
  workflow_run_id: 123,
  run_url: 'https://api.github.com/repos/Lexenora/DSLens/actions/runs/123',
  html_url: 'https://github.com/Lexenora/DSLens/actions/runs/123',
};
const manual = {
  id: 123, run_attempt: 1, event: 'workflow_dispatch', name: 'Tests', repository: { full_name: 'Lexenora/DSLens' },
  head_sha: revision, head_branch: 'dev', path: '.github/workflows/tests.yml',
};
const base = 'repos/Lexenora/DSLens/';
const queue = base + 'actions/workflows/tests.yml/runs?branch=dev&event=workflow_dispatch&per_page=1&exclude_pull_requests=true';
const empty = { total_count: 0, workflow_runs: [] };
const states = ['requested', 'waiting', 'pending', 'queued', 'in_progress'];
const free = states.map(() => empty);
const pages = (index, page) => free.map((value, i) => i === index ? page : value);
const head = base + 'git/ref/heads/dev';
const trigger = base + 'actions/workflows/tests.yml/dispatches';
const run = base + 'actions/runs/123/attempts/1?exclude_pull_requests=true';

/** Não invocar o GitHub CLI, nem mesmo nos erros. Conferir cada argumento depois da operação. */
function stub(...responses) {
  const calls = [];
  const invoke = async (...args) => {
    const response = responses[calls.length];
    calls.push(args);
    if (response instanceof Error) throw response;
    return { stdout: typeof response === 'string' ? response : JSON.stringify(response), stderr: 'private' };
  };
  const verify = () => {
    assert.equal(calls.length, responses.length);
    calls.forEach(([program, args, options], index) => {
      const target = [head, ...states.map(status => queue + '&status=' + status), head, trigger, run][index];
      const post = target === trigger;
      assert.equal(program, 'gh');
      assert.deepEqual(args, ['api', '--hostname', 'github.com', '--method', post ? 'POST' : 'GET', target,
        '-H', 'X-GitHub-Api-Version: 2026-03-10', ...(post ? ['--raw-field', 'ref=dev'] : [])]);
      assert.deepEqual(options, { encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000, maxBuffer: 262144 });
    });
  };
  return { invoke, verify };
}

const success = stub(reference, ...free, reference, receipt, manual);
const session = await prepareTests(success.invoke);
assert.equal(session.revision, revision);
assert.ok(Object.isFrozen(session));
for (const input of [undefined, 'main', { workflow: 'pages.yml' }, [], null])
  await assert.rejects(session.start(input), /^Error: TESTS_INPUT$/u);
const [result, duplicate] = await Promise.allSettled([session.start(), session.start()]);
assert.deepEqual(result, { status: 'fulfilled', value: { id: 123, attempt: 1, revision, verified: true } });
assert.equal(duplicate.status, 'rejected');
assert.equal(duplicate.reason.message, 'TESTS_USED');
success.verify();

const missing = [null, {}, '', 'private', new Error('private')];
for (const value of [...missing, { ...reference, ref: 'refs/heads/main' },
  { ...reference, object: { type: 'tag', sha: revision } }, { ...reference, object: { type: 'commit', sha: 'ab' } }]) {
  const sample = stub(value);
  await assert.rejects(prepareTests(sample.invoke), /^Error: TESTS_REF$/u);
  sample.verify();
}

async function refusal(message, ...replies) {
  const sample = stub(reference, ...replies);
  const prepared = await prepareTests(sample.invoke);
  await assert.rejects(prepared.start(), error => error.message === message && !error.cause);
  await assert.rejects(prepared.start(), /^Error: TESTS_USED$/u);
  sample.verify();
}
for (const [index, status] of states.entries()) {
  const active = { ...manual, status, run_attempt: 2 };
  await refusal('TESTS_BUSY', ...pages(index, { total_count: 2, workflow_runs: [active] }));
  for (const page of [...missing, { ...empty, total_count: 1 }, { total_count: 0, workflow_runs: [active] },
    { ...empty, total_count: -1 }, { ...empty, total_count: '0' }, { total_count: 0, workflow_runs: {} },
    ...[{ status: 'completed' }, { event: 'push' }, { head_branch: 'main' }, { path: '.github/workflows/pages.yml' },
      { repository: { full_name: 'other/project' } }].map(fields => ({ total_count: 1, workflow_runs: [{ ...active, ...fields }] }))])
    await refusal('TESTS_QUEUE', ...pages(index, page));
}
await refusal('TESTS_CHANGED', ...free, { ...reference, object: { type: 'commit', sha: 'b'.repeat(40) } });
await refusal('TESTS_REF', ...free, new Error('private'));
for (const value of [...missing, { ...receipt, run_url: receipt.run_url + '?x' },
  { ...receipt, html_url: 'https://example.invalid/' },
  ...[0, -1, 1.5, '123', 2 ** 53].map(workflow_run_id => ({ ...receipt, workflow_run_id }))])
  await refusal('TESTS_UNCERTAIN', ...free, reference, value);

for (const value of [...missing, ...[{ id: 124 }, { run_attempt: 2 }, { event: 'push' },
  { repository: { full_name: 'other/project' } }, { name: 'Pages' }, { path: '.github/workflows/pages.yml' },
  { head_branch: 'main' }, { head_sha: 'b'.repeat(40) }].map(fields => ({ ...manual, ...fields }))]) {
  const sample = stub(reference, ...free, reference, receipt, value);
  const prepared = await prepareTests(sample.invoke);
  assert.deepEqual(await prepared.start(), { id: 123, verified: false });
  await assert.rejects(prepared.start(), /^Error: TESTS_USED$/u);
  sample.verify();
}
console.log('TESTS_DISPATCH_OK');
