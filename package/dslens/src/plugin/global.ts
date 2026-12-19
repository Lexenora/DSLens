/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import type * as Browser from '../browser.js';
import type { createPlugin } from './public.js';

type Core = typeof Browser & { readonly version: string };
function own(target: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(target, key)?.value;
}
function compatible(
  candidate: unknown,
  version: string,
): candidate is Core {
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    own(candidate, 'version') !== version
  )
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
  } catch {}
}

/** Não substituir namespace incompatível ou executar propriedades de acesso. */
export function publishCore(
  version: string,
  browser: typeof Browser,
) {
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
  } catch {
    return false;
  }
}

export function registerGlobal(
  version: string,
  create: typeof createPlugin,
) {
  function start() {
    try {
      const core = own(globalThis, 'DSLens');
      if (!compatible(core, version)) return false;
      if ('browserPlugin' in core) {
        const current = own(core, 'browserPlugin');
        return (
          !!current &&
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
          ].every((key) => typeof own(current, key) === 'function')
        );
      }
      const plugin = create(core.resolveParserExpression);
      Object.defineProperty(core, 'browserPlugin', {
        value: plugin,
        enumerable: true,
        configurable: true,
      });
      plugin.observe();
      return true;
    } catch {
      return false;
    }
  }
  if (start()) return true;
  warn();
  // O script já carregado pode ser reativado quando a dependência chegar.
  const script = document.currentScript;
  if (script) {
    const retry = () => {
      if (start()) script.removeEventListener('dslens:init', retry);
      else warn();
    };
    script.addEventListener('dslens:init', retry);
  }
  return false;
}
