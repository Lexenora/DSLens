/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import process from 'node:process';

const command = process.argv[2] ?? 'check';
const dryRun = process.argv.includes('--dry-run');
const confirm = process.argv.includes('--confirm-publish');

const tasks = {
  check: releaseCheck,
  prepare: releasePrepare,
  build: releaseBuild,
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
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  if (pkg.private) throw new Error('pacote privado nao pode publicar');
  if (pkg.name !== '@jeancarloem/dslens')
    throw new Error(`nome npm invalido: ${pkg.name}`);
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(pkg.version))
    throw new Error(`versao invalida: ${pkg.version}`);
  const status = run('git', ['status', '--short', '--branch'], true);
  if (!status.stdout.startsWith('## dev'))
    throw new Error('release deve partir da branch dev');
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
  await distributionMap();
  console.log('release build ok');
}

async function releasePack() {
  await runNpm('build:dslens');
  await rm('.ia.rules/cache/package', { recursive: true, force: true });
  await mkdir('.ia.rules/cache/package', { recursive: true });
  const result = runNpmRaw(
    ['pack', './package/dslens', '--pack-destination', '.ia.rules/cache/package', '--json'],
    true,
  );
  const parsed = JSON.parse(result.stdout);
  const files = parsed[0]?.files?.map((item) => item.path) ?? [];
  for (const blocked of ['.github/', '.ia.rules/', 'scripts/', 'tests/'])
    if (files.some((file) => file.startsWith(blocked)))
      throw new Error(`tarball contem item interno: ${blocked}`);
  const filename = parsed[0]?.filename;
  if (!filename) throw new Error('npm pack nao retornou filename');
  console.log(`release pack ok files=${files.length} tarball=.ia.rules/cache/package/${filename}`);
  return resolve('.ia.rules/cache/package', filename);
}

async function releaseTest() {
  await runNpm('test');
  await npmVerify();
  console.log('release test ok');
}

async function releaseDryRun() {
  await releasePrepare();
  await releaseBuild();
  await releasePack();
  await releaseTest();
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
    const pack = ['pack', './package/dslens', '--offline', '--ignore-scripts', '--json'];
    const [preview] = JSON.parse(runNpmRaw([...pack, '--dry-run'], true).stdout);
    const [archive] = JSON.parse(runNpmRaw([...pack, '--pack-destination', relative(process.cwd(), directory)], true).stdout);
    assert.equal(pkg.name, '@jeancarloem/dslens');
    assert.match(pkg.version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);
    assert.equal(archive.name, '@jeancarloem/dslens');
    assert.equal(archive.version, pkg.version);
    assert.equal(archive.filename, 'jeancarloem-dslens-' + pkg.version + '.tgz');
    assert.deepEqual(archive.files, preview.files);
    const readmes = new Set(['README.md', 'docs/i18n/en-US/README.md', 'docs/i18n/es/README.md']);
    for (const { path } of archive.files) {
      if (!readmes.delete(path)) assert.match(path, /^(?:dist\/|src\/|LICENSE$|package\.json$)/u);
      assert.doesNotMatch(path, /(?:^|\/)(?:\.\.?|\.git|\.ia\.rules|node_modules)(?:\/|$)/u);
    }
    assert.equal(readmes.size, 0, 'README ausente no pacote');
    await writeFile(join(directory, 'package.json'), '{"type":"module","private":true}\n');
    for (const file of ['npm-installed.mjs', 'head-http.mjs']) {
      await copyFile('tests/conformance/' + file, join(directory, file));
    }
    runNpmRaw(['install', './' + archive.filename, '--offline', '--ignore-scripts',
      '--no-audit', '--no-fund', '--no-package-lock'], false, directory);
    for (const condition of ['node', 'browser', 'worker']) {
      run(process.execPath, ['--conditions=' + condition, 'npm-installed.mjs', pkg.version, condition],
        false, directory);
    }
    run(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
      '--target', 'ES2021', '--module', 'NodeNext', 'consumer.mts'], false, directory);
    console.log('npm verify ok', archive.filename, archive.files.length, archive.integrity);
  } finally {
    await rm(assertRepositoryTarget(boundary, directory), { recursive: true, force: true });
  }
}

async function distributionMap() {
  await mkdir('.ia.rules/distribution', { recursive: true });
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const files = [];
  for (const root of ['package/dslens', 'site/dist', 'manifests', 'docs/components', 'demo/offline']) {
    try {
      await collect(root, files);
    } catch {
      if (root !== 'site/dist') throw new Error(`raiz ausente: ${root}`);
    }
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  const map = {
    schemaVersion: 1,
    version: pkg.version,
    generatedBy: 'scripts/release/flow.mjs distribution-map',
    destinations: ['npm-package', 'release-asset', 'offline-demo', 'github-pages'],
    files,
  };
  await writeFile(
    `.ia.rules/distribution/distribution-map-${pkg.version}.json`,
    `${JSON.stringify(map, null, 2)}\n`,
    'utf8',
  );
  console.log(`distribution map ok files=${files.length}`);
}

async function collect(root, files) {
  for (const name of await readdir(root)) {
    const path = join(root, name).replaceAll('\\', '/');
    const info = await stat(path);
    if (info.isDirectory()) await collect(path, files);
    else {
      const content = await readFile(path);
      files.push({
        path,
        size: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
        policy: 'replace-generated',
      });
    }
  }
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
