/*! Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF de distribuição
 * Fonte: .ia.rules/hooks/publish.ts | Adaptador local do contrato CT-6 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { assertRepositoryTarget, resolveRepositoryBoundary } from '../core/runtime/scripts/repository-boundary.js';

interface PublishContext {
  readonly operation: string;
  readonly rootDir: string;
  readonly args: readonly string[];
}

/** Encaminha somente Pages. O retorno registra despacho ou simulação, nunca disponibilidade. */
function execute({ operation, rootDir, args }: PublishContext) {
  const started = Date.now();
  const dryRun = args.length === 1 && args[0] === '--dry-run';
  // Um erro de digitação em --dry-run jamais deve iniciar publicação.
  if (operation !== 'publish' || (!dryRun && args.length)) throw new Error('PAGES_ARGUMENTO_INVALIDO');
  if (resolve(__dirname, '../..') !== rootDir) throw new Error('PAGES_RAIZ_INVALIDA');
  const boundary = resolveRepositoryBoundary(rootDir);
  const flow = assertRepositoryTarget(boundary, 'scripts/publish/flow.mjs');
  for (const path of ['site/dist', 'package/dslens', 'package/dslens/dist', '.runtime']) {
    assertRepositoryTarget(boundary, path);
  }
  const result = spawnSync(process.execPath, [flow, 'pages', ...args], {
    cwd: rootDir, stdio: 'inherit', windowsHide: true, timeout: 300_000,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('PAGES_FALHOU:' + (result.status ?? result.signal));
  const finished = Date.now();
  return {
    contract: 'CT-6', hook: 'publish', phase: 'main', status: 'succeeded', code: 0,
    changed: !dryRun, artifacts: ['site/dist'], diagnostics: [], metrics: {},
    state: { target: 'pages', dispatched: !dryRun },
    startedAt: new Date(started).toISOString(), finishedAt: new Date(finished).toISOString(),
    durationMs: finished - started,
  };
}

export = execute;
