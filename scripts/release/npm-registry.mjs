/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createHash } from 'node:crypto';
import { packageFilename } from './npm-archive.mjs';

export const registry = 'https://registry.npmjs.org/';

/** O stderr da CLI pode conter segredos. Somente códigos e etapas conhecidos saem do processo. */
export function publishFailure(result) {
  const log = String(result.stderr ?? '');
  const code = /^npm (?:error|ERR!) code (E(?:NEEDAUTH|OTP|401|403|404|409|429|500|502|503|504|INTEGRITY|PUBLISHCONFLICT|USAGE|CONNRESET|TIMEDOUT|PROVENANCE|UNSUPPORTEDPROVIDER))\s*$/mu.exec(log)?.[1]
    ?? (result.error?.code === 'ETIMEDOUT' ? 'ETIMEDOUT' : 'INDETERMINADO');
  const stage = /oidc Failed token exchange request/u.test(log) ? 'OIDC_TROCA_RECUSADA'
    : /oidc Failed to fetch id_token/u.test(log) ? 'OIDC_IDENTIDADE_INDISPONIVEL'
    : /oidc Successfully retrieved and set token/u.test(log) ? 'OIDC_AUTENTICADO'
    : 'OIDC_NAO_CONFIRMADO';
  const hint = ['E401', 'E403', 'E404', 'ENEEDAUTH'].includes(code) || stage === 'OIDC_TROCA_RECUSADA'
    ? ' Confira Lexenora/DSLens, release.yml e o escopo @jeancarloem no vínculo npm ou no NPM_TOKEN.'
    : '';
  return new Error('NPM_ENVIO_FALHOU ' + code + ' ' + stage + '.' + hint);
}

/** O npm negocia OIDC no envio. Testes e preparação não recebem as credenciais. */
export function npmEnvironment(source, publishCI = false) {
  const env = { ...source };
  const token = source.NODE_AUTH_TOKEN || source.NPM_TOKEN;
  const url = source.ACTIONS_ID_TOKEN_REQUEST_URL;
  const request = source.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  for (const key of ['NODE_AUTH_TOKEN', 'NPM_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN',
    'ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_URL']) delete env[key];
  if (!publishCI) return env;
  if (url && request) {
    env.ACTIONS_ID_TOKEN_REQUEST_URL = url;
    env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = request;
  } else if (!token) {
    throw Error('NPM_AUTENTICACAO_AUSENTE: confira id-token: write e o vínculo do workflow no npm');
  }
  if (token) env.NODE_AUTH_TOKEN = token;
  return env;
}

/** Vincula a decisão ao pacote verificado, sem interpretar a tag como um caminho. */
export function candidate(pkg, bytes, tag) {
  const filename = packageFilename(pkg);
  if (tag !== 'v' + pkg.version) throw Error('NPM_TAG_DIVERGENTE');
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw Error('NPM_PACOTE_AUSENTE');
  return Object.freeze({
    name: pkg.name, version: pkg.version, filename,
    integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
  });
}

/** Consulta somente o registro público, sem credenciais, redirecionamentos ou scripts. */
async function lookup(item, request) {
  const url = registry + '@jeancarloem%2Fdslens/' + item.version;
  let response;
  try {
    response = await request(url, {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Error('NPM_REGISTRO_INDISPONIVEL');
  }
  if (response.status === 404) return false;
  if (response.status !== 200) throw Error('NPM_REGISTRO_INDISPONIVEL');
  let found;
  try {
    found = await response.json();
  } catch {
    throw Error('NPM_RESPOSTA_INVALIDA');
  }
  if (found?.name !== item.name || found.version !== item.version ||
      found.dist?.integrity !== item.integrity) throw Error('NPM_VERSAO_DIVERGENTE');
  return true;
}

/** Um resultado ambíguo permite nova consulta, nunca uma segunda escrita automática. */
export async function publishOnce(item, send, request = fetch) {
  if (await lookup(item, request)) return 'existing';
  await send();
  if (!await lookup(item, request)) throw Error('NPM_PUBLICACAO_NAO_CONFIRMADA');
  return 'published';
}
