/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createHash } from 'node:crypto';
import { distributionCases } from '../../scripts/test/distribution-cases.mjs';
import assert from 'node:assert/strict';
import { cargoCases, cargoReport, integrationCases, processPhases } from '../../scripts/test/cargo-cases.mjs';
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

// O diagnóstico fora do grupo da instalação e os hashes nunca são enviados ao navegador.
const target = 'x86_64-unknown-linux-gnu';
const version = '1.2.3';
const profile = 'Rust / ubuntu-latest';
const binaries = ['dslens-cli', 'libdslens.so'].map((name, i) => ({
  name, arch: 'x86_64', size: 99, sha256: String(i).repeat(64),
}));
const metadata = { abi: 1, artifacts: ['cli', 'library', 'process', 'header', 'bindings'].map((role, i) => ({
  install: binaries[i]?.name ?? role, role, sha256: String(i).repeat(64), size: 99,
})), features: ['http'], profile: 'release', target, version };
const hash = createHash('sha256').update(JSON.stringify(metadata, null, 2) + '\n').digest('hex');
const client = { version, abi: 1, modes: ['library', 'cli'], posts: 6, timeouts: 2 };
const rows = [
  { stage: 'rust-host', target },
  { stage: 'rust-native', version, abi: 1, os: 'linux', processes: 177, calls: 708, artifacts: binaries },
  { stage: 'rust-python', ...client }, { stage: 'rust-node', ...client },
  { stage: 'rust-clients', library: binaries[1], abi: 1, c11: 100, cpp17: 400 },
  { stage: 'rust-process', consumers: ['c11', 'cpp17'], cli: binaries[0], posts: 3 },
  { stage: 'rust-guide', examples: 2 },
  { stage: 'rust-distribution', runner: 'linux', metadata, sha256: hash },
].map((value, i) => {
  const line = JSON.stringify(value);
  return i === 3 ? line : line.replaceAll('":', '": ').replaceAll(',', ', ');
});
const distributionMarker = '##[group]Run python -I -B tests/conformance/rust_distribution.py';
const stageLog = lines => [distributionMarker, 'private', ...lines, 'Post job cleanup.'].map(line => stamp + line).join('\n');
const evidence = stageLog(rows);
const totals = { target, version, files: 5, processes: 177, calls: 708, c11: 100, cpp17: 400,
  pythonPosts: 6, pythonTimeouts: 2, nodePosts: 6, nodeTimeouts: 2, processPosts: 3, examples: 2 };
assert.deepEqual(distributionCases(evidence, profile), totals);
assert.throws(() => distributionCases(evidence, 'Rust / ubuntu-24.04-arm'));
for (const [i, row] of rows.entries()) {
  assert.throws(() => distributionCases(stageLog(rows.toSpliced(i, 1)), profile));
  assert.throws(() => distributionCases(stageLog(rows.toSpliced(i, 0, row)), profile));
}
for (const bad of [rows.toReversed(), [distributionMarker, ...rows], ['Post job cleanup.', ...rows],
  ['##[group]Run other', ...rows], rows.with(2, '{'), rows.with(3, rows[2])])
  assert.throws(() => distributionCases(stageLog(bad), profile));
for (const [match, replacement] of [[hash, '0'.repeat(64)], ['"posts": 6', '"posts": 1, "posts": 6'],
  ['"calls": 708', '"calls": 0'], ['"abi": 1', '"abi": true'], ['"examples": 2', '"examples": "private"'],
  ['"version": "1.2.3"', '"version": "1.2.4"'], ['"c11": 100', '"c11": 1.5'],
  [binaries[1].sha256, 'b'.repeat(64)], ['"cli": {"name": "dslens-cli"', '"cli": {"name": "private"']]) {
  assert.ok(evidence.includes(match));
  assert.throws(() => distributionCases(evidence.replace(match, replacement), profile));
}
async function nativeSummary(body, conclusion = 'success') {
  const job = { ...all[4], status: 'completed', conclusion };
  const response = await readCases({ total_count: 5, jobs: [...jobs, job] }, 19, revision, () => log + '\n' + body);
  assert.ok(!JSON.stringify(response).includes('private') && !JSON.stringify(response).includes(hash));
  assert.deepEqual(response[4].cargo, output);
  return response[4].distribution;
}
assert.deepEqual(await nativeSummary(evidence), totals);
assert.equal(await nativeSummary(evidence, 'cancelled'), undefined);
assert.equal(await nativeSummary(stageLog(rows.slice(1))), undefined);

const processCommand = '##[group]Run python -I -B tests/conformance/rust_process.py';
const phaseLog = items => [processCommand, 'private', ...items.map(row => 'RUST_PROCESS ' + row)]
  .map(row => stamp + row).join('\r\n');
const trace = ['prepare start', 'prepare passed durationMs=10', 'workspace start',
  ...['compile-c11', 'compile-cpp17', 'run-c11', 'run-cpp17', 'shutdown']
    .flatMap(key => [key + ' start', key + ' passed durationMs=2']),
  'workspace passed durationMs=15', 'verify-cli start', 'verify-cli passed durationMs=0'];
const phases = processPhases(phaseLog(trace), 'PASS');
assert.equal(phases.length, 8);
assert.deepEqual(phases[5], { title: 'Execução C++17', result: 'PASS', duration: 2 });
assert.deepEqual(processPhases(phaseLog(trace) + '\n' + stamp + distributionMarker + '\n' +
  stamp + 'RUST_PROCESS prepare start', 'PASS'), phases);
