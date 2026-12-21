/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assemble, collect, describeFronts, file, hash, json, read, releaseFronts, stage, verifyFolder } from '../../scripts/release/assembly.mjs';
import { checkPublication, completeIssues, confirmRead, createDraft, missingAssets, validateRun, verifyBundle } from '../../scripts/release/github.mjs';
import { projectVersion } from '../../scripts/release/version.mjs';
import { packageFilename } from '../../scripts/release/npm-archive.mjs';
import { banner, versionedGlobals } from '../../scripts/build/browser-globals.mjs';
import hooks from '../../.ia.rules/scenarios/release/scripts/release-hooks.js';
import policy from '../../.ia.rules/core/runtime/scripts/release-trigger-policy.js';
import updater from '../../.ia.rules/core/runtime/scripts/update-agents.js';

const pkg = json('package.json');
const { version } = pkg;
const commit = 'a'.repeat(40);
const map = { version, files: [{}] };
assert.throws(() => collect({ version, commit }, {}, pkg, '', { ...map, version: 'abc' }));
assert.throws(() => collect({ version, commit }, { revision: 'HEAD' }, pkg, '', map));
assert.throws(() => collect({ version, commit }, { revision: commit, asset: 'incorreto' }, pkg, '', map));
await assert.rejects(assemble('invalida', assert.fail), /Versão do produto divergente/u);

const [major, minor, patch] = version.split('.').map(Number);
const next = [major, minor, patch + 1].join('.');
const edits = projectVersion(next);
const declaration = pkg.agentsGovernance.release;
const merged = updater.mergePackageManifest(read('package.json'), read('.ia.rules/package.release.json'));
assert.deepEqual(JSON.parse(merged).agentsGovernance.release, declaration);
const projection = hooks.runReleaseHook('projectVersion', { version: next });
assert.equal(projection.executed, true);
assert.equal(projection.result[0].id, 'release');
const projected = projection.result[0].result.files;
assert.throws(() => hooks.runReleaseHook('projectVersion', { version }));
assert.deepEqual(projected.map(x => x.path).sort(), [...declaration.versionFiles].sort());
for (const [path, content] of edits)
  assert.equal(projected.find(x => x.path === path)?.sha256, hash(content.replaceAll('\r\n', '\n')));
// A previsão dos bundles deve reproduzir os bytes reais sem gravar arquivos.
const globals = await versionedGlobals({ version, banner, write: false,
  target: json('package/dslens/dist/build-target.json').target.toLowerCase() });
assert.equal(globals.size, 12);
for (const [path, content] of globals) assert.ok(read(path).equals(content));
assert.equal(edits.size, 11);
assert.equal(JSON.parse(edits.get('package-lock.json')).packages[''].version, next);
assert.ok(edits.get('src/rust/Cargo.toml').includes('version = "' + next + '"'));
assert.throws(() => projectVersion(version));
assert.throws(() => projectVersion([major, minor, patch + 2].join('.')));
const nextMinor = [major, minor + 1, 0].join('.');
const finalEdits = projectVersion(nextMinor);
assert.deepEqual([...finalEdits.keys()], [...edits.keys()]);
assert.equal(JSON.parse(finalEdits.get('package.json')).version, nextMinor);
assert.ok(finalEdits.get('src/rust/Cargo.toml').includes('version = "' + nextMinor + '"'));
assert.throws(() => projectVersion([major, minor + 1, 1].join('.')));
assert.throws(() => projectVersion([major, minor + 2, 0].join('.')));
assert.throws(() => projectVersion(next, name => name === 'package.json' ?
  JSON.stringify(pkg) : JSON.stringify({ version: next })));

const names = [packageFilename(pkg), 'documentation-v' + version + '.pkzip', 'release-note.txt', 'dslens-plugin.css'];
for (const variant of ['', '-all', '-plugin'])
  for (const suffix of ['.js', '.js.map', '.min.js', '.min.js.map'])
    names.push('dslens' + variant + '.browser' + suffix);
const issueId = 'github:Lexenora/DSLens#2';
const front = (id, status, target) => [
  'FT-' + id + '|nome=Exemplo|status=' + status, 'issue_id=' + issueId,
  'issue_repo=Lexenora/DSLens', 'issue_number=2', 'issue_state=em_desenvolvimento', 'release=' + target, '',
].join('\n');
const delivered = front(101, 'concluido', version);
const partial = delivered + front(102, 'em_andamento', 'pendente');
assert.deepEqual(releaseFronts(version, partial), [{ ft: 'FT-101', issueId, eligibleForClosure: false }]);
assert.deepEqual(releaseFronts(next, partial), []);
assert.deepEqual(releaseFronts(version, delivered.replace('em_desenvolvimento', 'corrigida')), []);
assert.throws(() => releaseFronts(version, front(102, 'em_andamento', version)));
assert.throws(() => releaseFronts(version, delivered.replace('issue_number=2', 'issue_number=3')));
assert.deepEqual(releaseFronts(version, delivered + front(102, 'concluido', version)),
  ['FT-101', 'FT-102'].map(ft => ({ ft, issueId, eligibleForClosure: true })));
