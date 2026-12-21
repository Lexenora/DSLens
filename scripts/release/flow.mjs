/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { gitSnapshot } from '../git-status.mjs';
import { checkReleaseInputs, isReleaseDryRun } from './preflight.mjs';
import assert from 'node:assert/strict';
import { checkArchive, packageFilename } from './npm-archive.mjs';
import { installedAssets, stageAssets } from './plugin-assets.mjs';
import { validatePluginManifest } from '../manifests/plugin.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import process from 'node:process';

const command = process.argv[2] ?? 'check';
const dryRun = isReleaseDryRun(process.argv.slice(2));
const confirm = process.argv.includes('--confirm-publish');

const tasks = {
  check: releaseCheck,
  prepare: releasePrepare,
  build: releaseAssembly,
  assemble: assembleInputs,
  pack: releasePack,
  test: releaseTest,
  'dry-run': releaseDryRun,
  create: releaseCreate,
  publish: releasePublish,
  verify: releaseVerify,
  'npm-publish': npmPublish,
  'npm-verify': npmVerify,
  'distribution-map': distributionMap,
};

if (!tasks[command]) throw new Error(`comando desconhecido: ${command}`);
await tasks[command]();

async function releaseCheck() {
  const status = gitSnapshot();
  if (!status) throw Error('RELEASE_GIT_INDETERMINADO');
  const root = boundaryApi.resolveRepositoryBoundary(process.cwd());
  const json = async path => JSON.parse(await readFile(
    boundaryApi.assertRepositoryTarget(root, path, { allowHardlink: true }), 'utf8',
  ));
  checkReleaseInputs(status, await json('package.json'), await json('package/dslens/package.json'),
    await json('package-lock.json'));
  console.log('release check ok');
}

async function releasePrepare() {
  await releaseCheck();
  await runNpm('manifests:validate');
  console.log('release prepare ok');
}

async function releaseBuild() {
  await runNpm('build:dslens');
  await runNpm('manifests:generate');
  await runNpm('site:build');
  const map = await distributionMap(false);
  console.log('release build ok');
  return map;
}

async function releaseAssembly() {
  const { assemble, json } = await import('./assembly.mjs');
  const { version } = json('package.json');
  const result = await assemble(version, releaseBuild);
  console.log('DSLENS_ASSEMBLY_OK', result.version, result.commit, result.folder, result.files.size);
}

/** Usa as notas e a documentação oficiais no índice do produto antes de fixar os hashes. */
async function assembleInputs() {
  const { collect, git, json, stage } = await import('./assembly.mjs');
  const release = JSON.parse(readFileSync(0, 'utf8'));
  const { commit, version, plan, notes, documentation } = release;
  assert.equal(commit, git('rev-parse', 'HEAD'));
  assert.equal(version, json('package.json').version);
  const folder = '.ia.rules/cache/assembly/' + commit;
  const map = await releaseBuild();
  await releasePack();
  const files = collect(release, documentation, json('package.json'), notes, map);
  files.delete('release-note.txt');
  files.delete('documentation-v' + version + '.pkzip');
  assert.deepEqual([...files.keys()].sort(), plan.files.map(item => item.name).sort());
  for (const item of plan.files) assert.equal(item.source, folder + '/' + item.name);
  assert.equal(git('rev-parse', 'HEAD'), commit);
  assert.equal(git('status', '--porcelain'), '', 'O build alterou a revisão');
  stage(folder, files);
}

/** Guarda o tarball e os arquivos para navegador da mesma instalação limpa. */
async function releasePack() {
  const { archive, bytes, assets } = await npmVerify();
  const boundary = boundaryApi.resolveRepositoryBoundary(process.cwd());
  const path = '.ia.rules/cache/package/' + archive.filename;
  const file = boundaryApi.assertRepositoryTarget(boundary, path);
  const browser = await stageAssets(boundary, '.ia.rules/cache/package', bytes, assets);
  boundaryApi.replaceRepositoryFile(boundary, path, bytes);
  assert.ok(bytes.equals(await readFile(file)), 'tarball divergente no cache');
  console.log('browser assets ok files=' + assets.size + ' path=' + browser);
  console.log('release pack ok files=' + archive.files.length + ' tarball=' + path);
  return file;
}

async function releaseTest() {
  await runNpm('test');
  await npmVerify();
  console.log('release test ok');
}

async function releaseDryRun() {
  await runNpm('test');
  await releaseAssembly();
  console.log('release dry-run ok published=false');
}

async function releaseCreate() {
  if (dryRun) return releaseDryRun();
  if (!confirm) throw new Error('PUBLICACAO BLOQUEADA: use --confirm-publish');
  throw new Error('criacao remota deve usar fluxo autorizado especifico');
}

async function releasePublish() {
  if (dryRun) return releaseDryRun();
  if (!confirm) throw new Error('PUBLICACAO BLOQUEADA: use --confirm-publish');
  throw new Error('publicacao remota deve usar fluxo autorizado especifico');
}

