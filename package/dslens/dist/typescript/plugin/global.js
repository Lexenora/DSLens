function own(target, key) {
    return Object.getOwnPropertyDescriptor(target, key)?.value;
}
function compatible(candidate, version) {
    if (!candidate ||
        typeof candidate !== 'object' ||
        own(candidate, 'version') !== version)
        return false;
    return [
        'resolveParserExpression',
        'resolveDslData',
        'parseDslExpression',
        'hasParserExpression',
        'toDslResult',
    ].every((name) => typeof own(candidate, name) === 'function');
}
function warn() {
    try {
        console.warn('DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE');
    }
    catch { }
}
/** Não substituir namespace incompatível ou executar propriedades de acesso. */
export function publishCore(version, browser) {
    try {
        if (!('DSLens' in globalThis)) {
            Object.defineProperty(globalThis, 'DSLens', {
                value: { ...browser, version },
                configurable: true,
                enumerable: true,
                writable: true,
            });
        }
        return compatible(own(globalThis, 'DSLens'), version);
    }
    catch {
        return false;
    }
}
export function registerGlobal(version, create) {
    function start() {
        try {
            const core = own(globalThis, 'DSLens');
            if (!compatible(core, version))
                return false;
            if ('browserPlugin' in core) {
                const current = own(core, 'browserPlugin');
                return (!!current &&
                    typeof current === 'object' &&
                    [
                        'process',
                        'scan',
                        'observe',
                        'disconnect',
                        'dispose',
                        'configure',
                        'registerLoader',
                        'getConfig',
                        'getLoaders',
                        'getState',
                        'getFormulaKitProvenance',
                    ].every((key) => typeof own(current, key) === 'function'));
            }
            const plugin = create(core.resolveParserExpression);
            Object.defineProperty(core, 'browserPlugin', {
                value: plugin,
                enumerable: true,
                configurable: true,
            });
            plugin.observe();
            return true;
        }
        catch {
            return false;
        }
    }
    if (start())
        return true;
    warn();
    // O script já carregado pode ser reativado quando a dependência chegar.
    const script = document.currentScript;
    if (script) {
        const retry = () => {
            if (start())
                script.removeEventListener('dslens:init', retry);
            else
                warn();
        };
        script.addEventListener('dslens:init', retry);
    }
    return false;
}
//# sourceMappingURL=global.js.map