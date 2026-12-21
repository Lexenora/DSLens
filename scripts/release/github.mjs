/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import workflow from '../../.ia.rules/scenarios/release/scripts/release-workflow.js';
import policy from '../../.ia.rules/core/runtime/scripts/release-trigger-policy.js';
import { describeFronts, file, git, hash, json, read, releaseFronts } from './assembly.mjs';
import { packageFilename } from './npm-archive.mjs';

const repo = 'Lexenora/DSLens';
const gh = (...args) => execFileSync('gh', args, {
  encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 8 * 1024 * 1024,
}).trim();
const api = path => JSON.parse(gh('api', 'repos/' + repo + '/' + path));

export function verifyBundle(index, pkg, commit, load) {
  assert.equal(index.schemaVersion, 1);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  const archive = packageFilename(pkg);
  const tag = 'v' + pkg.version;
  assert.equal(index.commit, commit);
  assert.equal(index.tag, tag);
  assert.equal(index.version, pkg.version);
  assert.equal(index.name, pkg.name);
  const fronts = releaseFronts(pkg.version);
  assert.deepEqual(index.fronts, fronts, 'Vínculos divergentes no manifesto');
  const names = new Set([archive, 'documentation-' + tag + '.pkzip', 'release-note.txt']);
  for (const prefix of ['dslens', 'dslens-plugin', 'dslens-all'])
    for (const suffix of ['.js', '.min.js', '.js.map', '.min.js.map'])
      names.add(prefix + '.browser' + suffix);
  names.add('dslens-plugin.css');
  for (const item of index.assets) {
    assert.ok(names.delete(item.name), 'Nome de ativo inválido ou duplicado');
    const bytes = load(item.name);
    if (item.name === 'release-note.txt' && fronts.length) {
      const notes = bytes.toString('utf8');
      const lines = notes.split(/\r?\n/u);
      assert.ok(notes.split('\n\n').includes(describeFronts(fronts)) ||
        fronts.every(({ ft, issueId }) => lines.includes('- ' + ft + ': ' + issueId)),
      'Vínculos divergentes nas notas');
    }
    assert.ok(bytes.length > 0 && bytes.length === item.size && hash(bytes) === item.sha256,
      'Conteúdo divergente ' + item.name);
  }
  assert.equal(names.size, 0, 'Ativos ausentes');
}

export function validateRun(run, sha) {
  assert.equal(run.head_sha, sha);
  assert.equal(run.head_branch, 'dev');
  assert.equal(run.event, 'push');
  assert.equal(run.path, '.github/workflows/tests.yml');
  assert.equal(run.conclusion, 'success');
  assert.ok(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
}

async function native(sha, version) {
  const endpoint = 'actions/workflows/tests.yml/runs?event=push&branch=dev&head_sha=' + sha;
  let run;
  for (let attempt = 0; attempt < 85; attempt++) {
    run = api(endpoint).workflow_runs.find(item => item.head_sha === sha);
    if (run?.status === 'completed') break;
    await wait(20000);
  }
  validateRun(run, sha);
  const base = '.runtime/qualified';
  mkdirSync(file('.runtime'), { recursive: true });
  mkdirSync(file(base));
  for (const arch of ['aarch64', 'x86_64']) {
    for (const system of ['apple-darwin', 'pc-windows-msvc', 'unknown-linux-gnu']) {
      const target = arch + '-' + system;
      const name = ['dslens', target, sha, run.run_attempt].join('-');
      gh('run', 'download', String(run.id), '--name', name, '--dir', file(base + '/' + target));
    }
  }
  return verifiedNative(version);
}

function verifiedNative(version) {
  return JSON.parse(execFileSync('python', ['-I', '-B', 'scripts/release/qualified.py', version],
    { encoding: 'utf8', timeout: 60000 }));
}

export function missingAssets(remote, expected) {
  const remaining = new Map(expected);
  for (const item of remote) {
    const local = remaining.get(item.name);
    assert.ok(local && item.state === 'uploaded' && item.size === local.size &&
      item.digest === 'sha256:' + local.sha256, 'Ativo remoto divergente ' + item.name);
    remaining.delete(item.name);
  }
  return [...remaining.values()].map(item => item.path);
}

/** O POST identifica o rascunho mesmo quando o inventário ainda está desatualizado. */
export function createDraft(tag, sha, body, send = gh) {
  const result = JSON.parse(send('api', '--method', 'POST', 'repos/' + repo + '/releases',
    '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + sha, '-f', 'name=DSLens ' + tag,
    '-F', 'draft=true', '-F', 'prerelease=false', '-f', 'body=' + body));
  assert.ok(Number.isSafeInteger(result.id) && result.id > 0 && result.draft === true &&
    result.prerelease === false && result.tag_name === tag && result.target_commitish === sha,
    'Recibo de criação divergente');
  return result;
}

/** A API pode servir uma leitura anterior. Nunca repetir uma escrita para confirmar o efeito. */
export async function confirmRead(fetch, matches, pause = wait) {
  for (const delay of [0, 1000, 3000, 6000, 10000]) {
    if (delay) await pause(delay);
    const snapshot = fetch();
    if (matches(snapshot)) return snapshot;
  }
  throw Error('O GitHub ainda não confirmou a atualização da release');
}

function issueLifecycle(version, dryRun) {
  const args = [file('.ia.rules/core/runtime/scripts/issue-lifecycle.js'), 'complete-release',
    version, '--role', 'constructor', '--authorize'];
  if (dryRun) args.push('--dry-run');
  return JSON.parse(execFileSync(process.execPath, args, {
    windowsHide: true, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, AGENTS_GITHUB_TOKEN: dryRun ? '' : process.env.GH_TOKEN },
  }));
}

