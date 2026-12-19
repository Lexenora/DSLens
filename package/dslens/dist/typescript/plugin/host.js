/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { parseOptionsObject, parsePipeline, } from './pipeline.js';
export const defaults = Object.freeze({
    placeholder: true,
    loading: true,
    loadingPosition: 'after',
    loader: 'default',
    pipeline: null,
    timeoutMs: 30000,
    errorMode: 'preserve',
    observe: true,
    accessibility: false,
    formulaKitPolicy: 'ignore',
    formulaKitFallback: '[error]',
});
function error(code) {
    return { ok: false, code };
}
/** O nome é uma chave de registro, nunca um seletor ou HTML. */
export function loaderName(value) {
    return (typeof value === 'string' &&
        /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value) &&
        value !== 'constructor' &&
        value !== 'prototype');
}
function valid(key, value) {
    switch (key) {
        case 'loading':
        case 'placeholder':
        case 'observe':
        case 'accessibility':
            return typeof value === 'boolean';
        case 'loadingPosition':
            return value === 'before' || value === 'after';
        case 'loader':
            return loaderName(value);
        case 'timeoutMs':
            return (typeof value === 'number' &&
                Number.isSafeInteger(value) &&
                value >= 1 &&
                value <= 60000);
        case 'errorMode':
            return (value === 'preserve' ||
                value === 'empty' ||
                value === 'message');
        case 'formulaKitPolicy':
            return value === 'fail' || value === 'ignore';
        case 'formulaKitFallback':
            return typeof value === 'string' && value.length <= 4096;
        default:
            return false;
    }
}
/** Validar inclusive as camadas sobrepostas. Nunca invocar getters da configuração. */
export function resolveOptions(attribute, global = {}, manual = {}) {
    try {
        const host = attribute === null ? {} : parseOptionsObject(attribute);
        const result = { ...defaults };
        let pipeline = null;
        for (const layer of [global, host, manual]) {
            if (!layer || typeof layer !== 'object' || Array.isArray(layer))
                return error('INVALID_OPTIONS');
            const proto = Object.getPrototypeOf(layer);
            if (proto !== null && Object.getPrototypeOf(proto) !== null)
                return error('INVALID_OPTIONS');
            for (const key of Reflect.ownKeys(layer)) {
                if (typeof key !== 'string')
                    return error('INVALID_OPTIONS');
                const entry = Object.getOwnPropertyDescriptor(layer, key);
                if (!entry?.enumerable ||
                    !Object.prototype.hasOwnProperty.call(entry, 'value'))
                    return error('INVALID_OPTIONS');
                const value = entry.value;
                if (key === 'pipeline') {
                    pipeline = value === null ? null : parsePipeline(value);
                    if (value !== null && !pipeline)
                        return error('INVALID_PIPELINE');
                }
                else if (!valid(key, value))
                    return error('INVALID_OPTIONS');
                Object.defineProperty(result, key, { value });
            }
        }
        return Object.freeze({
            ok: true,
            options: Object.freeze(result),
            pipeline,
        });
    }
    catch {
        return error('INVALID_OPTIONS');
    }
}
function span(element) {
    return (element.localName === 'span' &&
        element.namespaceURI === 'http://www.w3.org/1999/xhtml');
}
/** Inspeção sem mutação. A identidade dos nós é preservada entre realms. */
export function inspectHost(element, global, manual, expression) {
    try {
        if (!span(element) ||
            !element.hasAttribute('data-dslens-plugin') ||
            element.hasAttribute('data-dslens-result'))
            return error('INVALID_HOST');
        // Um slot substituível não pode conter a execução de outro host.
        if (element.parentElement?.closest('[data-dslens-result]'))
            return error('INVALID_HOST');
        const slots = element.querySelectorAll(':scope > [data-dslens-result]');
        const slot = slots.item(0);
        if (slots.length !== 1 ||
            !slot ||
            !span(slot) ||
            slot.hasAttribute('data-dslens-plugin') ||
            slot.querySelector('[data-dslens-plugin], [data-dslens-result]'))
            return error('INVALID_SLOT');
        const source = expression === undefined ?
            element.getAttribute('data-dslens-expression')
            : expression;
        if (typeof source !== 'string' || !source.trim())
            return error('INVALID_EXPRESSION');
        const settings = resolveOptions(element.getAttribute('data-dslens-options'), global, manual);
        if (!settings.ok)
            return settings;
        return Object.freeze({ ...settings, slot, expression: source });
    }
    catch {
        return error('INVALID_HOST');
    }
}
//# sourceMappingURL=host.js.map