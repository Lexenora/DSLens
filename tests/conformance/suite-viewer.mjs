/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { describeRun, progress } from '../../scripts/test/progress.mjs';

/** Usar a emissão do executor, inclusive a propagação do primeiro erro em etapas aninhadas. */
export async function checkViewer(bytes, html) {
  const { readRun } = await import('data:text/javascript;base64,' + bytes.toString('base64'));
  assert.ok(bytes.length < 8192);
  assert.doesNotMatch(bytes.toString(), /fetch\(|innerHTML|eval\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon/u);
  assert.ok(html.includes("connect-src 'none'") && html.includes("form-action 'none'"));
  assert.ok(html.includes('./assets/suite.js') && html.includes('./assets/suite.css'));
  const head = describeRun({
    id: '22421b45-c464-4302-8665-106fec3263b0', startedAt: new Date('2026-12-19T10:00:00Z'),
    git: null, browser: false, frameworks: false, real: false, rust: false,
  });
  for (const code of [0, 17, 130, 255]) {
    const lines = [head];
    const suite = progress({
      ci: 'true', color: true, write: line => lines.push(line),
      execute: () => ({ status: code, stderr: 'private' }),
    });
    const task = suite.stage('outer', async () => suite.run('python-test', 'python', []));
    if (code) await assert.rejects(task);
    else await task;
    assert.equal(suite.finish(), code);
    assert.equal(lines.length, 6);
    const text = lines.join('\n');
    const report = readRun(text);
    assert.equal(report.result.exit, code);
    assert.equal(report.stages.size, 2);
    assert.equal(report.passed, code ? 0 : 2);
    assert.equal(report.stages.get('python-test').exit, code);
    assert.equal(report.stages.get('outer').cause, code ? 'CHILD_FAILED' : 'none');
    assert.deepEqual(readRun(text.replaceAll('\n', '\r\n') + '\r\n'), report);
    for (let end = 1; end < lines.length; end++) assert.equal(readRun(lines.slice(0, end).join('\n')).result, undefined);
    for (const bad of [
      text + '\n' + head, text + '\n' + lines.at(-1), text.replace('schema=1', 'schema=2'),
      text.replace('2026-12-19', '2026-02-30'), text.replace('tree=unknown', 'tree=clean'),
      text.replace('START outer', 'START <img>'), text.replace('profile=python', 'profile=node'),
      text.replace('START outer', 'START other'), text.replace('stages=', 'stages=9'),
      text.replace(/cause=\w+/u, 'cause=private'), text.replace(/exitCode=\d+/u, 'exitCode=256'),
      text.replace(/durationMs=\d+/u, 'durationMs=-1'), text.replace('START outer', 'START python-test'),
      text.replace('START outer', 'START outer profile=node\nSTART outer'),
      [head, lines[1], lines[2], lines[4], lines[3], lines[5]].join('\n'),
      [head, lines[1], lines[5]].join('\n'), text.replace(/status=\w+/u, code ? 'status=passed' : 'status=failed'),
      text.replace(/exitCode=\d+$/u, code ? 'exitCode=0' : 'exitCode=1'),
    ]) assert.throws(() => readRun(bad), /SUITE_LOG/u);
  }
  for (const invalid of ['', 'x'.repeat(65537), head + '\nRESULT status=passed stages=0 environment=ci exitCode=0'])
    assert.throws(() => readRun(invalid), /SUITE_LOG/u);
}