for (const [i, row] of trace.entries()) {
  for (const sample of [trace.toSpliced(i, 1), trace.toSpliced(i, 0, row), trace.slice(0, i)])
    assert.throws(() => processPhases(phaseLog(sample), 'PASS'));
  if (row.endsWith(' start')) {
    for (const result of ['FAIL', 'CANCEL', 'TIMEOUT']) {
      const partial = processPhases(phaseLog(trace.slice(0, i + 1)), result);
      assert.equal(partial.at(-1).result, 'INCOMPLETE');
      assert.equal(partial.at(-1).duration, undefined);
    }
  }
}
for (const bad of ['prepare private durationMs=1', 'prepare passed durationMs=01',
  'prepare passed durationMs=-1', 'prepare passed durationMs=3600001', 'private start'])
  assert.throws(() => processPhases(phaseLog(['prepare start', bad]), 'FAIL'));
const expired = trace.with(10, 'run-cpp17 timeout durationMs=60000').with(13, 'workspace timeout durationMs=60010').slice(0, 14);
const errored = expired.map(row => row.replace('timeout', 'failed'));
for (const [items, result] of [[expired, 'TIMEOUT'], [errored, 'FAIL']]) {
  const stoppedPhases = processPhases(phaseLog(items), 'FAIL');
  assert.equal(stoppedPhases[5].result, result);
  assert.equal(stoppedPhases[6].result, 'PASS');
  assert.throws(() => processPhases(phaseLog(items), 'PASS'));
}
for (const bad of ['', phaseLog(trace) + '\n' + stamp + processCommand, phaseLog(trace) + 'x'.repeat(262144)])
  assert.throws(() => processPhases(bad, 'PASS'));
for (const [conclusion, body, expected] of [
  ['success', phaseLog(trace), phases], ['failure', phaseLog(expired), processPhases(phaseLog(expired), 'FAIL')],
  ['success', phaseLog(expired), undefined], ['cancelled', 'private', undefined],
  ['timed_out', phaseLog(trace.slice(0, 10)), processPhases(phaseLog(trace.slice(0, 10)), 'TIMEOUT')],
]) {
  const job = { ...all[4], status: 'completed', conclusion, steps: [...steps, ...consumers.slice(0, 4),
    { ...consumers[4], conclusion }, skipped(consumers[5])] };
  const response = await readCases({ total_count: 5, jobs: [...jobs, job] }, 19, revision, () => log + '\n' + body);
  assert.deepEqual(response[4].integrations[4].phases, expected);
  assert.deepEqual(response[4].cargo, output);
  assert.ok(!JSON.stringify(response).includes('private'));
}

const open = { ...consumers[4], status: 'in_progress', conclusion: null, completed_at: null };
const waiting = { ...consumers[5], status: 'pending', conclusion: null, started_at: null, completed_at: null };
const unfinished = [...consumers.slice(0, 4), open, waiting];
for (const [conclusion, result] of [['cancelled', 'CANCEL'], ['timed_out', 'TIMEOUT']]) {
  for (const hasLog of [false, true]) {
    const job = { ...all[4], status: 'completed', conclusion, steps: [...steps, ...unfinished] };
    const response = await readCases({ total_count: 5, jobs: [...jobs, job] }, 19, revision, () => {
      if (!hasLog) throw Error('private');
      return log + '\n' + phaseLog(trace.slice(0, 10));
    });
    const report = response[4];
    assert.equal(report.nativeInterruption, result);
    assert.deepEqual(report.integrations.slice(0, 4), integrationCases(consumers).slice(0, 4));
    assert.equal(report.integrations[4].result, 'INCOMPLETE');
    assert.equal(report.integrations[4].duration, undefined);
    assert.equal(report.integrations[4].phases?.at(-1).result, hasLog ? 'INCOMPLETE' : undefined);
    assert.deepEqual(report.integrations[5], { title: 'Distribuição instalada', result: 'PENDING' });
    assert.deepEqual(report.cargo, hasLog ? output : undefined);
    assert.equal(report.distribution, undefined);
    assert.ok(!JSON.stringify(report).includes('private'));
  }
  for (let i = 0; i < consumers.length; i++) {
    const sample = consumers.map((step, j) => j < i ? step : { ...(i === j ? open : waiting), name: step.name });
    const checked = integrationCases(sample, conclusion);
    assert.equal(checked[i].result, 'INCOMPLETE');
    assert.ok(checked.slice(i + 1).every(entry => entry.result === 'PENDING'));
  }
}
for (const outcome of [undefined, 'success', 'failure', 'skipped'])
  assert.throws(() => integrationCases(unfinished, outcome));
for (const sample of [unfinished.with(5, consumers[5]), unfinished.with(5, { ...open, name: waiting.name }),
  unfinished.with(5, { ...waiting, started_at: open.started_at }), unfinished.with(4, { ...open, started_at: null }),
  unfinished.with(4, { ...open, conclusion: 'success' }), unfinished.with(4, { ...open, completed_at: open.started_at }),
  unfinished.with(4, { ...open, status: 'private' }), unfinished.toReversed(), unfinished.concat(open)])
  assert.throws(() => integrationCases(sample, 'cancelled'));
console.log('CARGO_CASES_OK');
