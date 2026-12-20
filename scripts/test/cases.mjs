/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { sourceBytes } from '../site/home-assets.mjs';

import { cargoReport, integrationCases, processPhases } from './cargo-cases.mjs';
import { distributionCases, nativeProfiles as rust } from './distribution-cases.mjs';

const profiles = ['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py));
let parser;

const outcomes = new Map([
  ['failure', 'FAIL'], ['cancelled', 'CANCEL'], ['timed_out', 'TIMEOUT'], ['skipped', 'SKIP'],
]);

/** Só confirmar a instalação com os três perfis e o fecho do tarball na etapa correspondente. */
function installation(rows, steps, test, exit, packages) {
  const matches = steps.filter(step => step?.name === 'Verify installed npm package');
  if (!matches.length) return;
  const step = matches[0];
  const incomplete = { result: 'INCOMPLETE' };
  if (matches.length !== 1 || step.status !== 'completed' || steps.indexOf(step) <= steps.indexOf(test))
    return incomplete;
  const result = outcomes.get(step.conclusion);
  if (result) return { result };
  if (step.conclusion !== 'success' || exit !== 0) return incomplete;

  const lines = rows.map(line => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z /u.test(line) ? line.slice(29) : '');
  const marker = '##[group]Run npm run npm:verify';
  const start = lines.indexOf(marker);
  const end = lines.findIndex(line => line.startsWith('RESULT '));
  if (end < 0 || start <= end || start !== lines.lastIndexOf(marker)) return incomplete;
  const proof = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('##[group]Run ') || line === 'Post job cleanup.') break;
    if (line.startsWith('DSLENS_INSTALLED_OK') || line.startsWith('npm verify ok')) proof.push(line);
  }
  if (proof.length !== 4) return incomplete;
  const counts = /^DSLENS_INSTALLED_OK node ([1-9]\d{0,3} [1-9]\d{0,3}) typescript plugin-esm$/u.exec(proof[0]);
  if (!counts || proof[1] !== 'DSLENS_INSTALLED_OK browser ' + counts[1] + ' typescript plugin-esm' ||
    proof[2] !== 'DSLENS_INSTALLED_OK worker ' + counts[1] + ' typescript plugin-esm') return incomplete;
  const archive = /^npm verify ok jeancarloem-dslens-(\d{1,9}\.\d{1,9}\.\d{1,9})\.tgz ([1-9]\d{0,5}) sha512-([A-Za-z0-9+/]{86}==)$/u.exec(proof[3]);
  if (!archive || Buffer.from(archive[3], 'base64').toString('base64') !== archive[3]) return incomplete;
  packages.add(proof[3]);
  return { result: 'PASS', version: archive[1], files: Number(archive[2]) };
}

/** Extrair só o protocolo do executor e interpretar com o mesmo leitor da página de registros. */
async function summary(rows, revision, conclusion) {
  const openings = rows.filter(line => line.slice(29).startsWith('RUN '));
  const endings = rows.filter(line => line.slice(29).startsWith('RESULT '));
  const interrupted = conclusion === 'cancelled' || conclusion === 'timed_out';
  if (openings.length !== 1 || endings.length > 1 || (!interrupted && !endings.length)) throw Error('TESTS_LOG');
  const first = rows.indexOf(openings[0]);
  // Sem RESULT, ler só o bloco anterior à interrupção do Actions. O leitor valida cada linha.
  const end = endings.length ? rows.indexOf(endings[0]) + 1 :
    rows.findIndex((line, i) => i > first && line.slice(29).startsWith('##['));
  const block = rows.slice(first, end < 0 ? rows.length : end).join('\n');
  // O módulo é compilado do arquivo fixo do repositório. O log entra apenas como texto.
  parser ??= sourceBytes('site/src/assets/suite.ts')
    .then(bytes => import('data:text/javascript;base64,' + bytes.toString('base64')));
  const run = (await parser).readRun(block);
  if (run.revision !== revision || run.tree !== 'clean' || run.browser !== 'frameworks' || run.api !== 'offline' ||
    (run.result ? run.result.environment !== 'ci' : !run.stages.size)) throw Error('TESTS_LOG');
  const evidence = { execution: run.id, stages: [...run.stages.values()] };
  // Não usar a saída de um teste interrompido como prova da instalação.
  if (interrupted) return run.result ? { ...evidence, recordedExit: run.result.exit } : evidence;
  if (!run.result || (run.result.exit === 0) !== (conclusion === 'success')) throw Error('TESTS_LOG');
  return { ...evidence, exit: run.result.exit };
}

