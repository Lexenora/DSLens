/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import sheet from './plugin/dslens-plugin.css';
import { installStyles } from './plugin/styles.js';
export * from './browser.js';
export * from './plugin.js';

export function installPluginStyles(nonce?: string): boolean {
  return (
    typeof Window === 'function' &&
    globalThis instanceof Window &&
    installStyles(document, sheet, nonce)
  );
}
installPluginStyles();
