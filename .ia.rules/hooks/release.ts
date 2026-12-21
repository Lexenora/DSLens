/*! Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/
 * Fonte: .ia.rules/hooks/release.ts | RCF de validação e portal */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertRepositoryTarget, resolveRepositoryBoundary } from '../core/runtime/scripts/repository-boundary.js';

interface Context {
  readonly event: string;
  readonly payload: { readonly version: string; readonly commit: string; readonly directory?: string };
}

/** Vincula o pacote à revisão do evento. Uma exceção interrompe a cadeia oficial. */
function run({ event, payload }: Context, phase: 'prepare' | 'verify') {
  const root = resolve(__dirname, '../..');
  if (process.cwd() !== root || event !== phase) throw new Error('DSLENS_RELEASE_CONTEXTO');
  const boundary = resolveRepositoryBoundary(root);
  const file = (name: string) => assertRepositoryTarget(boundary, name);
  const { version } = JSON.parse(readFileSync(file('package.json'), 'utf8'));
  if (!version || version !== payload.version) throw new Error('DSLENS_RELEASE_VERSAO');
  const head = spawnSync('git', ['rev-parse', 'HEAD'], {
    cwd: root, windowsHide: true, timeout: 15000, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (head.error || head.signal || head.status !== 0 ||
      !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/u.test(head.stdout.trim()) ||
      head.stdout.trim() !== payload.commit) throw new Error('DSLENS_RELEASE_REVISAO');

  const task = phase === 'prepare' ? 'prepare' : 'pack';
  const result = spawnSync(process.execPath, [file('scripts/release/flow.mjs'), task], {
    cwd: root, windowsHide: true, timeout: 300000, stdio: 'ignore',
  });
  if (result.error || result.signal || result.status !== 0)
    throw new Error('DSLENS_RELEASE_FALHOU_' + task);
  return { task, version, commit: payload.commit, changed: task === 'pack' };
}

function prepare(context: Context) { return run(context, 'prepare'); }
/** O orquestrador entrega o manifesto já montado, inclusive ao retomar no runner. */
function verify(context: Context) {
  if (!context.payload.directory) return run(context, 'verify');
  return invoke(context, 'github', 'verify');
}

/** Só os programas fixos do produto recebem o payload, sem interpolação em shell. */
function invoke({ event, payload }: Context, script: 'consumer' | 'flow' | 'github', phase: string) {
  const root = resolve(__dirname, '../..');
  if (process.cwd() !== root || event !== phase) throw new Error('DSLENS_RELEASE_CONTEXTO');
  const entry = assertRepositoryTarget(resolveRepositoryBoundary(root), 'scripts/release/' + script + '.mjs');
  const project = phase === 'projectVersion';
  const result = spawnSync(process.execPath, [entry, phase], {
    input: JSON.stringify(payload), cwd: root, encoding: 'utf8', windowsHide: true,
    timeout: phase === 'assemble' ? 840000 : 300000,
    stdio: ['pipe', project ? 'pipe' : 'ignore', 'ignore'],
  });
  if (result.error || result.signal || result.status !== 0)
    throw new Error('DSLENS_RELEASE_FALHOU_' + phase);
  return project ? JSON.parse(result.stdout) : { task: phase, version: payload.version };
}

exports.prepare = prepare;
exports.verify = verify;
exports.projectVersion = (context: Context) => invoke(context, 'consumer', 'projectVersion');
exports.prepareVersion = (context: Context) => invoke(context, 'consumer', 'prepareVersion');
exports.assemble = (context: Context) => invoke(context, 'flow', 'assemble');
