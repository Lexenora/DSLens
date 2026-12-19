/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { resolveParserExpression } from './browser.js';
import {
  createController,
  type ProcessOptions,
  type RenderResult as InternalResult,
  type Target,
} from './plugin/controller.js';
import { createLifecycle, diagnostic } from './plugin/lifecycle.js';

export type { PluginOptions } from './plugin/host.js';
export type { LoaderFactory } from './plugin/view.js';
export type { ProcessOptions, Target } from './plugin/controller.js';
export type { PluginRoot, ScanReport } from './plugin/lifecycle.js';
export type RenderResult =
  | Extract<InternalResult, { state: 'resolved' }>
  | Readonly<{ state: 'error' | 'disposed'; code: string }>;

const runtime = createLifecycle(
  createController(resolveParserExpression),
);
export const {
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
export function getFormulaKitProvenance() {
  return unavailable;
}

const results = new WeakMap<
  Promise<InternalResult>,
  Promise<RenderResult>
>();
/** Preserva a identidade da promessa e publica apenas diagnósticos sanitizados. */
export function process(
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

if (typeof Window === 'function' && globalThis instanceof Window)
  observe();
