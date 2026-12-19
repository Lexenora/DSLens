/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import {
  createController,
  type ProcessOptions,
  type RenderResult as InternalResult,
  type Target,
} from './controller.js';
import { createLifecycle, diagnostic } from './lifecycle.js';

export type { PluginOptions } from './host.js';
export type { LoaderFactory } from './view.js';
export type { ProcessOptions, Target } from './controller.js';
export type { PluginRoot, ScanReport } from './lifecycle.js';
export type RenderResult =
  | Extract<InternalResult, { state: 'resolved' }>
  | Readonly<{ state: 'error' | 'disposed'; code: string }>;

export function createPlugin(
  resolveParserExpression: Parameters<typeof createController>[0],
) {
  const runtime = createLifecycle(
    createController(resolveParserExpression),
  );
  const {
    configure,
    scan,
    observe,
    disconnect,
    dispose,
    registerLoader,
    getConfig,
    getLoaders,
    getState,
  } = runtime;

  // Não expor o módulo nem inferir confiança por um manifesto ou objeto global.
  const unavailable = Object.freeze({
    state: 'unavailable',
    code: 'DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED',
  } as const);
  function getFormulaKitProvenance() {
    return unavailable;
  }

  const results = new WeakMap<
    Promise<InternalResult>,
    Promise<RenderResult>
  >();
  /** Preserva a identidade da promessa e publica apenas diagnósticos sanitizados. */
  function process(
    target: Target,
    options?: ProcessOptions,
  ): Promise<RenderResult> {
    const task = runtime.process(target, options);
    const cached = results.get(task);
    if (cached) return cached;
    const published = task.then((result) =>
      result.state === 'resolved' ?
        result
      : Object.freeze({
          state: result.state,
          code: diagnostic(result.code),
        }),
    );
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
