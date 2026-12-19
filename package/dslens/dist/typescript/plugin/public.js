/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createController, } from './controller.js';
import { createLifecycle, diagnostic } from './lifecycle.js';
export function createPlugin(resolveParserExpression) {
    const runtime = createLifecycle(createController(resolveParserExpression));
    const { configure, scan, observe, disconnect, dispose, registerLoader, getConfig, getLoaders, getState, } = runtime;
    // Não expor o módulo nem inferir confiança por um manifesto ou objeto global.
    const unavailable = Object.freeze({
        state: 'unavailable',
        code: 'DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED',
    });
    function getFormulaKitProvenance() {
        return unavailable;
    }
    const results = new WeakMap();
    /** Preserva a identidade da promessa e publica apenas diagnósticos sanitizados. */
    function process(target, options) {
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
    return Object.freeze({
        configure,
        scan,
        observe,
        disconnect,
        dispose,
        registerLoader,
        getConfig,
        getLoaders,
        getState,
        process,
        getFormulaKitProvenance,
    });
}
//# sourceMappingURL=public.js.map