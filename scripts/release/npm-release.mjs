/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import { packageFilename } from './npm-archive.mjs';
import { candidate, publishOnce, registry } from './npm-registry.mjs';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const ci = args.has('--ci') || Boolean(process.env.CI);
if (args.has('--help')) {
  console.log('Uso: node scripts/release/npm-release.mjs [--dry-run] [--ci]');
  process.exit(0);
}
for (const arg of args) {
  if (!['--dry-run', '--ci'].includes(arg)) {
    console.error('Parâmetro desconhecido');
    process.exit(2);
  }
}

const env = { ...process.env };
const token = env.NODE_AUTH_TOKEN || env.NPM_TOKEN;
for (const key of ['NODE_AUTH_TOKEN', 'NPM_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN',
  'ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_URL']) delete env[key];

/** Usa argumentos fixos e reserva autenticação e OIDC ao envio do tarball. */
function npm(argv, mode = 'prepare') {
  const win = process.platform === 'win32';
  const send = mode === 'publish';
  const visible = mode === 'login' || mode === 'test';
  const result = spawnSync(win ? process.env.ComSpec ?? 'cmd.exe' : 'npm',
    win ? ['/d', '/s', '/c', 'npm.cmd', ...argv] : argv, {
      env: send && ci ? {
        ...env, NODE_AUTH_TOKEN: token,
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
        ACTIONS_ID_TOKEN_REQUEST_URL: process.env.ACTIONS_ID_TOKEN_REQUEST_URL,
      } : env,
      encoding: 'utf8', stdio: visible ? 'inherit' : 'pipe', windowsHide: true,
      timeout: mode === 'test' ? 900000 : 300000,
    });
  if (mode === 'identity') return result.status === 0;
  if (result.status !== 0) {
    if (send) throw Error('PUBLICAÇÃO NPM BLOQUEADA. Em 401 ou 403, confira o escopo @jeancarloem, as permissões do token de automação e o segredo NPM_TOKEN. Para o primeiro acesso local use npm login --auth-type=web com PKI/2FA.');
    throw Error('NPM_COMANDO_FALHOU ' + mode);
  }
  return result.stdout;
}

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const filename = packageFilename(pkg);
const tag = ci ? process.env.GITHUB_REF_NAME : 'v' + pkg.version;
if (tag !== 'v' + pkg.version) throw Error('NPM_TAG_DIVERGENTE');
if (ci && !dryRun && (process.env.GITHUB_ACTIONS !== 'true' ||
    process.env.GITHUB_REPOSITORY !== 'Lexenora/DSLens' ||
    !['release', 'workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME)))
  throw Error('NPM_EVENTO_INVALIDO');
const boundary = boundaryApi.resolveRepositoryBoundary(process.cwd());
const path = '.ia.rules/cache/package/' + filename;
const readPackage = () => readFile(boundaryApi.assertRepositoryTarget(boundary, path));

npm(['test'], 'test');
const report = npm(['run', 'release:pack']);
const bytes = await readPackage();
const item = candidate(pkg, bytes, tag);
const proofs = report.split(/\r?\n/u).filter(line => line.startsWith('npm verify ok '));
if (proofs.length !== 1 || !proofs[0].startsWith('npm verify ok ' + filename + ' ') ||
    !proofs[0].endsWith(' ' + item.integrity)) throw Error('NPM_PACOTE_DIVERGENTE');
if (dryRun) {
  console.log('RESULT status=passed mode=dry-run publish=false');
} else {
  const status = await publishOnce(item, async () => {
    if (ci && !token) throw Error('NPM_TOKEN não foi disponibilizado ao workflow');
    if (!ci && !npm(['whoami', '--registry', registry], 'identity')) {
      console.log('Autenticação npm inicial pelo navegador com PKI/2FA.');
      npm(['login', '--auth-type=web', '--registry', registry], 'login');
    }
    if (!bytes.equals(await readPackage())) throw Error('NPM_PACOTE_DIVERGENTE');
    npm(['publish', './' + path, '--registry', registry, '--access', 'public',
      '--ignore-scripts', ...(ci ? ['--provenance'] : [])], 'publish');
  });
  console.log('RESULT status=passed mode=publish registry=' + status);
}
