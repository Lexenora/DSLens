/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { packageFilename } from './npm-archive.mjs';

const repository = 'Lexenora/DSLens';
const oid = /^[a-f0-9]{40}$/u;

/** A retomada manual exige selecionar a mesma tag publicada como referência da execução. */
export async function verifyRelease(pkg, env, head, request) {
  packageFilename(pkg);
  const tag = 'v' + pkg.version;
  const manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  if ((!manual && env.GITHUB_EVENT_NAME !== 'release') || env.GITHUB_REPOSITORY !== repository ||
      env.GITHUB_ACTIONS !== 'true') throw Error('NPM_EVENTO_INVALIDO');
  if (env.RELEASE_TAG !== tag || env.GITHUB_REF !== 'refs/tags/' + tag ||
      env.GITHUB_REF_NAME !== tag) throw Error('NPM_TAG_DIVERGENTE');
  if (!oid.test(head) || env.GITHUB_SHA !== head) throw Error('NPM_CHECKOUT_DIVERGENTE');

  const published = await request('releases/tags/' + tag);
  if (published?.tag_name !== tag || published.draft !== false || published.prerelease !== false ||
      !Number.isSafeInteger(published.id) || published.id < 1 ||
      typeof published.published_at !== 'string' || !Number.isFinite(Date.parse(published.published_at)) ||
      (!manual && String(published.id) !== env.RELEASE_ID)) throw Error('NPM_RELEASE_INVALIDA');

  const ref = await request('git/ref/tags/' + tag);
  if (ref?.ref !== env.GITHUB_REF || !oid.test(ref.object?.sha)) throw Error('NPM_REF_INVALIDA');
  let target = ref.object;
  if (target.type === 'tag') {
    const annotated = await request('git/tags/' + target.sha);
    if (annotated?.sha !== target.sha || annotated.tag !== tag) throw Error('NPM_REF_INVALIDA');
    target = annotated.object;
  }
  if (target?.type !== 'commit' || target.sha !== head) throw Error('NPM_COMMIT_DIVERGENTE');
  return { tag, revision: head, release: published.id };
}

/** O token de leitura só acompanha consultas ao repositório canônico. */
async function github(path) {
  const token = process.env.GH_TOKEN;
  if (!token) throw Error('NPM_GITHUB_TOKEN_AUSENTE');
  try {
    const response = await fetch('https://api.github.com/repos/' + repository + '/' + path, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    if (response.status !== 200) throw Error();
    return await response.json();
  } catch {
    throw Error('NPM_GITHUB_INDISPONIVEL');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const head = execFileSync('git', ['rev-parse', 'HEAD'], {
    timeout: 10000, windowsHide: true, encoding: 'utf8',
  }).trim();
  const result = await verifyRelease(pkg, process.env, head, github);
  console.log('NPM_RELEASE_OK', result.tag, result.revision, result.release);
}
