/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolveEcmascriptPolicy } from '../../scripts/build/ecmascript-target.mjs';

const { target, module } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--target', target, '--module', module,
  '--lib', target + ',DOM', '--moduleResolution', 'Bundler', '--allowJs', '--noEmit', '--strict',
  '--isolatedModules', '--noImplicitOverride', '--noUncheckedIndexedAccess', '--exactOptionalPropertyTypes',
  '--skipLibCheck', 'site/src/assets/home.ts'], { stdio: 'inherit', windowsHide: true });
const site = 'site/dist/';
const read = path => readFile(site + path, 'utf8');
const html = await read('index.html');
const main = await read('assets/home.js');
assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/gu)].map(match => match[1]), ['./assets/home.js']);
assert.match(main, /import\("\.\/site\.js"\)/u);
assert.ok(!main.includes('resolveDslData') && !main.includes('resolveParserExpression'));
assert.ok(html.includes('href="#demo"') && html.includes('href="./docs/index.html"'));
assert.ok(html.includes('href="https://jeancarloem.com"') && html.includes('href="https://github.com/Lexenora/DSLens"'));
const moduleBytes = await readFile(site + 'assets/demo-core.js');
const { DSLENS_DEMO_EXAMPLES: examples } = await import('data:text/javascript;base64,' + moduleBytes.toString('base64'));
for (const example of examples) {
  assert.equal(html.split('href="#' + example.id + '"').length, 2);
  if (example.classification === 'live') continue;
  assert.match(example.sourceUrl, /^\.\/fixtures\/[\w-]+\.(?:xml|json|yaml)$/u);
  const bytes = await read(example.sourceUrl);
  assert.ok(bytes.trim());
  if (example.format === 'json') assert.deepEqual(JSON.parse(bytes), example.data);
  if (example.format === 'xml') assert.equal(bytes.trim(), example.data);
}
console.log('HOME_OK', examples.length);
