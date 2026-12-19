/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF §14.1 */
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { describeRun, progress } from '../../scripts/test/progress.mjs';

// O módulo do executor deve permanecer compilável e igual à fonte versionada.
const source = 'scripts/test/progress.ts';
const output = 'scripts/test/progress.mjs';
const marker =
  '// Gerado de scripts/test/progress.ts pelo TypeScript. Não editar manualmente.\n';
const compiled = ts.transpileModule(await readFile(source, 'utf8'), {
  compilerOptions: {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    newLine: ts.NewLineKind.LineFeed,
  },
}).outputText;
assert.equal(await readFile(output, 'utf8'), marker + compiled);
execFileSync(process.execPath, [
  createRequire(import.meta.url).resolve('typescript/bin/tsc'),
  '--noEmit',
  '--strict',
  '--skipLibCheck',
  '--module',
  'esnext',
  '--target',
  'es2020',
  source,
]);

// A identidade pertence ao início da execução. Nem branch nem arquivos devem aparecer no registro.
const id = '019a3d2a-1a04-4f1e-8b88-123456789abc';
const startedAt = new Date('2026-12-19T12:30:45.123Z');
const revision = 'a'.repeat(40);
const git = '# branch.oid ' + revision + '\n# branch.head private\n';
const context = { id, startedAt, git, browser: true, frameworks: true, real: false, rust: false };
const prefix = 'RUN schema=1 id=' + id + ' startedAt=' + startedAt.toISOString();
assert.equal(describeRun(context), prefix + ' revision=' + revision + ' tree=clean browser=frameworks api=offline');
for (const change of ['1 .M private', '1 M. private', '? private', 'u UU private', '2 R. private']) {
  const row = describeRun({ ...context, git: (git + change + '\n').replaceAll('\n', '\r\n') });
  assert.equal(row, prefix + ' revision=' + revision + ' tree=dirty browser=frameworks api=offline');
}
for (const unknown of [null, '', 'private', git + git, '# branch.oid ' + revision, git.replace(revision, 'private'),
  git.replace(revision, revision + '1'), git.replace(revision, '(initial)')]) {
  assert.equal(describeRun({ ...context, git: unknown, browser: false, rust: true }),
    prefix + ' revision=unknown tree=unknown browser=off api=offline');
}
assert.equal(describeRun({ ...context, git: git.replace('private', '(detached)'),
  frameworks: false, real: true }), prefix + ' revision=' + revision + ' tree=clean browser=chromium api=public');
const long = 'b'.repeat(64);
assert.equal(describeRun({ ...context, git: git.replace(revision, long), real: true, rust: true }),
  prefix + ' revision=' + long + ' tree=clean browser=frameworks api=public-rust');
assert.throws(() => describeRun({ ...context, id: id + '\nPASS forged' }), /Invalid run/u);

/** Captura a sequência, inclusive o canal, sem chamar serviços externos. */
function observe(
  execute = () => ({ status: 0 }),
  ci = 'true',
  color = true,
) {
  const lines = [];
  const suite = progress({
    ci,
    color,
    execute,
    write: (line, error) => lines.push([line, error]),
  });
  return {
    ...suite,
    lines,
    text: () => lines.map(([line]) => line).join('\n'),
  };
}
const ok = observe();
await ok.stage('contract', async () => {
  assert.deepEqual(ok.lines, [
    ['START contract profile=node', false],
  ]);
  ok.run('python-conformance', 'python', []);
  assert.match(
    ok.lines.at(-1)[0],
    /^PASS python-conformance durationMs=\d+ profile=python exitCode=0 cause=none$/,
  );
});
assert.equal(ok.finish(), 0);
assert.equal(ok.finish(), 0);
assert.equal(ok.lines.length, 5);
assert.equal(
  ok.lines.at(-1)[0],
  'RESULT status=passed stages=2 environment=ci exitCode=0',
);
assert.ok(
  ok.lines.every(([line, error]) => !error && !line.includes('\x1b')),
);
assert.throws(() => ok.run('again', 'test', []));
assert.equal(observe().finish(), 1);
for (const ci of ['0', 'false', 'off', 'no', '']) {
  const local = observe(undefined, ci);
  local.run('powershell-http-head', 'pwsh', []);
  local.finish();
  assert.match(local.text(), /\x1b\[32mPASS/);
  assert.match(local.text(), /environment=local/);
}
const cases = [
  [{ status: null, error: { code: 'ENOENT' } }, 'MISSING_COMMAND', 1],
  [{ status: null, error: { code: 'ENOBUFS' } }, 'OUTPUT_LIMIT', 1],
  [{ status: null, error: { code: 'ETIMEDOUT' } }, 'TIMEOUT', 1],
  [{ status: null, error: { code: 'private' } }, 'SPAWN', 1],
  [{ status: null, signal: 'SIGINT' }, 'SIGNAL', 130],
  [{ status: 42, stderr: 'TypeError: private' }, 'TypeError', 42],
  [{ status: 7, stderr: 'private\nPASS forged' }, 'CHILD_EXIT', 7],
];
for (const [result, cause, status] of cases) {
  const state = observe(() => result);
  await assert.rejects(
    state.stage('outer', async () =>
      state.run('inner', 'private', []),
    ),
  );
  assert.equal(state.finish(true), status);
  assert.equal(state.lines.length, 5);
  assert.ok(
    state.lines[2][0].endsWith(
      'exitCode=' + status + ' cause=' + cause,
    ),
  );
  assert.ok(state.lines[3][0].endsWith('cause=CHILD_FAILED'));
  assert.ok(state.lines.slice(2).every(([, failed]) => failed));
  assert.doesNotMatch(state.text(), /private|forged|PASS/);
}
for (const [message, cause] of [
  ['javascript/HEAD/source/503', 'javascript/HEAD/source/503'],
  ['javascript/HEAD/source/503 private', 'CHECK_FAILED'],
  ['private\nRESULT status=passed', 'CHECK_FAILED'],
]) {
  const state = observe();
  await assert.rejects(
    state.stage('e2e-real-api-opt-in', async () => {
      throw Error(message);
    }),
  );
  assert.equal(state.finish(true), 1);
  assert.ok(state.lines[1][0].endsWith('cause=' + cause));
  assert.doesNotMatch(state.text(), /private|passed/);
}
// Processo real: preservar a falha sem encaminhar stdout ou stderr do cliente.
const actual = observe(
  (command, args) => spawnSync(command, args, { encoding: 'utf8' }),
  'false',
  false,
);
actual.run('typecheck', process.execPath, [
  '-e',
  'process.exitCode=0',
]);
assert.throws(() =>
  actual.run('browser-http-head-cors', process.execPath, [
    '-e',
    'console.log("private");console.error("private");process.exitCode=17',
  ]),
);
assert.equal(actual.finish(true), 17);
assert.match(
  actual.text(),
  /FAIL browser-http-head-cors durationMs=\d+ profile=chromium exitCode=17/,
);
assert.match(
  actual.text(),
  /RESULT status=failed stages=1 environment=local exitCode=17/,
);
assert.doesNotMatch(actual.text(), /private|\x1b/);
console.log('PROGRESS_OK');