/** Selecionar os jobs da primeira tentativa confirmada, sem aceitar identificadores do navegador. */
export async function readCases(page, id, revision, read) {
  if (!Array.isArray(page?.jobs) || page.total_count !== page.jobs.length || page.jobs.length > 10)
    throw Error('TESTS_JOBS');
  const ids = new Set();
  const jobs = new Map();
  for (const job of page.jobs) {
    if (!Number.isSafeInteger(job?.id) || job.id < 1 || ids.has(job.id) || job.run_id !== id ||
      job.run_attempt !== 1 || job.head_sha !== revision) throw Error('TESTS_JOBS');
    ids.add(job.id);
    if (!profiles.includes(job.name) && !rust.includes(job.name)) throw Error('TESTS_JOBS');
    if (jobs.has(job.name) || !Array.isArray(job.steps)) throw Error('TESTS_JOBS');
    jobs.set(job.name, job);
  }
  if (!profiles.every(name => jobs.has(name))) throw Error('TESTS_JOBS');
  // Comparar apenas fechos canônicos desta leitura, sem enviar os hashes ao navegador.
  const packages = new Set();
  const reports = await Promise.all(profiles.map(async name => {
    const job = jobs.get(name);
    const tests = job.steps.filter(step => step?.name === 'Test');
    const report = { id: job.id, name };
    if (job.status !== 'completed' || tests.length !== 1 || tests[0].status !== 'completed') return report;
    const outcome = tests[0].conclusion;
    if (outcome === 'cancelled' || outcome === 'timed_out') report.interruption = outcomes.get(outcome);
    else if (!['success', 'failure'].includes(outcome)) {
      const skipped = installation([], job.steps, tests[0], undefined, packages);
      if (skipped) report.installation = skipped;
      return report;
    }
    let rows = [];
    try {
      const stdout = await read(job.id);
      if (typeof stdout !== 'string' || stdout.length > 262144) throw Error('TESTS_LOG');
      rows = stdout.split(/\r?\n/u);
      Object.assign(report, await summary(rows, revision, tests[0].conclusion));
    } catch {
      // A falha da instalação continua visível mesmo se o registro expirar.
    }
    const installed = installation(rows, job.steps, tests[0], report.exit, packages);
    if (installed) report.installation = installed;
    return report;
  }));

  const verified = reports.filter(item => item.installation?.result === 'PASS');
  const comparison = packages.size > 1 ? 'DIFFERENT' : verified.length === profiles.length ? 'IDENTICAL' : 'INCOMPLETE';
  for (const item of verified) item.installation.comparison = comparison;

  // A leitura dos quatro registros de npm test termina antes dos lotes de até três perfis nativos.
  for (let i = 0; i < rust.length; i += 3) {
    const ready = rust.slice(i, i + 3).filter(name => jobs.get(name)?.status === 'completed');
    reports.push(...await Promise.all(ready.map(async name => {
      const job = jobs.get(name);
      const report = { id: job.id, name };
      try {
        report.integrations = integrationCases(job.steps, job.conclusion);
        if (job.conclusion === 'cancelled' || job.conclusion === 'timed_out')
          report.nativeInterruption = outcomes.get(job.conclusion);
      } catch {
        // A ausência de tempos válidos não invalida a saída do libtest.
      }
      let stdout;
      try {
        stdout = await read(job.id);
        Object.assign(report, cargoReport(stdout, job.steps));
      } catch {
        // Manter as etapas verificadas mesmo sem acesso ao registro.
      }
      const adapter = report.integrations?.[4];
      if (adapter && !['SKIP', 'PENDING'].includes(adapter.result)) {
        try {
          adapter.phases = processPhases(stdout, adapter.result);
        } catch {
          // Preservar o resultado do Actions em registros antigos, ausentes ou inválidos.
        }
      }
      if (job.conclusion === 'success' && report.integrations?.every(step => step.result === 'PASS') &&
        !report.cargoInterruption && !report.cargo?.some(test => test.result === 'FAIL')) {
        try {
          report.distribution = distributionCases(stdout, name);
        } catch {
          // Um log incompleto não apaga os casos Cargo nem comprova a distribuição.
        }
      }
      return report;
    })));
  }
  return reports;
}
