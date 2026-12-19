/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { cargoCases, cargoReport, integrationCases } from '../../scripts/test/cargo-cases.mjs';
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

const consumers = [
  'Verify native artifacts', 'Test Python consumer', 'Test Node consumer',
  'Compile and exercise C and C++ consumers', 'Test C and C++ process consumers', 'Verify staged native distribution',
].map(name => ({ name, status: 'completed', conclusion: 'success',
  started_at: '2026-12-19T00:00:01Z', completed_at: '2026-12-19T00:00:04Z' }));
const skipped = step => ({ name: step.name, status: 'completed', conclusion: 'skipped' });
const stopped = [...steps.slice(0, 2), ...consumers.slice(0, 3), { ...consumers[3], conclusion: 'failure' },
  skipped(steps[2]), ...consumers.slice(4).map(skipped)];
const beforeAdapter = log.split(stamp + '##[group]Run ' + commands[2])[0];
assert.deepEqual(cargoCases(beforeAdapter, stopped), output.slice(0, 4));
assert.deepEqual(integrationCases(stopped).map(item => item.result), ['PASS', 'PASS', 'PASS', 'FAIL', 'SKIP', 'SKIP']);
assert.equal(integrationCases(stopped)[3].duration, 3000);
assert.equal(integrationCases(stopped)[4].duration, undefined);
assert.deepEqual(cargoCases(failed, [...failure, ...steps.slice(1).map(skipped)]), cargoCases(failed, failure));
for (const [input, sequence] of [[log, stopped], [failed, [...failure, ...steps.slice(1)]],
  [beforeAdapter, [...steps.slice(0, 2), skipped(steps[2])]], [log, [steps[1], steps[0], steps[2]]],
  [failed + '\n' + stamp + '##[group]Run ' + commands[1], failure]])
  assert.throws(() => cargoCases(input, sequence), /CARGO_LOG/u);
for (const change of [{ started_at: null }, { started_at: '2026-02-31T00:00:00Z' },
  { completed_at: '2026-12-19T00:00:00Z' }, { completed_at: '2026-12-19T03:00:00Z' },
  { name: 'private' }, { conclusion: 'private' }, { status: 'queued' }])
  assert.throws(() => integrationCases([{ ...consumers[0], ...change }, ...consumers.slice(1)]), /CARGO_LOG/u);
for (const group of [[], consumers.toReversed(), consumers.concat(consumers[1])])
  assert.throws(() => integrationCases(group), /CARGO_LOG/u);
for (const [conclusion, result] of [['cancelled', 'CANCEL'], ['timed_out', 'TIMEOUT']]) {
  const interrupted = stopped.with(5, { ...stopped[5], conclusion });
  assert.equal(integrationCases(interrupted)[3].result, result);
  assert.equal(cargoCases(beforeAdapter, interrupted).length, 4);
}

for (const [conclusion, state] of [['cancelled', 'CANCEL'], ['timed_out', 'TIMEOUT']]) {
  for (const [i, step] of steps.entries()) {
    const sequence = [...steps.slice(0, i), { ...step, conclusion }, ...steps.slice(i + 1).map(skipped)];
    const marker = stamp + '##[group]Run ' + commands[i];
    const previous = log.slice(0, log.indexOf(marker));
    const interrupted = previous + marker + '\n' + stamp + 'running 2 tests\n' + stamp + 'test read ... ok';
    const cargoInterruption = { profile: step.name, result: state };
    for (const sample of [previous, interrupted, interrupted + '\n' + stamp + '##[error]private']) {
      const report = cargoReport(sample, sequence);
      assert.deepEqual(report.cargoInterruption, cargoInterruption);
      assert.deepEqual(report.cargo, i ? output.slice(0, i * 2) : undefined);
      assert.throws(() => cargoCases(sample, sequence), /CARGO_LOG/u);
    }
    const complete = i === 2 ? log : log.split(stamp + '##[group]Run ' + commands[i + 1])[0];
    assert.deepEqual(cargoReport(complete, sequence), { cargo: output.slice(0, 2 * i + 2), cargoInterruption });
    if (!i) {
      const finished = cargoReport(failed, sequence);
      assert.deepEqual(finished.cargoInterruption, cargoInterruption);
      assert.equal(finished.cargo[1].result, 'FAIL');
      const next = log.split(stamp + 'running 0 tests')[0];
      assert.deepEqual(cargoReport(next + stamp + 'running 1 test\n' + stamp + 'test cut ... ok', sequence).cargo,
        output.slice(0, 2));
    }
    for (const bad of [complete.replace('2 passed', '3 passed'), interrupted + '\n' + marker,
      interrupted + '\n' + stamp + 'test read ... ok', interrupted + '\n' + stamp + 'test <b> ... ok'])
      assert.throws(() => cargoReport(bad, sequence), /CARGO_LOG/u);
    if (i < 2) {
      assert.throws(() => cargoReport(log, sequence), /CARGO_LOG/u);
      assert.throws(() => cargoReport(interrupted, sequence.with(i + 1, steps[i + 1])), /CARGO_LOG/u);
    }
  }
}

const revision = 'a'.repeat(40);
const names = ['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py));
const jobs = names.map((name, id) => ({
  name, id: id + 1, run_id: 19, run_attempt: 1, head_sha: revision, status: 'completed', steps: [],
}));
const targets = ['ubuntu-latest', 'ubuntu-24.04-arm', 'windows-latest', 'windows-11-arm', 'macos-latest', 'macos-26-intel'];
const all = jobs.concat(targets.map((target, index) => ({
  ...jobs[0], name: 'Rust / ' + target, id: 5 + index, steps: index === 3 ? stopped : [...steps, ...consumers], status: index ? 'completed' : 'in_progress',
})));
const reads = [];
const reports = await readCases({ total_count: 10, jobs: all }, 19, revision, id => {
  reads.push(id);
  return id === 7 ? 'private' : id === 8 ? beforeAdapter : log;
});
assert.deepEqual(reads, [6, 7, 8, 9, 10]);
assert.equal(reports.length, 9);
assert.deepEqual(reports[4].cargo, output);
assert.equal(reports[5].cargo, undefined);
assert.deepEqual(reports[5].integrations, integrationCases(consumers));
assert.deepEqual(reports[6].cargo, output.slice(0, 4));
assert.deepEqual(reports[6].integrations, integrationCases(stopped));
assert.ok(!JSON.stringify(reports).includes('private'));
for (const fields of [{ run_attempt: 2 }, { name: 'Rust / other' }, { head_sha: 'b'.repeat(40) },
  { id: 5 }, { name: all[4].name }]) {
  const page = { total_count: 10, jobs: [...all.slice(0, 9), { ...all[9], ...fields }] };
  await assert.rejects(readCases(page, 19, revision, id => reads.push(id)), /TESTS_JOBS/u);
  assert.equal(reads.length, 5);
}
const cut = { ...all[5], steps: [steps[0], { ...steps[1], conclusion: 'cancelled' }, skipped(steps[2])] };
const partial = await readCases({ total_count: 5, jobs: [...jobs, cut] }, 19, revision, () => beforeAdapter);
assert.deepEqual(partial[4].cargo, output.slice(0, 4));
assert.deepEqual(partial[4].cargoInterruption, { profile: steps[1].name, result: 'CANCEL' });
console.log('CARGO_CASES_OK');
