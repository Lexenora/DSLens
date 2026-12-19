/*
 * Origem: https://github.com/jcempro/DSLens
 * Autor: JeanCarloEM - https://jeancarloem.com
 * Licença: MPL-2.0 - https://mozilla.org/MPL/2.0/
 * Resumo: uso, cópia, modificação e distribuição conforme a MPL-2.0.
 */
export * from './index.js';
import { parseDslExpression, compileSelector, } from './core.js';
const privateHeader = /^(?:authorization|proxy-authorization|cookie|set-cookie2?)$/iu;
function notify(callback, message, severity = 'error') {
    try {
        callback?.(message, severity);
    }
    catch {
        // A telemetria é opcional e não interfere na resolução.
    }
}
function readMetadata(response, sensitiveNames) {
    const headers = Object.create(null);
    response.headers.forEach((value, name) => {
        const key = name.toLowerCase();
        if (!privateHeader.test(key) && !sensitiveNames.has(key))
            headers[key] = value;
    });
    const metadata = { status: response.status, headers };
    if (typeof response.statusText === 'string')
        metadata.statusText = response.statusText;
    if (typeof response.redirected === 'boolean')
        metadata.redirected = response.redirected;
    if (response.url) {
        const url = new URL(response.url);
        // O redirect pode acrescentar credenciais, query assinada ou fragmento privado.
        if (url.protocol === 'http:' || url.protocol === 'https:')
            metadata.url = url.origin + url.pathname;
    }
    return metadata;
}
/** Resolve JSON em GET/POST e somente os metadados observáveis no modo HEAD. */
export async function resolveParserExpression(source, options = {}, callback) {
    const expression = parseDslExpression(source);
    if (!expression) {
        notify(callback, 'Invalid DSL expression');
        return null;
    }
    const select = compileSelector(expression.path, callback);
    if (!select)
        return null;
    const request = expression.request;
    const metadataOnly = request?.method === 'HEAD';
    const controller = new AbortController();
    const abort = () => controller.abort();
    const started = Date.now();
    let timedOut = false;
    const timeout = setTimeout(() => {
        timedOut = true;
        abort();
    }, options.timeoutMs ?? 30_000);
    const external = options.signal;
    if (external?.aborted)
        abort();
    else
        external?.addEventListener('abort', abort, { once: true });
    try {
        if (controller.signal.aborted)
            throw new Error('aborted');
        const url = new URL(expression.url);
        for (const [key, value] of Object.entries(request?.query ?? {}))
            url.searchParams.append(key, String(value));
        const headers = new Headers({ accept: 'application/json' });
        const sensitiveNames = new Set();
        for (const [key, value] of Object.entries(request?.headers ?? {})) {
            if (privateHeader.test(key) || typeof value !== 'string')
                sensitiveNames.add(key.toLowerCase());
            const resolved = typeof value === 'string' ? value : options.env?.[value.env];
            if (typeof resolved !== 'string') {
                notify(callback, 'Environment value unavailable');
                return null;
            }
            headers.set(key, resolved);
        }
        let body;
        if (request?.body) {
            const { encoding, value } = request.body;
            if (encoding === 'json') {
                body = JSON.stringify(value);
                if (!headers.has('content-type'))
                    headers.set('content-type', 'application/json');
            }
            else if (encoding === 'form') {
                if (!value || typeof value !== 'object')
                    return null;
                body = new URLSearchParams(Object.entries(value).map(([k, v]) => [k, String(v)])).toString();
                if (!headers.has('content-type'))
                    headers.set('content-type', 'application/x-www-form-urlencoded');
            }
            else
                body = String(value);
        }
        const privatePost = metadataOnly && (body !== undefined || sensitiveNames.size > 0);
        const response = await (options.fetcher ?? fetch)(url, {
            method: privatePost ? 'POST' : request?.method ?? 'GET',
            signal: controller.signal,
            headers,
            ...(body === undefined ? {} : { body }),
            redirect: privatePost || sensitiveNames.size ? 'error' : 'follow',
        });
        if (metadataOnly) {
            try {
                const metadata = readMetadata(response, sensitiveNames);
                if (!privatePost && (response.status === 405 || response.status === 501))
                    notify(callback, 'HEAD unsupported by endpoint', 'warning');
                notify(callback, `Metadata received in ${Date.now() - started} ms`, 'info');
                return select(metadata);
            }
            finally {
                if (response.body) {
                    try {
                        void response.body.cancel().catch(() => { });
                    }
                    catch {
                        // Um stream já encerrado mantém seus metadados válidos.
                    }
                    notify(callback, 'Response body cancellation requested', 'info');
                }
                else
                    notify(callback, 'Response body absent', 'info');
            }
        }
        if (!response.ok) {
            notify(callback, 'Source request failed');
            return null;
        }
        return select(await response.json());
    }
    catch {
        let reason = 'Source resolution failed';
        if (controller.signal.aborted)
            reason = timedOut ? 'Source request timed out' : 'Source request aborted';
        notify(callback, reason);
        return null;
    }
    finally {
        clearTimeout(timeout);
        external?.removeEventListener('abort', abort);
    }
}
//# sourceMappingURL=browser.js.map