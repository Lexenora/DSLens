/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import boundary from '../.ia.rules/core/runtime/scripts/repository-boundary.js';

/** Leitura única antes do build. Falha de leitura não pode produzir prova de árvore limpa. */
export function gitSnapshot() {
  try {
    if (Object.keys(process.env).some(key => /^GIT_(?:DIR|COMMON_DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY)$/i.test(key)))
      return null;
    const root = fileURLToPath(new URL('../', import.meta.url));
    const args = ['--no-optional-locks', 'status', '--porcelain=v2', '--branch',
      '--untracked-files=normal', '--no-renames', '--ignore-submodules=none'];
    const cwd = boundary.assertRepositoryGit(root, args);
    if (cwd !== process.cwd()) return null;
    const status = spawnSync('git', args, {
      cwd, encoding: 'utf8', windowsHide: true, timeout: 10000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return status.status === 0 && !status.error && !status.signal ? status.stdout : null;
  } catch {
    return null;
  }
}
