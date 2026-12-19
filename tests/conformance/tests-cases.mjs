/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { prepareTests } from '../../scripts/test/dispatch.mjs';
import { readCases } from '../../scripts/test/cases.mjs';

const revision = 'a'.repeat(40);
const execution = '12345678-abcd-abcd-abcd-123456789abc';
const stamp = '2026-12-19T00:00:00.0000000Z ';
const lines = [
  'RUN schema=1 id=' + execution + ' startedAt=2026-12-19T00:00:00.000Z revision=' + revision +
    ' tree=clean browser=frameworks api=offline',
  'START build profile=node',
  'PASS build durationMs=2 profile=node exitCode=0 cause=none',
  'RESULT status=passed stages=1 environment=ci exitCode=0',
];
const raw = ['private', ...lines, 'private'].map(line => stamp + line).join('\r\n');
const failed = raw.replace('PASS', 'FAIL').replace('0 cause=none', '1 cause=CHILD_EXIT')
  .replace('passed stages=1 environment=ci exitCode=0', 'failed stages=0 environment=ci exitCode=1');
const names = ['20.19.0', '22'].flatMap(version => ['3.11', '3.14'].map(py => 'Node ' + version + ' / Python ' + py));
const jobs = names.map((name, i) => ({
  id: i + 1, run_id: 42, run_attempt: 1, head_sha: revision, name, status: 'completed',
  steps: [{ name: 'Test', status: 'completed', conclusion: i ? 'success' : 'failure' }],
}));
const page = { total_count: 4, jobs };
const project = 'Lexenora/DSLens';
const action = 'repos/' + project + '/actions/';
const requests = [];
const session = await prepareTests(async (program, args) => {
  assert.equal(program, 'gh');
  const path = args[5];
  requests.push([args[4], path]);
  const json = value => ({ stdout: JSON.stringify(value) });
  if (path.endsWith('/dev')) return json({ ref: 'refs/heads/dev', object: { type: 'commit', sha: revision } });
  if (path.includes('&status=')) return json({ total_count: 0, workflow_runs: [] });
  if (path.endsWith('/dispatches')) return json({ workflow_run_id: 42,
    run_url: 'https://api.github.com/' + action + 'runs/42',
    html_url: 'https://github.com/' + project + '/actions/runs/42' });
  if (path.endsWith('/attempts/1?exclude_pull_requests=true')) return json({
    id: 42, run_attempt: 1, event: 'workflow_dispatch', name: 'Tests', repository: { full_name: project },
    head_sha: revision, head_branch: 'dev', path: '.github/workflows/tests.yml',
  });
  if (path.endsWith('/jobs?per_page=100')) return json(page);
  return { stdout: path.endsWith('/1/logs') ? failed : raw };
});

await assert.rejects(session.cases(), /TESTS_CASES/u);
assert.equal((await session.start()).verified, true);
const count = requests.length;
await assert.rejects(session.cases(999), /TESTS_CASES/u);
const first = session.cases();
await assert.rejects(session.cases(), /TESTS_CASES/u);
const output = await first;
assert.deepEqual(output.map(item => item.exit), [1, 0, 0, 0]);
assert.equal(output[0].stages[0].cause, 'CHILD_EXIT');
assert.equal(output[1].execution, execution);
assert.ok(!JSON.stringify(output).includes('private'));
assert.deepEqual(requests.slice(count), ['runs/42/attempts/1/jobs?per_page=100',
  ...jobs.map(job => 'jobs/' + job.id + '/logs')].map(path => ['GET', action + path]));
await session.cases();
await session.cases();
await assert.rejects(session.cases(), /TESTS_CASES/u);
assert.equal(requests.filter(([method]) => method === 'POST').length, 1);

let reads = 0;
for (const invalid of [null, {}, { ...page, total_count: 5 }, ...[{ id: 2 }, { id: -1 }, { name: names[1] },
  { run_id: 43 }, { run_attempt: 2 }, { head_sha: 'b'.repeat(40) }, { name: 'Other' }, { steps: null }]
  .map(fields => ({ ...page, jobs: [{ ...jobs[0], ...fields }, ...jobs.slice(1)] }))])
  await assert.rejects(readCases(invalid, 42, revision, () => { reads++; }), /TESTS_JOBS/u);
assert.equal(reads, 0);

for (const bad of [null, 'private', raw + '\n' + raw, raw.replace(revision, 'b'.repeat(40)),
  raw.replace('clean', 'dirty'), raw.replace('frameworks', 'off'), raw.replace('offline', 'public'),
  raw.replace('environment=ci', 'environment=local'), raw.replace('START', 'private'),
  raw.replace('RESULT', 'missing'), raw + 'a'.repeat(262144), failed]) {
  const partial = await readCases(page, 42, revision, id => id === 2 ? bad : raw);
  assert.deepEqual(partial[1], { id: 2, name: names[1] });
  assert.deepEqual(partial[0], { id: 1, name: names[0] });
  assert.equal(partial[2].exit, 0);
}
console.log('TESTS_CASES_OK');
