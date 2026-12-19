/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { resolveDslData } from '../../package/dslens/dist/javascript/browser.js';
const value = resolveDslData({ items: [{ name: 'stable', url: 'https://example.test/app' }] }, '.items[@name="stable"].url');
const output = document.querySelector('#result');
output.textContent = value === 'https://example.test/app' ? 'PASS' : `FAIL:${value}`;
document.documentElement.dataset.dslensResult = output.textContent;
