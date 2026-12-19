/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { sourceBytes } from '../site/home-assets.mjs';

import { cargoCases, integrationCases } from './cargo-cases.mjs';

const rust = ['ubuntu-latest', 'ubuntu-24.04-arm', 'windows-latest', 'windows-11-arm', 'macos-latest', 'macos-26-intel']
  .map(os => 'Rust / ' + os);
const profiles = ['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py));
let parser;

/** Extrair só o protocolo do executor e interpretar com o mesmo leitor da página de registros. */
async function summary(stdout, revision, conclusion) {
  if (typeof stdout !== 'string' || stdout.length > 262144) throw Error('TESTS_LOG');
  const rows = stdout.split(/\r?\n/u);
  const openings = rows.filter(line => line.slice(29).startsWith('RUN '));
  const endings = rows.filter(line => line.slice(29).startsWith('RESULT '));
  if (openings.length !== 1 || endings.length !== 1) throw Error('TESTS_LOG');
  const block = rows.slice(rows.indexOf(openings[0]), rows.indexOf(endings[0]) + 1).join('\n');
  // O módulo é compilado do arquivo fixo do repositório. O log entra apenas como texto.
  parser ??= sourceBytes('site/src/assets/suite.ts')
    .then(bytes => import('data:text/javascript;base64,' + bytes.toString('base64')));
  const run = (await parser).readRun(block);
  if (!run.result || run.result.environment !== 'ci' || run.revision !== revision || run.tree !== 'clean' ||
    run.browser !== 'frameworks' || run.api !== 'offline' || (run.result.exit === 0) !== (conclusion === 'success'))
    throw Error('TESTS_LOG');
  return { execution: run.id, exit: run.result.exit, stages: [...run.stages.values()] };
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
  const reports = await Promise.all(profiles.map(async name => {
    const job = jobs.get(name);
    const tests = job.steps.filter(step => step?.name === 'Test');
    if (job.status !== 'completed' || tests.length !== 1 || tests[0].status !== 'completed' ||
      !['success', 'failure'].includes(tests[0].conclusion)) return { id: job.id, name };
    try {
      return { id: job.id, name, ...await summary(await read(job.id), revision, tests[0].conclusion) };
    } catch {
      return { id: job.id, name };
    }
  }));

  // A leitura dos quatro registros de npm test termina antes dos lotes de até três perfis nativos.
  for (let i = 0; i < rust.length; i += 3) {
    const ready = rust.slice(i, i + 3).filter(name => jobs.get(name)?.status === 'completed');
    reports.push(...await Promise.all(ready.map(async name => {
      const job = jobs.get(name);
      const report = { id: job.id, name };
      try {
        report.integrations = integrationCases(job.steps);
      } catch {
        // A ausência de tempos válidos não invalida a saída do libtest.
      }
      try {
        report.cargo = cargoCases(await read(job.id), job.steps);
      } catch {
        // Manter as etapas verificadas mesmo sem acesso ao registro.
      }
      return report;
    })));
  }
  return reports;
}
