/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';

const origin = 'https://api.github.com';
const cases = [
  ['HEAD', '.status', '200'],
  ['GET', '.current_user_url', origin + '/user'],
];

/** Mede os binários de teste sob .runtime. O operador fornece um build local confiável. */
function artifact(name) {
  const target = process.env.CARGO_TARGET_DIR;
  if (!name || !target || !isAbsolute(target)) throw Error('rust/environment/target');
  const path = join(target, 'release', name);
  try {
    if (!path.startsWith(resolve('.runtime') + sep) || realpathSync.native(path) !== path) throw Error();
    const info = statSync(path);
    if (!info.isFile() || info.size > 256 * 1024 ** 2) throw Error();
    return { path, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
  } catch {
    throw Error('rust/environment/artifact');
  }
}

/** O modo nativo é explícito. Uma falha de FFI nunca é mascarada pela CLI. */
async function nativeClients() {
  const { DSLens } = await import('../../src/rust/bindings/node/index.mjs');
  const library = artifact({ win32: 'dslens.dll', linux: 'libdslens.so',
    darwin: 'libdslens.dylib' }[process.platform]);
  const cli = artifact(process.platform === 'win32' ? 'dslens-cli.exe' : 'dslens-cli');
  return [['library', new DSLens({ library })], ['cli', new DSLens({ cli })]];
}

/** Compara a API JS e cada cliente solicitado sem imprimir conteúdo remoto ou caminhos. */
async function exercise(resolveSource, fetcher, clients) {
  const reports = [];
  for (const [method, path, expected] of cases) {
    const request = { method, headers: { 'User-Agent': 'DSLens-conformance', Accept: 'application/json' } };
    const source = '$' + '{"' + origin + '";' + JSON.stringify(request) + '}' + path;
    const options = { timeoutMs: 12000, allowedOrigin: origin };
    const started = performance.now();
    let status, requested = false, timeout = false;
    const value = await resolveSource(source, {
      timeoutMs: options.timeoutMs,
      async fetcher(url, init) {
        if (requested || url.href !== origin + '/' || init.method !== method || init.body !== undefined) {
          throw Error('protocol');
        }
        requested = true;
        const response = await fetcher(url, { ...init, redirect: 'error', credentials: 'omit' });
        status = response.status;
        return response;
      },
    }, message => { if (message === 'Source request timed out') timeout = true; });
    if (!requested) throw Error('javascript/' + method + '/protocol');
    if (timeout) throw Error('javascript/' + method + '/timeout');
    if (status !== 200) throw Error('javascript/' + method + '/source/' + (status ?? 'transport'));
    if (value !== expected) throw Error('javascript/' + method + '/result');
    reports.push({ mode: 'javascript', method, durationMs: Math.round(performance.now() - started) });
    for (const [mode, client] of clients) {
      const begin = performance.now();
      const result = client.execute('resolveParserExpression', [source, options]);
      const attempts = result.metadata.attempts;
      if (!result.ok) {
        const cause = { TIMEOUT: 'timeout', FETCH_FAILED: 'transport',
          UNSUPPORTED_CAPABILITY: 'environment' }[result.error.code] ?? 'resolution';
        throw Error(mode + '/' + method + '/' + cause);
      }
      if (result.value !== value || result.metadata.network !== true ||
          attempts?.length !== 1 || attempts[0].mode !== mode || attempts[0].stage !== 'execute') {
        throw Error(mode + '/' + method + '/result');
      }
      reports.push({ mode, method, durationMs: Math.round(performance.now() - begin) });
    }
  }
  return reports;
}

/** O executor oficial seleciona o perfil real. Importar este módulo não faz requisições. */
export async function verifyPublicApi(resolveSource, rust) {
  const clients = rust ? await nativeClients() : [];
  const reports = await exercise(resolveSource, fetch, clients);
  for (const report of reports) console.log(JSON.stringify({ stage: 'https-public', ...report }));
}

/** Exercita o mesmo contrato na suíte padrão, sem DNS ou FFI. */
export async function verifyPublicFixtures(resolveSource) {
  const seen = [];
  const fixture = async (url, init) => {
    seen.push([url.href, init.method, init.redirect, init.credentials]);
    return init.method === 'HEAD' ? new Response(null) :
      Response.json({ current_user_url: origin + '/user' });
  };
  const client = mode => ({ execute(operation, [source, options]) {
    assert.equal(operation, 'resolveParserExpression');
    assert.deepEqual(options, { timeoutMs: 12000, allowedOrigin: origin });
    return { ok: true, value: source.endsWith('.status') ? '200' : origin + '/user',
      metadata: { network: true, attempts: [{ mode, stage: 'execute' }] } };
  } });
  const results = await exercise(resolveSource, fixture, ['library', 'cli'].map(m => [m, client(m)]));
  assert.equal(results.length, 6);
  assert.deepEqual(seen, ['HEAD', 'GET'].map(m => [origin + '/', m, 'error', 'omit']));
  await assert.rejects(exercise(resolveSource, async () => new Response(null, { status: 429 }), []),
    { message: 'javascript/HEAD/source/429' });
  await assert.rejects(exercise(resolveSource, async () => { throw Error('private'); }, []),
    { message: 'javascript/HEAD/source/transport' });
  await assert.rejects(exercise(async () => null, fixture, []),
    { message: 'javascript/HEAD/protocol' });
  await assert.rejects(exercise(resolveSource, async () => Response.json({ current_user_url: 'private' }), []),
    { message: 'javascript/GET/result' });
  await assert.rejects(exercise(resolveSource, fixture, [['cli', client('library')]]),
    { message: 'cli/HEAD/result' });
  const failure = { execute: () => ({ ok: false, error: { code: 'TIMEOUT' }, metadata: {} }) };
  await assert.rejects(exercise(resolveSource, fixture, [['library', failure]]),
    { message: 'library/HEAD/timeout' });
}