/** O manifesto já verificado limita o efeito do módulo oficial antes do commit de release. */
export function completeIssues({ version, fronts }, run = issueLifecycle, stage = git) {
  const expected = fronts.filter(item => item.eligibleForClosure).map(({ ft, issueId }) => ({ ft, issueId }));
  if (!expected.length) return;
  for (const dryRun of [true, false]) {
    const receipt = run(version, dryRun);
    assert.equal(receipt.version, version);
    assert.equal(receipt.code, dryRun ? 'ISSUE_RELEASE_DRY_RUN' : 'RELEASE_ISSUES_COMPLETED');
    assert.equal(receipt.published, !dryRun);
    assert.deepEqual(receipt.issues.map(({ ft, issueId }) => ({ ft, issueId })), expected,
      'Frentes divergentes no ciclo de issues');
  }
  stage('add', '--', '.ia.rules/continue.ia');
}

/** O gatilho é o único arquivo do commit. A revisão de produto precede o commit de artefatos. */
function delivery(env) {
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.GITHUB_REPOSITORY, repo);
  assert.equal(env.GITHUB_EVENT_NAME, 'push');
  assert.equal(env.GITHUB_REF, 'refs/heads/dev');
  const sha = git('rev-parse', 'HEAD');
  assert.equal(sha, env.GITHUB_SHA);
  const trigger = workflow.inspectCommitForRelease(sha);
  assert.equal(trigger?.file, 'release');
  const version = trigger.version;
  const tag = 'v' + version;
  const base = 'dist/releases/' + tag + '/';
  const index = json(base + 'index.json');
  const source = git('rev-parse', 'HEAD~2');
  assert.equal(git('log', '-1', '--format=%s', 'HEAD^'), 'chore: gera artefato ' + tag);
  assert.equal(git('log', '-1', '--format=%s', source), 'chore: prepara release ' + tag);
  assert.ok(git('diff', '--name-only', source, 'HEAD^').split('\n').every(p => p.startsWith(base)));
  verifyBundle(index, json('package.json'), source, name => read(base + name));
  assert.equal(readdirSync(file(base)).length, index.assets.length + 2);
  const metadata = json(base + 'release.json');
  assert.equal(metadata.commit, source);
  assert.equal(metadata.version, version);
  return { sha, version, tag, base, index, metadata };
}

/** Confere cada byte do recibo oficial contra os caminhos qualificados pelo produto. */
export function checkPublication(manifest, { sha, version, base, index, metadata }, nativePaths, load = read) {
  assert.equal(manifest.schema, 'agents-release-ci/v1');
  assert.equal(manifest.trigger, sha);
  assert.equal(manifest.version, version);
  assert.equal(manifest.commit, index.commit);
  const paths = [base + 'index.json', ...index.assets.map(a => base + a.name), ...nativePaths];
  const assets = new Map(manifest.assets.map(item => [item.name, item]));
  assert.equal(assets.size, manifest.assets.length);
  assert.equal(assets.size, paths.length);
  assert.equal(new Set(paths.map(name => basename(name))).size, paths.length);
  for (const path of paths) {
    const name = basename(path);
    const content = load(path);
    assert.deepEqual(assets.get(name), { name, path, size: content.length, sha256: hash(content) });
  }
  assert.equal(manifest.proof, policy.productProof(metadata, sha, manifest.assets));
  return assets;
}

