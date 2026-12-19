/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { resolveParserExpression } from './browser.js';
import { createController, } from './plugin/controller.js';
import { createLifecycle, diagnostic } from './plugin/lifecycle.js';
const runtime = createLifecycle(createController(resolveParserExpression));
export const { configure, scan, observe, disconnect, dispose, registerLoader, getConfig, getLoaders, getState, } = runtime;
// Não expor o módulo nem inferir confiança por um manifesto ou objeto global.
const unavailable = Object.freeze({
    state: 'unavailable',
    code: 'DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED',
});
export function getFormulaKitProvenance() {
    return unavailable;
}
const results = new WeakMap();
/** Preserva a identidade da promessa e publica apenas diagnósticos sanitizados. */
export function process(target, options) {
    const task = runtime.process(target, options);
    const cached = results.get(task);
    if (cached)
        return cached;
    const published = task.then((result) => result.state === 'resolved' ?
        result
        : Object.freeze({
            state: result.state,
            code: diagnostic(result.code),
        }));
    results.set(task, published);
    return published;
}
if (typeof Window === 'function' && globalThis instanceof Window)
    observe();
//# sourceMappingURL=plugin.js.map