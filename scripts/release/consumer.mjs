/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import publisher from '../../.ia.rules/scenarios/release/scripts/release-publish.js';
import resume from '../../.ia.rules/scenarios/release/scripts/release-publish-resume.js';
import workflow from '../../.ia.rules/scenarios/release/scripts/release-workflow.js';
import { file, git, json, read, stage, verifyFolder } from './assembly.mjs';
import { packageFilename } from './npm-archive.mjs';
import { verifyBundle } from './github.mjs';
import { prepareVersion, projectVersion } from './version.mjs';

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', timeout: 120000, windowsHide: true }).trim();
const repository = 'Lexenora/DSLens';

export function preflight(options) {
  const version = workflow.normalizeReleaseVersion(options.version);
  const pkg = json('package.json');
  packageFilename({ ...pkg, version });
  assert.equal(options.branch, 'dev');
  assert.equal(options.remote, 'origin');
  assert.equal(options.primary || 'main', 'main');
  assert.equal(options.workflow, 'release.yml');
  const check = publisher.inspectPreflight(version, options);
  resume.assertPreflight(check);
  assert.equal(check.dirty.length, 0, 'A árvore deve estar limpa');
  const tag = check.tag;
  const source = 'chore: prepara release ' + tag;
  const bundle = 'chore: gera artefato ' + tag;
  const title = git('log', '-1', '--format=%s');
  const trigger = workflow.inspectCommitForRelease(git('rev-parse', 'HEAD'));
  if (existsSync(file('release'))) {
    assert.equal(trigger?.version, version, 'Gatilho incompatível');
    assert.equal(git('log', '-1', '--format=%s', 'HEAD^'), bundle);
  }
  const prepared = title === source || title === bundle || Boolean(trigger);
  if (prepared) {
    assert.equal(pkg.version, version);
    assert.equal(git('log', '-1', '--format=%s', trigger ? 'HEAD~2' : title === bundle ? 'HEAD^' : 'HEAD'), source);
  } else {
    projectVersion(version);
    assert.ok(!existsSync(file('dist/' + tag)), 'Artefato já existente');
  }
  return { version, tag, prepared, staged: title === bundle || Boolean(trigger), trigger };
}

async function confirm(tag, commit) {
  let id;
  for (const ms of [0, 3000, 5000, 10000, 20000]) {
    await wait(ms);
    const runs = JSON.parse(gh('run', 'list', '--workflow', 'release.yml', '--event', 'push',
      '--commit', commit, '--json', 'databaseId,headSha'));
    id = runs.find(run => run.headSha === commit)?.databaseId;
    if (id) break;
  }
  assert.ok(id, 'WORKFLOW_RELEASE_NAO_ENCONTRADO');
  execFileSync('gh', ['run', 'watch', String(id), '--exit-status', '--interval', '20'],
    { stdio: 'inherit', timeout: 2700000, windowsHide: true });
  git('fetch', 'origin', 'dev', 'main', '--tags');
  assert.equal(git('rev-parse', 'origin/dev'), git('rev-parse', 'origin/main'));
  assert.equal(git('rev-parse', 'refs/tags/' + tag + '^{commit}'), commit);
  const published = JSON.parse(gh('release', 'view', tag, '--json', 'isDraft,isPrerelease,tagName,assets,url'));
  assert.equal(published.tagName, tag);
  assert.ok(!published.isDraft && !published.isPrerelease);
  for (const item of json('dist/' + tag + '/index.json').assets)
    assert.ok(published.assets.some(x => x.name === item.name && x.size === item.size && x.state === 'uploaded'));
  git('merge', '--ff-only', 'origin/dev');
  console.log('RELEASE_PUBLISH_OK', published.url);
}

/** Mesmo gatilho e detector da Norma. Só o produto prepara a projeção de versão e os ativos. */
export async function release(args) {
  const options = publisher.parseArgs(args);
  if (options.help) return publisher.main(args);
  const { version, tag, prepared, staged, trigger } = preflight(options);
  if (options.dryRun) return publisher.main(args);
  assert.equal(gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'), repository);
  assert.equal(git('ls-remote', 'origin', 'refs/tags/' + tag), '', 'Tag já publicada');
  const releases = JSON.parse(gh('api', 'repos/' + repository + '/releases?per_page=100'));
  assert.ok(!releases.some(r => r.tag_name === tag), 'Release existente');
  git('fetch', 'origin', 'dev', 'main', '--tags');
  for (const branch of ['origin/main', 'origin/dev']) git('merge-base', '--is-ancestor', branch, 'HEAD');
  if (!prepared) prepareVersion(version);
  const target = 'dist/' + tag;
  if (!staged) {
    const commit = git('rev-parse', 'HEAD');
    execFileSync(process.execPath, ['scripts/release/flow.mjs', 'build'],
      { stdio: 'inherit', timeout: 900000, windowsHide: true });
    const cache = '.ia.rules/cache/assembly/' + commit;
    const files = new Map(readdirSync(file(cache)).map(name => [name, read(cache + '/' + name)]));
    const index = json(cache + '/index.json');
    assert.equal(index.version, version);
    assert.equal(index.commit, commit);
    assert.deepEqual([...files.keys()].sort(), ['index.json', ...index.assets.map(a => a.name)].sort());
    stage(target, files);
    verifyFolder(target, files);
    git('add', '-f', '--', ...[...files.keys()].map(name => target + '/' + name));
    git('commit', '-m', 'chore: gera artefato ' + tag, '--', target);
  }
  const index = json(target + '/index.json');
  verifyBundle(index, json('package.json'), git('rev-parse', trigger ? 'HEAD~2' : 'HEAD^'),
    name => read(target + '/' + name));
  assert.equal(readdirSync(file(target)).length, index.assets.length + 1);
  assert.equal(git('status', '--porcelain'), '');
  if (!trigger) {
    publisher.runReleaseTrigger(version);
    git('add', '--', 'release');
    git('commit', '-m', 'chore: aciona release ' + tag, '--', 'release');
  }
  const commit = git('rev-parse', 'HEAD');
  assert.equal(workflow.inspectCommitForRelease(commit)?.version, version);
  assert.equal(git('status', '--porcelain'), '');
  git('push', 'origin', 'HEAD:refs/heads/dev');
  console.log('RELEASE_TRIGGER_ENVIADO', tag, commit);
  if (!options.noWatch) await confirm(tag, commit);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await release(process.argv.slice(2));