/** O script delegado só pode publicar o conjunto já qualificado no mesmo checkout. */
export async function publish(env, path) {
  const context = delivery(env);
  const { sha, version, tag, base } = context;
  assert.equal(path, '.ia.rules/cache/release-' + sha + '.json');
  const manifest = json(path);
  const assets = checkPublication(manifest, context, verifiedNative(version));
  const body = read(base + 'release-note.txt').toString('utf8').trimEnd() + '\n\n' + manifest.proof;
  git('fetch', 'origin', 'dev', 'main');
  assert.equal(git('rev-parse', 'origin/dev'), sha);
  git('merge-base', '--is-ancestor', 'origin/main', sha);
  const ref = git('ls-remote', 'origin', 'refs/tags/' + tag);
  if (ref) assert.equal(ref.split(/\s/u)[0], sha, 'Tag divergente');
  let release = api('releases?per_page=100').find(r => r.tag_name === tag);
  if (!release) {
    if (!ref) git('push', 'origin', sha + ':refs/tags/' + tag);
    release = createDraft(tag, sha, body);
  }
  assert.ok(!release.prerelease && release.target_commitish === sha && release.tag_name === tag);
  assert.equal(release.body.replaceAll('\r\n', '\n'), body, 'Corpo ou prova divergente');
  const endpoint = 'releases/' + release.id;
  const missing = missingAssets(release.assets, assets);
  if (missing.length) {
    assert.ok(release.draft, 'Release publicada incompleta');
    gh('release', 'upload', tag, ...missing);
  }
  await confirmRead(() => api(endpoint), current =>
    current.id === release.id && missingAssets(current.assets, assets).length === 0);
  if (release.draft) gh('release', 'edit', tag, '--draft=false', '--latest');
  const published = await confirmRead(() => api('releases/latest'), item => item.id === release.id);
  assert.ok(!published.draft && !published.prerelease && published.published_at);
  assert.equal(published.id, release.id);
  assert.equal(published.tag_name, tag);
  assert.equal(api('git/ref/tags/' + tag).object.sha, sha);
  assert.deepEqual(missingAssets(published.assets, assets), []);
  console.log('DSLENS_RELEASE_OK', sha, published.html_url, assets.size);
}

/** O encerramento só ocorre após o evento published e uma nova conferência remota. */
function finalize(env) {
  const { sha, tag, version, index, metadata } = delivery(env);
  const published = api('releases/latest');
  assert.equal(api('git/ref/tags/' + tag).object.sha, sha);
  policy.assertProductProof(metadata, sha, { ...published, tagName: published.tag_name,
    isDraft: published.draft, isPrerelease: published.prerelease });
  completeIssues(index);
  git('config', '--local', 'user.name', 'github-actions[bot]');
  git('config', '--local', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
  workflow.finalizeRelease([version, 'release']);
  git('push', '--atomic', 'origin', 'HEAD:refs/heads/dev', 'HEAD:refs/heads/main');
  console.log('DSLENS_RELEASE_FINALIZED', sha, published.html_url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const phase = process.argv[2];
  if (phase === 'verify') {
    const { directory, commit, version } = JSON.parse(readFileSync(0, 'utf8'));
    assert.equal(directory, 'dist/releases/v' + version);
    const base = directory + '/';
    verifyBundle(json(base + 'index.json'), json('package.json'), commit, name => read(base + name));
  } else if (phase === 'qualify') {
    const { sha, version, metadata } = delivery(process.env);
    const paths = await native(sha, version);
    assert.deepEqual(paths.sort(), metadata.ciAssets.map(asset => asset.source).sort());
    appendFileSync(process.env.GITHUB_ENV, 'VERSION=' + version + '\n');
  } else if (phase === 'finalize') finalize(process.env);
  else throw Error('Fase de release inválida');
}
