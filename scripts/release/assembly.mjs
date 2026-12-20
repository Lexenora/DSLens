/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import boundaryApi from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import tools from '../../.ia.rules/core/runtime/scripts/repo-tools.js';
import hooks from '../../.ia.rules/scenarios/release/scripts/release-hooks.js';
import workflow from '../../.ia.rules/scenarios/release/scripts/release-workflow.js';
import { packageFilename } from './npm-archive.mjs';

const root = process.cwd();
const boundary = boundaryApi.resolveRepositoryBoundary(root);
export const file = name => boundaryApi.assertRepositoryTarget(boundary, name);
export const read = name => readFileSync(file(name));
export const json = name => JSON.parse(read(name));
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const git = (...args) => execFileSync('git', args, {
  cwd: root, encoding: 'utf8', timeout: 120000, windowsHide: true,
}).trim();
const cache = '.ia.rules/cache/package/';
const describe = ([name, bytes]) => ({ name, size: bytes.length, sha256: hash(bytes) });

/** Monta apenas bytes previamente conferidos pelos hooks e pelo empacotador documental. */
export function collect(release, documentation, pkg, notes, map) {
  const { version, commit } = release;
  const archive = packageFilename(pkg);
  assert.equal(map.version, version);
  assert.ok(map.files.length > 0);
  assert.equal(version, pkg.version);
  assert.match(commit, /^[0-9a-f]{40}$/u);
  assert.equal(documentation.revision, commit);
  const doc = 'documentation-v' + version + '.pkzip';
  assert.equal(basename(documentation.asset), doc);
  const bytes = read('.ia.rules/cache/documentation/' + doc);
  assert.ok(bytes.length > 0 && hash(bytes) === documentation.sha256);
  const tarball = read(cache + archive);
  const folder = cache + 'browser-' + hash(tarball);
  const files = new Map([[archive, tarball], [doc, bytes], ['release-note.txt', Buffer.from(notes)]]);
  const names = readdirSync(file(folder)).sort();
  assert.equal(names.length, 13);
  for (const name of names) {
    assert.match(name, /^dslens(?:-plugin\.css|(?:-plugin|-all)?\.browser(?:\.min)?\.js(?:\.map)?)$/u);
    const data = read(join(folder, name));
    const source = 'package/dslens/dist/' + (name.endsWith('.css') ? 'css/' : 'javascript/') + name;
    assert.equal(hash(data), map.files.find(item => item.path === source)?.sha256);
    files.set(name, data);
  }
  const manifest = { schemaVersion: 1, name: pkg.name, version, tag: 'v' + version, commit,
    previous: release.baseTag || null, inference: release.inference,
    documentation: { digest: documentation.contentSha256, files: documentation.files },
    assets: [...files].map(describe), distribution: map };
  files.set('index.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  return files;
}

/** Não sobrescrever um conjunto parcial, divergente ou de outra revisão. */
export function verifyFolder(folder, files) {
  assert.deepEqual(readdirSync(file(folder)).sort(), [...files.keys()].sort());
  for (const [name, bytes] of files) {
    const path = file(join(folder, name));
    assert.ok(bytes.length > 0 && statSync(path).isFile() && readFileSync(path).equals(bytes),
      'Ativo divergente ' + name);
  }
}

export function stage(folder, files) {
  const target = file(folder);
  if (!existsSync(target)) {
    mkdirSync(file(join(folder, '..')), { recursive: true });
    const temp = mkdtempSync(target + '.stage-');
    for (const [name, bytes] of files) {
      assert.equal(basename(name), name);
      writeFileSync(file(join(temp, name)), bytes, { flag: 'wx' });
    }
    verifyFolder(temp, files);
    renameSync(file(temp), file(folder));
  }
  verifyFolder(folder, files);
  return target;
}

/** Especialização temporária do montador para o consumidor. Sem tag, push ou envio ao npm. */
export async function assemble(version, build) {
  const pkg = json('package.json');
  packageFilename(pkg);
  assert.equal(pkg.agentsGovernance.repositoryProfile, 'consumer');
  assert.equal(version, pkg.version, 'Versão do produto divergente');
  const release = tools.resolveRelease(version);
  const invoke = (event, payload) => {
    const receipt = hooks.runReleaseHook(event, payload);
    assert.ok(receipt.executed && receipt.result.some(entry => entry.id === 'release' &&
      entry.result.version === version && entry.result.commit === release.commit));
  };
  invoke('prepare', release);
  const map = await build();
  const documentation = workflow.documentationAsset(root, version, release.commit);
  invoke('verify', { ...release, documentation });
  const changes = {
    '0.0.2': 'HEAD lógico para consultas DSLens (FT-20261214006).',
    '0.0.3': 'Seleção, correspondência e projeção de resultados (FT-20261214007).',
    '0.0.4': [
      'Rust e interoperabilidade (FT-20261214008, #1).',
      'CLI e biblioteca dinâmica para Windows, Linux GNU e macOS em x86_64 e ARM64. ABI C 1 e clientes para C, C++, Python e Node.js.',
      'Escolha o relatório JSON do seu sistema e arquitetura. Confira os tamanhos e SHA-256 antes de instalar os arquivos indicados. O guia está em docs/rust.md no ZIP de bindings.',
    ].join('\n\n'),
  };
  const notes = ['DSLens v' + version, changes[version], 'Revisão do produto ' + release.commit,
    'Documentação e demonstrações em https://dslens.jcem.pro/'].filter(Boolean).join('\n\n') + '\n';
  const files = collect(release, documentation, pkg, notes, map);
  assert.equal(git('rev-parse', 'HEAD'), release.commit);
  assert.equal(git('status', '--porcelain'), '', 'O build alterou a revisão');
  const folder = '.ia.rules/cache/assembly/' + release.commit;
  stage(folder, files);
  return { ...release, folder, files };
}
