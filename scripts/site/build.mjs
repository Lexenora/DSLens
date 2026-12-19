/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import { loadHistory, writePortal } from './portal.mjs';

const { assertRepositoryTarget, resolveRepositoryBoundary } = boundaryApi;
const boundary = resolveRepositoryBoundary(process.cwd());
const target = path => assertRepositoryTarget(boundary, path);
const dist = target('site/dist');
const cache = target('.runtime');

/** Recusa links e repositórios aninhados antes de copiar ou substituir uma árvore. */
async function inspect(path) {
  const info = await lstat(path);
  if (info.isSymbolicLink() || await realpath(path) !== target(path)) throw Error('SITE_LINK');
  if (info.isFile()) return;
  if (!info.isDirectory()) throw Error('SITE_ARQUIVO');
  for (const name of await readdir(path)) {
    if (name.toLowerCase() === '.git') throw Error('SITE_REPOSITORIO');
    await inspect(join(path, name));
  }
}

/** Monta a saída completa antes da troca, preservando o site anterior se houver falha. */
async function build() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--published')) throw Error('SITE_MODO');
  const data = loadHistory(args[0] === '--published');
  const sources = [
    ['site/src/index.html', 'index.html'],
    ['site/src/assets', 'assets'],
    ['demo/shared/demo-core.js', 'assets/demo-core.js'],
    ['package/dslens/dist/javascript/browser.min.js', 'assets/dslens.browser.min.js'],
    ['manifests', 'manifests'],
  ];
  await mkdir(cache, { recursive: true });
  if (await realpath(cache) !== cache || await realpath('site') !== target('site')) throw Error('SITE_RAIZ');
  for (const [source] of sources) await inspect(target(source));
  const exists = await lstat(dist).then(() => true, error => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  if (exists) await inspect(dist);
  const temp = await mkdtemp(join(cache, 'site-'));
  const previous = join(temp, 'previous');
  const next = join(temp, 'next');
  let preserve = false;
  try {
    await mkdir(next);
    for (const [source, name] of sources) await cp(source, join(next, name), { recursive: true });
    await writePortal(join(next, 'docs'), data);
    const html = await readFile(join(next, 'index.html'), 'utf8');
    for (const expected of ['Content-Security-Policy', './assets/site.js',
      './manifests/components/index.json', './docs/index.html'])
      if (!html.includes(expected)) throw Error('SITE_REFERENCIA');
    await readFile(join(next, 'assets/portal.css'));
    if (exists) await rename(dist, previous);
    try {
      await rename(next, dist);
    } catch (error) {
      if (exists) {
        preserve = true;
        await rename(previous, dist);
        preserve = false;
      }
      throw error;
    }
  } finally {
    if (!preserve) await rm(target(temp), { recursive: true, force: true });
  }
  console.log('site build ok output=site/dist portal=' + data.mode + ' latest=' + data.latest);
}

await build();
