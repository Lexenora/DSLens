/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { compileStyles } from '../../site/styles.mjs';
import { compactHtml } from '../../scripts/site/home-assets.mjs';
import { measureHome } from './home-assets.mjs';
import { readFile } from 'node:fs/promises';
import { resolveEcmascriptPolicy } from '../../scripts/build/ecmascript-target.mjs';

const { target, module } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--target', target, '--module', module,
  '--lib', target + ',DOM', '--moduleResolution', 'Bundler', '--allowJs', '--noEmit', '--strict',
  '--isolatedModules', '--noImplicitOverride', '--noUncheckedIndexedAccess', '--exactOptionalPropertyTypes',
  '--jsx', 'react', 'site/src/assets/home.ts', 'site/src/assets/query.ts'], { stdio: 'inherit', windowsHide: true });
for (const tag of ['pre', 'textarea', 'script', 'style', 'template']) {
  const literal = '<' + tag + ' class="sample">\n  x = 1;\n</' + tag + '>';
  assert.equal(compactHtml('  ' + literal), literal);
  const markup = literal.replace('x = 1;', '<b>DSLens</b>');
  assert.equal(compactHtml('  ' + markup), markup);
  assert.throws(() => compactHtml(markup.split('</' + tag)[0]), /SITE_LITERAL/u);
}
const nested = '<template><TEMPLATE>abc</TEMPLATE>\n    <p>ok</p>\n  </template>';
assert.equal(compactHtml(nested + '\n  <p>fora</p>'), nested + '\n<p>fora</p>');
const raw = '<script>const example = "<template>";\n  </script>';
assert.equal(compactHtml(raw), raw);
assert.throws(() => compactHtml('<template><pre></template></pre>'), /SITE_LITERAL/u);
const site = 'site/dist/';
const read = path => readFile(site + path, 'utf8');
const html = await read('index.html');
assert.match(compileStyles('$size: 20px; a { &:focus { width: $size; } }'), /a:focus\s*\{\s*width: 20px;/u);
assert.throws(() => compileStyles('a { width: $absent; }'));
const css = await read('assets/site.css');
assert.match(css, /min-height:\s*2\.8rem/u);
assert.match(css, /min-width:\s*52rem/u);
assert.doesNotMatch(css, /\$touch|\$wide|sourceMappingURL/u);
const main = await read('assets/home.js');
assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/gu)].map(match => match[1]), ['./assets/home.js']);
assert.match(main, /import\("\.\/site\.js"\)/u);
assert.ok(!main.includes('resolveDslData') && !main.includes('resolveParserExpression'));
assert.ok(html.includes('href="#demo"') && html.includes('href="./docs/index.html"'));
assert.ok(html.includes('href="https://jeancarloem.com"') && html.includes('href="https://github.com/Lexenora/DSLens"'));
assert.ok(html.includes('href="./demos/json.html"'));
const query = await read('assets/query.js');
assert.doesNotMatch(query, /resolveDslData|resolveParserExpression|innerHTML|eval\(|new Function|fetch\(/u);
assert.match(query, /\.process\(/u);
const panel = await read('assets/site.js');
assert.deepEqual([...panel.matchAll(/from\s*"([^"]+)"/gu)].map(match => match[1]).sort(),
  ['./demo-core.js', './dslens.browser.min.js']);
assert.doesNotMatch(panel, /innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML/u);
const moduleBytes = await readFile(site + 'assets/demo-core.js');
const { DSLENS_DEMO_EXAMPLES: examples } = await import('data:text/javascript;base64,' + moduleBytes.toString('base64'));
for (const example of examples) {
  if (example.format === 'json') {
    const live = example.classification === 'live';
    const path = live ? 'demos/github.html' : 'demos/json.html';
    const link = './' + path + (live ? '' : '#ativos');
    assert.ok(html.includes('id="' + example.id + '" href="' + link + '"'));
    const page = await read(path);
    assert.deepEqual([...page.matchAll(/<script[^>]*src="([^"]+)"/gu)].map(match => match[1]), [
      '../assets/plugin/dslens.browser.min.js', '../assets/plugin/dslens-plugin.browser.min.js', '../assets/query.js',
    ]);
    if (live) {
      assert.equal(example.sourceUrl, 'https://api.github.com/repos/Lexenora/DSLens');
      assert.ok(page.includes('id="source" href="' + example.sourceUrl + '"'));
      assert.equal(example.command, '$' + '{' + JSON.stringify(example.sourceUrl) + '}.license.spdx_id');
      assert.ok(page.includes('connect-src https://api.github.com;') && page.includes('content="no-referrer"'));
      assert.ok(!html.includes('api.github.com'));
      continue;
    }
    assert.ok(query.includes(example.command) && page.includes("connect-src 'self';"));
  } else assert.equal(html.split('href="#' + example.id + '"').length, 2);
  assert.match(example.sourceUrl, /^\.\/fixtures\/[\w-]+\.(?:xml|json|yaml)$/u);
  const bytes = await read(example.sourceUrl);
  assert.ok(bytes.trim());
  if (example.format === 'json') {
    assert.equal(example.mode, 'source');
    assert.ok(!('data' in example));
    assert.deepEqual(await readFile(site + example.sourceUrl), await readFile('demo/offline/' + example.sourceUrl));
    assert.equal(JSON.parse(bytes).users.length, 3);
  }
  if (example.format === 'xml') assert.equal(bytes.trim(), example.data);
}
const { cold, total } = await measureHome(site);
const literals = text => text.match(/<pre>[\s\S]*?<\/pre>/gu);
assert.deepEqual(literals(html), literals((await readFile('site/src/index.html', 'utf8')).replaceAll('\r\n', '\n')));
const local = await readFile('demo/offline/main.js', 'utf8');
assert.doesNotMatch(local, /innerHTML|insertAdjacentHTML|resolveParserExpression/u);
assert.match(local, /await processHost\(host\)/u);
const original = await readFile('demo/shared/demo-core.js');
const catalog = await import('data:text/javascript;base64,' + original.toString('base64'));
assert.deepEqual(examples, catalog.DSLENS_DEMO_EXAMPLES);
console.log('HOME_OK', examples.length, cold, total);