completeIssues({ version, fronts: releaseFronts(version, partial) }, assert.fail, assert.fail);
const ready = { version, fronts: releaseFronts(version, delivered + front(102, 'concluido', version)) };
const steps = [];
function lifecycle(target, dryRun) {
  steps.push(dryRun ? 'preview' : 'complete');
  return { version: target, published: !dryRun, code: dryRun ? 'ISSUE_RELEASE_DRY_RUN' : 'RELEASE_ISSUES_COMPLETED',
    issues: ready.fronts.map(({ ft }) => ({ ft, issueId, repository: 'Lexenora/DSLens', issue: 2 })) };
}
assert.throws(() => completeIssues(ready, (...args) => ({ ...lifecycle(...args), issues: [] }), assert.fail),
  /Frentes divergentes/u);
assert.deepEqual(steps.splice(0), ['preview']);
assert.throws(() => completeIssues(ready, (target, dryRun) => {
  if (!dryRun) throw Error('ISSUE_CLOSE_FAILED');
  return lifecycle(target, dryRun);
}, assert.fail), /ISSUE_CLOSE_FAILED/u);
assert.deepEqual(steps.splice(0), ['preview']);
assert.throws(() => completeIssues(ready, (target, dryRun) =>
  lifecycle(dryRun ? target : next, dryRun), assert.fail), assert.AssertionError);
assert.deepEqual(steps.splice(0), ['preview', 'complete']);
completeIssues(ready, lifecycle, (...args) => steps.push(args));
assert.deepEqual(steps, ['preview', 'complete', ['add', '--', '.ia.rules/continue.ia']]);
const fronts = releaseFronts(version);
const bytes = name => Buffer.from(name === 'release-note.txt' ? name + '\n\n' + describeFronts(fronts) : name);
const assets = names.map(name => ({ name, size: bytes(name).length, sha256: hash(bytes(name)) }));
const index = { schemaVersion: 1, commit, version, tag: 'v' + version, name: pkg.name, assets, fronts };
verifyBundle(index, pkg, commit, bytes);
assert.equal(declaration.assembly, true);
assert.equal(declaration.assets[0].name.replace('{version}', version), packageFilename(pkg));
assert.deepEqual(declaration.assets.map(x => x.name.replace('{version}', version)).sort(),
  ['index.json', ...names.filter(name => !name.startsWith('documentation-') && name !== 'release-note.txt')].sort());
for (const asset of declaration.assets)
  assert.equal(asset.source, '.ia.rules/cache/assembly/{commit}/' + asset.name);
if (fronts.length) {
  const stale = Buffer.from('Notas sem identificação das frentes');
  const changed = assets.map(item => item.name === 'release-note.txt'
    ? { ...item, size: stale.length, sha256: hash(stale) } : item);
  assert.throws(() => verifyBundle({ ...index, assets: changed }, pkg, commit,
    name => name === 'release-note.txt' ? stale : bytes(name)), /Vínculos divergentes nas notas/u);
}
for (const invalid of [{ commit: 'b'.repeat(40) }, { tag: 'v' + next }, { version: next }, { fronts: null },
  { assets: assets.slice(1) }, { assets: [...assets, assets[0]] },
  { assets: [{ name: '../secret' }, ...assets] }])
  assert.throws(() => verifyBundle({ ...index, ...invalid }, pkg, commit, bytes));
assert.throws(() => verifyBundle(index, pkg, commit, name => Buffer.alloc(name.length)));
const run = { head_sha: commit, head_branch: 'dev', event: 'push', path: '.github/workflows/tests.yml',
  conclusion: 'success', run_attempt: 1 };
validateRun(run, commit);
for (const invalid of [{ head_sha: 'other' }, { head_branch: 'main' }, { event: 'workflow_dispatch' },
  { path: 'other' }, { conclusion: 'cancelled' }, { run_attempt: 0 }])
  assert.throws(() => validateRun({ ...run, ...invalid }, commit));
const expected = new Map(assets.map(a => [a.name, { ...a, path: a.name }]));
const uploaded = assets.map(a => ({ ...a, state: 'uploaded', digest: 'sha256:' + a.sha256 }));
assert.deepEqual(missingAssets(uploaded, expected), []);
// A prova cobre os arquivos locais e os seis alvos qualificados pelo mesmo gatilho.
const sha = 'b'.repeat(40);
// Usar a próxima versão evita depender do histórico Git de um pacote já entregue.
const plan = policy.productPlan(process.cwd(), next, declaration);
const base = plan.directory + '/';
const nextIndex = { commit, assets: names.map(name => ({ name: name.replace(version, next) })) };
const native = plan.ciAssets.map(item => item.source);
const local = [...plan.files.map(item => base + item.name), base + 'release-note.txt',
  base + 'documentation-v' + next + '.pkzip'];
