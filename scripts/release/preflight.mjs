/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { packageFilename } from './npm-archive.mjs';

/** O script release:dry-run usa um subcomando. Outras entradas aceitam a opção. */
export function isReleaseDryRun(args) {
  return args[0] === 'dry-run' || args.includes('--dry-run');
}

/** Aceitar somente uma revisão identificada de dev, sem divulgar paths ou o conteúdo do status. */
export function checkReleaseInputs(status, pkg, dist, lock) {
  const lines = (status ?? '').split(/\r?\n/u);
  if (!/^# branch\.oid [a-f0-9]{40}(?:[a-f0-9]{24})?$/u.test(lines[0]) ||
      lines.slice(2).some(row => /^# branch\.(?:head|oid) /u.test(row)))
    throw Error('RELEASE_GIT_INDETERMINADO');
  if (lines[1] !== '# branch.head dev') throw Error('RELEASE_BRANCH_DEV');
  if (lines.slice(2).some(row => row && !row.startsWith('# '))) throw Error('RELEASE_ARVORE_SUJA');

  packageFilename(pkg);
  if (dist?.private || [dist, lock, lock?.packages?.['']].some(item =>
    item?.name !== pkg.name || item?.version !== pkg.version))
    throw Error('RELEASE_PACOTE_DIVERGENTE');
}