async function releaseVerify() {
  await releaseCheck();
  await runNpm('manifests:validate');
  await runNpm('site:build');
  console.log('release verify ok');
}

async function npmPublish() {
  if (dryRun) return releasePack();
  if (!confirm) throw new Error('PUBLICACAO NPM BLOQUEADA: use --confirm-publish');
  throw new Error('npm publish real nao executado por este wrapper sem rotina dedicada');
}

async function npmVerify() {
  const { resolveRepositoryBoundary, assertRepositoryTarget } = boundaryApi;
  const boundary = resolveRepositoryBoundary(process.cwd());
  const runtime = assertRepositoryTarget(boundary, '.runtime');
  for (const path of ['package/dslens', 'package/dslens/dist', 'package/dslens/src']) {
    assertRepositoryTarget(boundary, path);
  }
  await runNpm('build:dslens');
  await mkdir(runtime, { recursive: true });
  const directory = await mkdtemp(join(runtime, 'dslens-install-'));
  try {
    const pkg = JSON.parse(await readFile('package.json', 'utf8'));
    const contract = JSON.parse(await readFile(assertRepositoryTarget(boundary, 'manifests/dslens.json'), 'utf8'));
    const record = await validatePluginManifest(contract);
    const pack = ['pack', './package/dslens', '--offline', '--ignore-scripts', '--json'];
    const filename = packageFilename(pkg);
    const checked = () => assertRepositoryTarget(boundary, join(directory, filename));
    const preview = JSON.parse(runNpmRaw([...pack, '--dry-run'], true).stdout);
    const packed = JSON.parse(runNpmRaw([...pack, '--pack-destination', relative(process.cwd(), directory)], true).stdout);
    const bytes = await readFile(checked());
    const archive = checkArchive(pkg, preview, packed, bytes);
    await writeFile(join(directory, 'package.json'), '{"type":"module","private":true}\n');
    for (const file of ['npm-installed.mjs', 'head-http.mjs']) {
      await copyFile('tests/conformance/' + file, join(directory, file));
    }
    runNpmRaw(['install', './' + archive.filename, '--offline', '--ignore-scripts',
      '--no-audit', '--no-fund', '--no-package-lock'], false, directory);
    const dist = join(directory, 'node_modules', '@jeancarloem', 'dslens', 'dist');
    const assets = await installedAssets(dist, record, archive);
    for (const condition of ['node', 'browser', 'worker']) {
      run(process.execPath, ['--conditions=' + condition, 'npm-installed.mjs', pkg.version, condition],
        false, directory);
    }
    run(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
      '--target', 'ES2021', '--module', 'NodeNext', 'consumer.mts'], false, directory);
    assert.ok(bytes.equals(await readFile(checked())), 'tarball alterado após a instalação');
    console.log('npm verify ok', archive.filename, archive.files.length, archive.integrity);
    return { archive, bytes, assets };
  } finally {
    await rm(assertRepositoryTarget(boundary, directory), { recursive: true, force: true });
  }
}

async function distributionMap(write = !dryRun) {
  const { distributionFiles } = await import('./distribution.mjs');
  const root = boundaryApi.resolveRepositoryBoundary(process.cwd());
  const pkg = JSON.parse(await readFile(boundaryApi.assertRepositoryTarget(root, 'package.json'), 'utf8'));
  boundaryApi.assertRepositoryTarget(root, 'package/dslens');
  const preview = JSON.parse(runNpmRaw(
    ['pack', './package/dslens', '--offline', '--ignore-scripts', '--json', '--dry-run'], true,
  ).stdout);
  const files = await distributionFiles(pkg, preview);
  const map = {
    schemaVersion: 1,
    version: pkg.version,
    generatedBy: 'scripts/release/flow.mjs distribution-map',
    destinations: ['npm-package', 'release-asset', 'offline-demo', 'github-pages'],
    files,
  };
  if (!write) {
    console.log(`distribution map ok files=${files.length} dry-run=true written=false`);
    return map;
  }
  const path = `.ia.rules/distribution/distribution-map-${pkg.version}.json`;
  boundaryApi.assertRepositoryTarget(root, path);
  boundaryApi.replaceRepositoryFile(root, path, JSON.stringify(map, null, 2) + '\n');
  console.log(`distribution map ok files=${files.length}`);
}

async function runNpm(script) {
  runNpmRaw(['run', script], false);
}

function runNpmRaw(args, capture, cwd = process.cwd()) {
  if (process.platform !== 'win32') return run('npm', args, capture, cwd);
  return run('cmd.exe', ['/d', '/s', '/c', 'npm.cmd', ...args], capture, cwd);
}

function run(commandName, args, capture, cwd = process.cwd()) {
  const result = spawnSync(commandName, args, {
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
    cwd,
  });
  if (result.status !== 0)
    throw new Error(
      `${commandName} ${args.join(' ')} falhou\n${result.error?.message ?? ''}${result.stdout ?? ''}${result.stderr ?? ''}`,
    );
  return result;
}
