/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { git } from './assembly.mjs';
import { prepareVersion, versionFiles } from './version.mjs';

/** Adaptador dos dois hooks de versão. O envio pertence ao orquestrador da governança. */
const event = process.argv[2];
assert.ok(['projectVersion', 'prepareVersion'].includes(event));
const { version, files } = JSON.parse(readFileSync(0, 'utf8'));
const projection = await versionFiles(version);
if (event === 'projectVersion') {
  process.stdout.write(JSON.stringify({ files: projection }));
} else {
  assert.deepEqual(files, projection, 'A projeção de versão mudou');
  const gh = (...args) => execFileSync('gh', args, {
    encoding: 'utf8', timeout: 120000, windowsHide: true,
  }).trim();
  const repository = 'Lexenora/DSLens';
  const tag = 'v' + version;
  assert.equal(git('branch', '--show-current'), 'dev');
  assert.equal(gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'), repository);
  assert.equal(git('ls-remote', 'origin', 'refs/tags/' + tag), '', 'Tag já publicada');
  const releases = JSON.parse(gh('api', 'repos/' + repository + '/releases?per_page=100'));
  assert.ok(!releases.some(r => r.tag_name === tag), 'Release existente');
  git('fetch', 'origin', 'dev', 'main', '--tags');
  for (const branch of ['origin/main', 'origin/dev']) git('merge-base', '--is-ancestor', branch, 'HEAD');
  prepareVersion(version, files);
}