const inventory = [...local, ...native].map(path => ({
  name: path.split('/').at(-1), path, size: bytes(path).length, sha256: hash(bytes(path)),
}));
assert.equal(inventory.length, 45);
const metadata = { version: next, commit, assets: inventory.slice(0, local.length), ciAssets: plan.ciAssets };
const receipt = { schema: 'agents-release-ci/v1', trigger: sha, version: next, commit, assets: inventory,
  proof: policy.productProof(metadata, sha, inventory) };
const publication = data => checkPublication(data, { sha, version: next, base, index: nextIndex, metadata }, native, bytes);
assert.equal(publication(receipt).size, 45);
for (const invalid of [{ trigger: commit }, { commit: sha }, { version }, { proof: 'inválida' },
  { assets: inventory.slice(1) }, { assets: [...inventory, inventory[0]] },
  { assets: inventory.map((asset, i) => i === 20 ? { ...asset, sha256: '0'.repeat(64) } : asset) }])
  assert.throws(() => publication({ ...receipt, ...invalid }), assert.AssertionError);
const remote = { tagName: 'v' + next, isDraft: false, isPrerelease: false, body: 'Notas\n\n' + receipt.proof,
  assets: inventory.map(item => ({ ...item, state: 'uploaded', digest: 'sha256:' + item.sha256 })) };
policy.assertProductProof(metadata, sha, remote);
assert.throws(() => policy.assertProductProof(metadata, sha, { ...remote, body: '' }));
assert.throws(() => policy.assertProductProof(metadata, sha, { ...remote, assets: remote.assets.slice(1) }));
assert.deepEqual(missingAssets(uploaded.slice(1), expected), [names[0]]);
for (const invalid of [{ state: 'pending' }, { digest: null }, { name: 'extra' }, { size: 0 }])
  assert.throws(() => missingAssets([{ ...uploaded[0], ...invalid }], expected));
assert.throws(() => missingAssets([...uploaded, uploaded[0]], expected));
const draft = { id: 123, draft: true, prerelease: false, tag_name: index.tag, target_commitish: commit };
const notes = 'Notas da versão\n\n<!-- agents-release-v1:' + 'a'.repeat(64) + ' -->';
let sends = 0;
assert.deepEqual(createDraft(index.tag, commit, notes, (...args) => {
  sends++;
  assert.deepEqual(args.slice(0, 4), ['api', '--method', 'POST', 'repos/Lexenora/DSLens/releases']);
  assert.ok(args.includes('draft=true') && args.includes('body=' + notes));
  return JSON.stringify(draft);
}), draft);
assert.equal(sends, 1);
const snapshots = [[], uploaded.slice(1), uploaded];
const delays = [];
assert.deepEqual(await confirmRead(() => snapshots.shift(), items => !missingAssets(items, expected).length,
  ms => delays.push(ms)), uploaded);
assert.deepEqual(delays, [1000, 3000]);
await assert.rejects(confirmRead(() => [], () => false, () => {}), /GitHub/u);
await assert.rejects(confirmRead(() => [...uploaded, uploaded[0]],
  items => !missingAssets(items, expected).length, assert.fail), /divergente/u);
for (const bad of [{ id: null }, { target_commitish: 'dev' }, { tag_name: 'v' + next },
  { draft: false }, { prerelease: true }])
  assert.throws(() => createDraft(index.tag, commit, notes, () => JSON.stringify({ ...draft, ...bad })));

const runtime = file('.runtime');
mkdirSync(runtime, { recursive: true });
const temp = mkdtempSync(join(runtime, 'assembly-'));
try {
  const folder = join(temp, 'output');
  const files = new Map([['dslens.tgz', Buffer.from('123')], ['index.json', Buffer.from('{}')]]);
  assert.equal(stage(folder, files), folder);
  assert.equal(stage(folder, files), folder);
  const extra = join(folder, 'extra');
  writeFileSync(extra, 'excedente');
  assert.throws(() => verifyFolder(folder, files));
  rmSync(extra);
  writeFileSync(join(folder, 'index.json'), '[]');
  assert.throws(() => stage(folder, files), /Ativo divergente/u);
  assert.deepEqual(json(join(folder, 'index.json')), []);
  rmSync(join(folder, 'index.json'));
  assert.throws(() => stage(folder, files));
  assert.throws(() => stage(join(temp, 'unsafe'), new Map([['../file', Buffer.from('x')]])));
} finally {
  rmSync(file(temp), { recursive: true, force: true });
}
console.log('RELEASE_ASSEMBLY_OK');
