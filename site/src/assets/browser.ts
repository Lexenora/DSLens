/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import type * as Browser from '../../../package/dslens/dist/typescript/browser.js';

// Limitar os bytes já descompactados, inclusive quando o servidor não envia Content-Length.
async function contents(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error('Resposta vazia.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > 1048576) throw Error('A resposta ultrapassa 1 MiB.');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function detect(url: URL, mime: string, text: string) {
  if (/yaml|yml/iu.test(mime) || /\.ya?ml$/iu.test(url.pathname)) return 'YAML';
  if (/xml/iu.test(mime) || /\.xml$/iu.test(url.pathname)) return 'XML';
  if (/json/iu.test(mime) || /\.json$/iu.test(url.pathname)) return 'JSON';
  const first = text.trimStart();
  if (first.startsWith('<')) return 'XML';
  if (/^---|^[\w.-]+\s*:|^-\s/u.test(first)) return 'YAML';
  return 'JSON';
}

export interface RequestInfo {
  query: string;
  preference: string;
  log: string[];
  url?: URL;
  failure?: string;
}

let current: RequestInfo | undefined;
export function selectRequest(request?: RequestInfo) {
  current = request;
}

// Entrada ESM consumida pelo plugin distribuído nesta página. A fachada pública
// do DSLens continua responsável pela gramática, seleção e interpretação de XML.
export async function resolveParserExpression(query: string, options: Browser.ResolveSourceOptions) {
  const core = (window as Window & { DSLens?: typeof Browser }).DSLens;
  const request = current;
  if (!request || request.query !== query || !core || options.signal?.aborted) return null;
  const { log, preference } = request;
  let url: URL;
  try {
    const parsed = core.parseDslExpression(query);
    if (!parsed || parsed.request) throw Error();
    url = new URL(parsed.url);
    if (url.username || url.password || (url.protocol !== 'https:' && url.origin !== location.origin))
      throw Error();
    request.url = url;
  } catch {
    request.failure = 'Use uma URL HTTPS sem credenciais e um seletor válido. A demo aceita apenas GET simples.';
    return null;
  }
  return core.resolveParserExpression(query, {
    ...options,
    fetcher: async (target, init) => {
      try {
        const response = await fetch(target, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer',
          mode: 'cors', headers: { Accept: 'application/json, application/xml, application/yaml, */*;q=0.5' } });
        if (!response.ok) {
          void response.body?.cancel();
          throw Error('A fonte respondeu com HTTP ' + response.status + '.');
        }
        const mime = response.headers.get('content-type') || '';
        const text = await contents(response);
        if (/^(text\/html|application\/xhtml\+xml)\b/iu.test(mime)) throw Error('A fonte retornou HTML.');
        const kind = preference || detect(url, mime, text);
        log.push('HTTP ' + response.status + ' · ' + kind);
        // O próprio núcleo interpreta XML e JSON. Somente o site adapta YAML para dados JSON.
        const data = kind === 'YAML' ? (await import('./yaml.js')).asJSON(text) : text;
        return new Response(data, { headers: { 'Content-Type': kind === 'XML' ? 'application/xml' : 'application/json' } });
      } catch (error) {
        request.failure = error instanceof Error && !(error instanceof TypeError)
          ? error.message : 'Verifique a URL, a rede e a permissão CORS da fonte.';
        throw error;
      }
    },
  }, (message, level) => log.push((level || 'error') + ' · ' + message));
}
