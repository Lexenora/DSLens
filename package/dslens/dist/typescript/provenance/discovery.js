/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
function unavailable(code) {
    return { state: 'unavailable', code };
}
// Limites locais da descoberta. Um único prazo cobre todas as fontes.
function settings(config) {
    const { sources, timeoutMs, maxBytes, signal } = config;
    if (!Array.isArray(sources))
        return;
    const count = sources.length;
    if (!Number.isSafeInteger(timeoutMs) ||
        timeoutMs < 1 ||
        timeoutMs > 60_000 ||
        !Number.isSafeInteger(maxBytes) ||
        maxBytes < 1 ||
        maxBytes > 1_048_576 ||
        (signal !== undefined && !(signal instanceof AbortSignal)) ||
        !Number.isSafeInteger(count) ||
        count < 1 ||
        count > 8)
        return;
    const urls = new Set();
    // Capturar uma vez, sem iteradores redefinidos, lacunas ou getters.
    for (let i = 0; i < count; i++) {
        const entry = Object.getOwnPropertyDescriptor(sources, i);
        if (!entry ||
            !Object.prototype.hasOwnProperty.call(entry, 'value'))
            return;
        const source = entry.value;
        if (typeof source !== 'string' ||
            source.length > 4096 ||
            !/^https:\/\/[^/]/i.test(source) ||
            /[\\?#@\s\u0000-\u001f\u007f]/.test(source))
            return;
        const url = new URL(source);
        if (url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            urls.has(url.href))
            return;
        urls.add(url.href);
    }
    return { urls, timeoutMs, maxBytes, signal };
}
/** Recusa o corpo antes de materializar um documento maior que o orçamento. */
async function readCopy(response, source, maxBytes, signal, deadline) {
    const reader = response.body?.getReader();
    if (!reader)
        return 'SOURCE_UNAVAILABLE';
    const cancel = () => {
        void reader.cancel().catch(() => { });
    };
    signal.addEventListener('abort', cancel, { once: true });
    let finished = false;
    try {
        if (signal.aborted ||
            response.status !== 200 ||
            response.redirected ||
            (response.url && response.url !== source))
            return 'SOURCE_UNAVAILABLE';
        const length = response.headers.get('content-length');
        if (length !== null) {
            if (!/^\d+$/.test(length))
                return 'INVALID_DOCUMENT';
            if (Number(length) > maxBytes)
                return 'SIZE_LIMIT';
        }
        const buffer = new Uint8Array(maxBytes);
        let size = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (signal.aborted)
                return 'CANCELLED';
            if (performance.now() >= deadline)
                return 'TIMEOUT';
            if (done)
                break;
            if (!value.byteLength)
                return 'INVALID_DOCUMENT';
            if (value.byteLength > maxBytes - size)
                return 'SIZE_LIMIT';
            buffer.set(value, size);
            size += value.byteLength;
        }
        finished = true;
        const bytes = buffer.subarray(0, size);
        // Triagem sintática apenas. Não interpretar chaves ou executar conteúdo.
        try {
            const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
            if (!parsed ||
                typeof parsed !== 'object' ||
                Array.isArray(parsed))
                return 'INVALID_DOCUMENT';
        }
        catch {
            return 'INVALID_DOCUMENT';
        }
        return bytes;
    }
    finally {
        signal.removeEventListener('abort', cancel);
        if (!finished)
            cancel();
        reader.releaseLock();
    }
}
async function compareCopies(urls, maxBytes, signal, deadline, request) {
    let first;
    for (const url of urls) {
        if (signal.aborted)
            return unavailable('CANCELLED');
        if (performance.now() >= deadline)
            return unavailable('TIMEOUT');
        const response = await request(url, {
            method: 'GET',
            mode: 'cors',
            credentials: 'omit',
            cache: 'no-store',
            redirect: 'error',
            referrerPolicy: 'no-referrer',
            signal,
        });
        const copy = await readCopy(response, url, maxBytes, signal, deadline);
        if (performance.now() >= deadline)
            return unavailable('TIMEOUT');
        if (typeof copy === 'string')
            return unavailable(copy);
        // Antes de conhecer a canonicalização, nem diferenças de espaço são ignoradas.
        if (first &&
            (copy.length !== first.length ||
                first.some((b, i) => b !== copy[i]))) {
            return unavailable('DIVERGENT_SOURCES');
        }
        first = copy;
    }
    // Sem âncora independente não há verificação positiva, persistência ou handle.
    return {
        state: 'discovered-unvalidated',
        code: 'TRUST_ANCHOR_REQUIRED',
    };
}
/** Descobre cópias sem expor URL, corpo ou exceção do transporte no diagnóstico. */
export async function discoverHistory(config, request = globalThis.fetch) {
    let options;
    try {
        options = settings(config);
    }
    catch {
        return unavailable('INVALID_CONFIGURATION');
    }
    if (!options)
        return unavailable('INVALID_CONFIGURATION');
    const { urls, maxBytes, timeoutMs, signal } = options;
    if (signal?.aborted)
        return unavailable('CANCELLED');
    const controller = new AbortController();
    let stop;
    const stopped = new Promise((resolve) => {
        stop = (reason) => {
            resolve(unavailable(reason));
            controller.abort();
        };
    });
    const cancel = () => stop('CANCELLED');
    const deadline = performance.now() + timeoutMs;
    const timer = setTimeout(() => stop('TIMEOUT'), timeoutMs);
    try {
        signal?.addEventListener('abort', cancel, { once: true });
        return await Promise.race([
            stopped,
            compareCopies(urls, maxBytes, controller.signal, deadline, request),
        ]);
    }
    catch {
        return unavailable('SOURCE_UNAVAILABLE');
    }
    finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
    }
}
//# sourceMappingURL=discovery.js.map