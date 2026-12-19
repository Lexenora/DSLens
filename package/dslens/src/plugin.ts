/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { resolveParserExpression } from './browser.js';
import { createPlugin } from './plugin/public.js';
export type {
  PluginOptions,
  LoaderFactory,
  ProcessOptions,
  Target,
  PluginRoot,
  ScanReport,
  RenderResult,
} from './plugin/public.js';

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
  process,
  getFormulaKitProvenance,
} = createPlugin(resolveParserExpression);

if (typeof Window === 'function' && globalThis instanceof Window)
  observe();
