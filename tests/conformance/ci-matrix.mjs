/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';

export async function checkMatrix(bytes, html) {
  assert.ok(bytes.length < 8192);
  assert.doesNotMatch(bytes.toString(), /innerHTML|eval\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon|Authorization/iu);
  assert.ok(html.includes("connect-src https://api.github.com;") && html.includes("form-action 'none'"));
  assert.ok(html.includes('./assets/ci.js') && html.includes('./assets/suite.css'));
  assert.ok(html.includes('casos Cargo') && html.includes('resultado pode ser parcial'));
  assert.ok(html.includes('<code>npm run test:operator</code>') && html.includes('Consultar etapas'));
  assert.doesNotMatch(html + bytes.toString(), /x-dslens-session|workflows\/tests\.yml\/dispatches|src="[^"]*start\.js"/iu);
  const { matrix } = await import('data:text/javascript;base64,' + bytes.toString('base64'));
  const run = {
    id: 12345, run_attempt: 2, repository: { full_name: 'Lexenora/DSLens' }, name: 'Tests',
    path: '.github/workflows/tests.yml', head_branch: 'dev', event: 'push', head_sha: 'a'.repeat(40),
    created_at: '2026-12-19T00:00:00Z', status: 'completed', conclusion: 'success',
  };
  const names = [
    'Node 20.19.0 / Python 3.11', 'Node 20.19.0 / Python 3.14', 'Node 22 / Python 3.11', 'Node 22 / Python 3.14',
    'Rust / ubuntu-latest', 'Rust / ubuntu-24.04-arm', 'Rust / macos-latest', 'Rust / macos-26-intel',
    'Rust / windows-latest', 'Rust / windows-11-arm',
  ];
  const jobs = names.map((name, index) => ({
    name, id: index + 1, run_id: run.id, run_attempt: run.run_attempt, head_sha: run.head_sha,
    status: 'completed', conclusion: 'success',
    steps: (index < 4 ? ['Test', 'Verify installed npm package'] :
      ['Test local profile', 'Test HTTP on loopback', 'Verify staged native distribution'])
      .map((title, i) => ({ name: title, number: i + 1, status: 'completed', conclusion: 'success' })),
  }));
  const original = globalThis.fetch;
  const signal = new AbortController().signal;
  const base = 'https://api.github.com/repos/Lexenora/DSLens/actions/';
  function sample(data = run, rows = jobs, count = rows.length, args = []) {
    const calls = [
      args.length ? ['runs/12345/attempts/2?exclude_pull_requests=true', data]
        : ['workflows/tests.yml/runs?branch=dev&per_page=1', { workflow_runs: [data] }],
      ['runs/12345/attempts/2/jobs?per_page=100', { jobs: rows, total_count: count }],
    ];
    globalThis.fetch = async (url, options) => {
      const [path, result] = calls.shift();
      assert.equal(url, base + path);
      assert.deepEqual(options, {
        method: 'GET', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal,
      });
      return Response.json(result);
    };
    return matrix(signal, ...args);
  }
  try {
    const full = await sample();
    assert.equal(full.passed, 10);
    assert.deepEqual(full.rows.map(row => row.name).sort(), names.slice().sort());
    assert.equal(full.sha, run.head_sha);
    const pin = ['12345', '2', run.head_sha];
    const manual = await sample({ ...run, event: 'workflow_dispatch' }, jobs, jobs.length, pin);
    assert.equal(manual.event, 'workflow_dispatch');
    assert.equal(manual.passed, 10);
    assert.deepEqual(await sample(run, jobs, jobs.length, pin.slice(0, 2)), full);
    for (const change of [{ id: 111 }, { run_attempt: 1 }, { head_sha: 'b'.repeat(40) }])
      await assert.rejects(sample({ ...run, ...change }, jobs, jobs.length, pin), /CI_DATA/u);
    let requests = 0;
    globalThis.fetch = async () => { requests++; throw Error('NETWORK'); };
    for (const args of [
      ['1'], ['', '1'], ['-1', '2'], ['12345', '0'], ['0123', '1'], ['1/../2', '1'],
      ['1', '1.0'], ['9007199254740992', '1'], ['1', '1234567'], ['1', '1', 'bad'],
    ]) await assert.rejects(matrix(signal, ...args), /CI_DATA/u);
    assert.equal(requests, 0);
    const working = { status: 'in_progress', conclusion: null };
    const empty = await sample({ ...run, ...working }, []);
    assert.equal(empty.count, 0);
    const partial = await sample({ ...run, ...working }, [{ ...jobs[0], ...working, steps: [] }]);
    assert.equal(partial.passed, 0);
    assert.equal(partial.count, 1);
    assert.equal(partial.rows[0].job.status, 'in_progress');
    assert.equal((await sample(run, jobs.slice(1))).passed, 9);
    for (const conclusion of ['failure', 'timed_out', 'cancelled', 'skipped']) {
      const failed = await sample({ ...run, conclusion }, [{ ...jobs[0], conclusion, steps: [] }]);
      assert.equal(failed.rows[0].job.status, conclusion);
      assert.equal(failed.passed, 0);
    }
    for (const change of [
      { repository: { full_name: 'other' } }, { name: 'publish' }, { path: '.github/workflows/pages.yml' },
      { head_branch: 'main' }, { head_sha: 'bad' }, { created_at: '2026-02-30T00:00:00Z' },
      { event: 'pull_request' }, { id: '1/../2' }, { run_attempt: -1 }, { status: 'queued' },
    ]) await assert.rejects(sample({ ...run, ...change }), /CI_DATA/u);
    for (const change of [
      { id: 0 }, { id: 2 }, { name: jobs[1].name }, { name: 'other' }, { run_id: 1 }, { run_attempt: 1 },
      { head_sha: 'b'.repeat(40) }, { conclusion: null }, { steps: [] }, { steps: [jobs[0].steps[0]] },
      { steps: jobs[0].steps.slice().reverse() }, { steps: jobs[0].steps.map(step => ({ ...step, conclusion: 'skipped' })) },
    ]) await assert.rejects(sample(run, [{ ...jobs[0], ...change }, jobs[1]]), /CI_DATA/u);
    await assert.rejects(sample(run, jobs, 11), /CI_DATA/u);
    for (const status of [403, 429, 500]) {
      globalThis.fetch = async () => new Response('private', { status });
      await assert.rejects(matrix(signal), { message: 'HTTP ' + status });
    }
    for (const body of [' '.repeat(262145), 'not JSON', new Uint8Array([255])]) {
      globalThis.fetch = async () => new Response(body, { headers: { 'content-type': 'application/json' } });
      await assert.rejects(matrix(signal));
    }
  } finally {
    globalThis.fetch = original;
  }
}
