/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { cargoCases } from '../../scripts/test/cargo-cases.mjs';
import { readCases } from '../../scripts/test/cases.mjs';

const steps = ['Test local profile', 'Test HTTP on loopback', 'Test static process adapter']
  .map(name => ({ name, status: 'completed', conclusion: 'success' }));
const stamp = '2026-12-19T00:00:00.0000000Z ';
const result = ' passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s';
const empty = ['running 0 tests', 'test result: ok. 0' + result];
const commands = [
  'cargo test --locked --manifest-path src/rust/Cargo.toml',
  'cargo test --locked --features http --manifest-path src/rust/Cargo.toml',
  'cargo test --locked --manifest-path src/rust/bindings/process/Cargo.toml',
];
const records = commands.flatMap((command, i) => [
  '##[group]Run ' + command, 'private', 'running 2 tests', 'test tests::parse ... ok',
  'test read ... ok', 'test result: ok. 2' + result, ...(i === 2 ? [] : Array(5).fill(empty).flat()),
]);
const log = records.map(row => stamp + row).join('\r\n');
const output = cargoCases(log, steps);
assert.equal(output.length, 6);
assert.deepEqual(output[2], { name: 'tests::parse', profile: steps[1].name, result: 'PASS' });
assert.ok(!JSON.stringify(output).includes('private'));
const failed = log.split(stamp + 'running 0 tests')[0].replace('read ... ok', 'read ... FAILED')
  .replace('ok. 2 passed; 0 failed', 'FAILED. 1 passed; 1 failed');
const failure = [{ ...steps[0], conclusion: 'failure' }];
assert.equal(cargoCases(failed, failure)[1].result, 'FAIL');
for (const sample of [null, 'private', failed, log + log, log.replace(stamp, ''),
  log.replace('tests::parse', '<b>private</b>'), log.replace('tests::parse', 'read'),
  log.replace('2 passed', '1 passed'), log.replace('0 ignored', '1 ignored'),
  log.replace('running 2', 'running 3'), log.replace('test read', 'private'),
  log.replace('--locked', '--other'), log.replace('test result:', 'private'),
  log.slice(0, -1), log + 'x'.repeat(262144)]) assert.throws(() => cargoCases(sample, steps), /CARGO_LOG/u);
for (const invalid of [[], failure, [...steps, steps[0]], [{ ...steps[0], status: 'queued' }, ...steps.slice(1)]])
  assert.throws(() => cargoCases(log, invalid), /CARGO_LOG/u);

const revision = 'a'.repeat(40);
const names = ['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py));
const jobs = names.map((name, id) => ({
  name, id: id + 1, run_id: 19, run_attempt: 1, head_sha: revision, status: 'completed', steps: [],
}));
const targets = ['ubuntu-latest', 'ubuntu-24.04-arm', 'windows-latest', 'windows-11-arm', 'macos-latest', 'macos-26-intel'];
const all = jobs.concat(targets.map((target, index) => ({
  ...jobs[0], name: 'Rust / ' + target, id: 5 + index, steps, status: index ? 'completed' : 'in_progress',
})));
const reads = [];
const reports = await readCases({ total_count: 10, jobs: all }, 19, revision, id => {
  reads.push(id);
  return id === 7 ? 'private' : log;
});
assert.deepEqual(reads, [6, 7, 8, 9, 10]);
assert.equal(reports.length, 9);
assert.deepEqual(reports[4].cargo, output);
assert.equal(reports[5].cargo, undefined);
assert.ok(!JSON.stringify(reports).includes('private'));
for (const fields of [{ run_attempt: 2 }, { name: 'Rust / other' }, { head_sha: 'b'.repeat(40) },
  { id: 5 }, { name: all[4].name }]) {
  const page = { total_count: 10, jobs: [...all.slice(0, 9), { ...all[9], ...fields }] };
  await assert.rejects(readCases(page, 19, revision, id => reads.push(id)), /TESTS_JOBS/u);
  assert.equal(reads.length, 5);
}
console.log('CARGO_CASES_OK');
