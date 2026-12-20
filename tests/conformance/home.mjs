/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { checkMatrix } from './ci-matrix.mjs';
import { checkViewer } from './suite-viewer.mjs';
import { createPreview } from '../../scripts/site/preview.mjs';
import { execFileSync } from 'node:child_process';
import { compileStyles } from '../../site/styles.mjs';
import { compactHtml } from '../../scripts/site/home-assets.mjs';
import { measureHome, measureQueries } from './home-assets.mjs';
import { readFile } from 'node:fs/promises';
import { resolveEcmascriptPolicy } from '../../scripts/build/ecmascript-target.mjs';
import { createHash } from 'node:crypto';
import { distributionFiles } from '../../scripts/release/distribution.mjs';
import { packageFilename } from '../../scripts/release/npm-archive.mjs';
import { siteInventory, sources } from '../../scripts/site/verify.mjs';

assert.ok(!sources.some(([file]) => file.startsWith('site/operator/')));
const benchmark = 'tests/conformance/query-performance.mjs';
execFileSync(process.execPath, ['--check', benchmark], { windowsHide: true });
assert.throws(() => execFileSync(process.execPath, [benchmark], {
  env: { ...process.env, DSLENS_BROWSER_EXECUTABLE: '' }, stdio: 'pipe', windowsHide: true, timeout: 15000,
}), error => error.status === 1 && error.stderr.toString().includes('Error: DSLENS_BROWSER_EXECUTABLE'));

const { target, module } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--target', target, '--module', module,
  '--lib', target + ',DOM', '--moduleResolution', 'Bundler', '--allowJs', '--noEmit', '--strict',
  '--isolatedModules', '--noImplicitOverride', '--noUncheckedIndexedAccess', '--exactOptionalPropertyTypes',
  '--jsx', 'react', 'site/src/assets/home.ts', 'site/operator/start.ts', 'site/src/assets/ci.ts', 'site/src/assets/suite.ts',
  'site/src/assets/query.ts', 'site/src/assets/url.ts'], { stdio: 'inherit', windowsHide: true });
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
assert.ok(html.includes('href="./demos/url.html"') && html.includes('href="./uso.html"'));
const guide = await read('uso.html');
for (const label of ['Com npm', 'Sem npm', 'JavaScript', 'TypeScript', 'PowerShell', 'Python', 'Rust', 'C++', '>C<'])
  assert.ok(guide.includes(label), label);
assert.ok(guide.includes('&lt;script') && !guide.includes('<script'));
const yamlAsset = await read('assets/yaml.js');
assert.ok(yamlAsset.includes('Copyright Eemeli') && Buffer.byteLength(yamlAsset) < 110000);
assert.match(await read('assets/browser.js'), /import\("\.\/yaml\.js"\)/u);
assert.ok((await read('assets/url.js')).includes('./plugin.js'));
assert.ok(html.includes('href="./suite.html"'));
assert.ok(html.includes('href="./ci.html"'));
const releases = 'https://github.com/Lexenora/DSLens/releases';
assert.deepEqual([...html.matchAll(/href="([^"]+)"/gu)]
  .map(match => match[1]).filter(url => url.startsWith(releases)), [releases + '/latest']);
assert.ok(html.includes('href="https://www.npmjs.com/package/@jeancarloem/dslens"'));
assert.ok(html.includes('.tgz') && html.includes('SHA-256'));
await checkMatrix(await readFile(site + 'assets/ci.js'), await read('ci.html'));
await checkViewer(await readFile(site + 'assets/suite.js'), await read('suite.html'));
assert.match(compileStyles('$size: 20px; a { &:focus { width: $size; } }'), /a:focus\s*\{\s*width: 20px;/u);
assert.throws(() => compileStyles('a { width: $absent; }'));
const css = await read('assets/site.css');
assert.match(css, /min-height:\s*2\.8rem/u);
assert.match(css, /min-width:\s*52rem/u);
assert.doesNotMatch(css, /\$touch|\$wide|sourceMappingURL/u);
const queryCss = await read('assets/query.css');
for (const sheet of [css, queryCss]) {
  assert.match(sheet, /:focus-visible/u);
  assert.match(sheet, /prefers-color-scheme:\s*light/u);
  assert.match(sheet, /min-height:\s*2\.8rem/u);
}
assert.doesNotMatch(queryCss, /#examples|\.grid|#panel/u);
assert.throws(() => compileStyles("@use 'dslens:other';", 'a { color: blue; }'));
assert.throws(() => compileStyles("@use 'dslens:base';"));
console.log('QUERIES_OK', await measureQueries(site));
const main = await read('assets/home.js');
assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/gu)].map(match => match[1]), ['./assets/home.js']);
assert.match(main, /import\("\.\/site\.js"\)/u);
assert.ok(!main.includes('resolveDslData') && !main.includes('resolveParserExpression'));
assert.ok(html.includes('href="#demo"') && html.includes('href="./docs/index.html"'));
assert.ok(html.includes('href="https://jeancarloem.com"') && html.includes('href="https://github.com/Lexenora/DSLens"'));
assert.ok(html.includes('href="./demos/json.html"'));
assert.ok(html.includes('href="./demos/pipeline.html"'));
const json = await read('demos/json.html');
assert.match(json, /<input id="selector"[^>]* list="filters"/u);
assert.ok(json.includes('<datalist id="filters">'));
assert.deepEqual([...json.matchAll(/<option value='([^']+)'/gu)].map(match => match[1]), [
  'all(.users[?(literal(@.name,"a"))]->value)',
  'all(.users[?(!token(@.name,"Ana"))].name)',
]);
const pipeline = await read('demos/pipeline.html');
assert.ok(pipeline.includes("connect-src 'self';") && pipeline.includes('href="../fixtures/users.json"'));
const query = await read('assets/query.js');
assert.doesNotMatch(query, /resolveDslData|resolveParserExpression|innerHTML|eval\(|new Function|fetch\(/u);
assert.match(query, /\.process\(/u);
const panel = await read('assets/site.js');
assert.deepEqual([...panel.matchAll(/from\s*"([^"]+)"/gu)].map(match => match[1]).sort(),
  ['./demo-core.js']);
assert.doesNotMatch(main + panel, /dslens\.browser|DOMParser|resolveDslData|resolveParserExpression/u);
assert.deepEqual(await readFile(site + 'assets/dslens.browser.min.js'),
  await readFile('package/dslens/dist/javascript/browser.min.js'));
assert.doesNotMatch(panel, /innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML/u);
const moduleBytes = await readFile(site + 'assets/demo-core.js');
const { DSLENS_DEMO_EXAMPLES: examples } = await import('data:text/javascript;base64,' + moduleBytes.toString('base64'));
for (const example of examples) {
  if (example.mode === 'source') {
    const xml = example.format === 'xml';
    const live = example.classification === 'live';
    const metadata = example.method === 'HEAD';
    const path = metadata ? 'demos/head.html' : live ? 'demos/github.html' : xml ? 'demos/xml.html' : 'demos/json.html';
    const link = './' + path + (live || metadata ? '' : xml ? '#titulo' : '#ativos');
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
    if (metadata) {
      assert.equal(example.command, '.status');
      assert.ok(page.includes('id="source" data-head href=".' + example.sourceUrl + '"'));
      assert.ok(page.includes('value=".status"') && page.includes('.headers.["content-type"]'));
      assert.ok(page.includes("connect-src 'self';"));
    } else assert.ok(page.includes('id="source" href=".' + example.sourceUrl + '"'));
    if (xml) assert.ok(page.includes('value="' + example.command + '"') && page.includes('.book.@id'));
    if (!metadata) assert.ok(query.includes(example.command) && page.includes("connect-src 'self';"));
  } else assert.equal(html.split('href="#' + example.id + '"').length, 2);
  assert.match(example.sourceUrl, /^\.\/fixtures\/[\w-]+\.(?:xml|json|yaml)$/u);
  const bytes = await read(example.sourceUrl);
  assert.ok(bytes.trim());
  if (['json', 'xml'].includes(example.format)) {
    assert.equal(example.mode, 'source');
    assert.ok(!('data' in example));
    assert.deepEqual(await readFile(site + example.sourceUrl), await readFile('demo/offline/' + example.sourceUrl));
    if (example.format === 'json') assert.equal(JSON.parse(bytes).users.length, 3);
  }
}
const { cold, total } = await measureHome(site);
const literals = text => text.match(/<pre>[\s\S]*?<\/pre>/gu);
assert.deepEqual(literals(html), literals((await readFile('site/src/index.html', 'utf8')).replaceAll('\r\n', '\n')));
const local = await readFile('demo/offline/main.js', 'utf8');
assert.doesNotMatch(local + moduleBytes.toString(), /innerHTML|insertAdjacentHTML|resolveParserExpression|resolveDslData|DOMParser|<catalog/u);
assert.match(local, /await processHost\(host\)/u);
// Os arquivos .js da demo são módulos do navegador, embora a raiz npm seja CommonJS.
assert.match(await readFile('demo/offline/index.html', 'utf8'), /<script type="module" src="\.\/main\.js">/u);
for (const name of ['demo/offline/main.js', 'demo/shared/demo-core.js']) {
  execFileSync(process.execPath, ['--input-type=module', '--check'], {
    input: await readFile(name), windowsHide: true,
  });
}

for (const offline of [false, true]) {
  const server = await createPreview(offline);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const request = (path, method = 'GET') => fetch(origin + path, {
      method, redirect: 'manual', signal: AbortSignal.timeout(5000),
    });
    const start = await request('/');
    assert.equal(start.status, offline ? 307 : 200);
    if (offline) assert.equal(start.headers.get('location'), '/demo/offline/index.html');
    const docs = await request('/docs/');
    assert.equal(docs.status, offline ? 404 : 200);
    if (!offline) {
      const index = await readFile('site/dist/docs/index.html');
      assert.deepEqual(Buffer.from(await docs.arrayBuffer()), index);
      const meta = await request('/docs/', 'HEAD');
      assert.equal(meta.status, 200);
      assert.equal(meta.headers.get('content-length'), String(index.length));
      assert.equal(await meta.text(), '');
    }
    // Resolver a referência real, inclusive quando o site renomeia o módulo ESM.
    const maps = offline ? [
      ['package/dslens/dist/javascript/browser.js', 'browser.js.map'],
      ['package/dslens/dist/javascript/plugin.js', 'plugin.js.map'],
    ] : [
      ['assets/dslens.browser.min.js', 'browser.min.js.map'],
      ['assets/plugin.js', 'plugin.js.map'],
      ['assets/plugin/dslens.browser.min.js', 'dslens.browser.min.js.map'],
      ['assets/plugin/dslens-plugin.browser.min.js', 'dslens-plugin.browser.min.js.map'],
    ];
    for (const [script, name] of maps) {
      const js = await request('/' + script);
      assert.equal(js.status, 200);
      const markers = [...(await js.text()).matchAll(/^\/\/# sourceMappingURL=(\S+)$/gmu)];
      assert.deepEqual(markers.map(match => match[1]), [name]);
      const url = new URL(markers[0][1], js.url);
      const response = await request(url.pathname);
      assert.equal(response.status, 200, url.pathname);
      assert.match(response.headers.get('content-type'), /^application\/json;/u);
      const bytes = await readFile('package/dslens/dist/javascript/' + name);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
      const head = await request(url.pathname, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-length'), String(bytes.length));
      assert.equal(await head.text(), '');
    }
    for (const path of ['/assets/dslens.browser.min.js.map', '/package/dslens/dist/javascript/all-in-one.js.map',
      '/src/ts/core.ts', '/package/dslens/src/core.ts'])
      assert.equal((await request(path)).status, 404);
    const paths = offline ? [
      'demo/offline/index.html', 'demo/offline/main.js', 'demo/offline/style.css', 'demo/shared/demo-core.js',
      'demo/offline/fixtures/users.json', 'demo/offline/fixtures/users.yaml', 'demo/offline/fixtures/catalog.xml',
      'package/dslens/dist/javascript/plugin.js', 'package/dslens/dist/javascript/browser.js',
      'package/dslens/dist/css/dslens-plugin.css',
    ] : ['index.html', 'ci.html', 'assets/ci.js', 'suite.html', 'assets/suite.js', 'assets/suite.css', 'assets/home.js', 'demos/json.html', 'demos/head.html', 'demos/pipeline.html', 'demos/xml.html', 'fixtures/catalog.xml', 'docs/index.html'];
    for (const path of paths) {
      const response = await request('/' + path + '?test=1');
      assert.equal(response.status, 200, path);
      const bytes = await readFile((offline ? '' : 'site/dist/') + path);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
      if (path.endsWith('.js')) assert.match(response.headers.get('content-type'), /^text\/javascript/u);
      if (path.endsWith('.xml')) assert.match(response.headers.get('content-type'), /^application\/xml;/u);
      const head = await request('/' + path, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-length'), String(bytes.length));
      assert.equal(await head.text(), '');
    }
    for (const path of ['/README.md', '/package.json', offline ? '/index.html' : '/demo/offline/index.html'])
      assert.equal((await request(path)).status, 404);
    assert.equal((await request('/', 'POST')).status, 405);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

// Conferir a seleção do produto pelos arquivos do build, sem escrever o manifesto.
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const packageFiles = [...await siteInventory('package/dslens')].map(path => ({ path }));
const preview = (files = packageFiles) => [{ name: pkg.name, version: pkg.version,
  filename: packageFilename(pkg), entryCount: files.length, files }];
const entries = await distributionFiles(pkg, preview());
assert.deepEqual(entries.map(item => item.path), [...new Set(entries.map(item => item.path))].sort());
const offline = entries.filter(item => item.path.startsWith('demo/'));
assert.deepEqual(offline.map(item => item.path), [
  'demo/offline/fixtures/catalog.xml', 'demo/offline/fixtures/users.json', 'demo/offline/fixtures/users.yaml',
  'demo/offline/index.html', 'demo/offline/main.js', 'demo/offline/style.css', 'demo/shared/demo-core.js',
]);
for (const item of offline) {
  const bytes = await readFile(item.path);
  assert.equal(item.size, bytes.length);
  assert.equal(item.sha256, createHash('sha256').update(bytes).digest('hex'));
}
for (const path of ['dist/javascript/plugin.js', 'dist/javascript/browser.js.map', 'dist/css/dslens-plugin.css'])
  await assert.rejects(distributionFiles(pkg, preview(packageFiles.filter(file => file.path !== path))), /MAPA_DEMO/u);
await assert.rejects(distributionFiles(pkg, []), /MAPA_PACOTE/u);

// Testes negativos de divergência de campos no mapa do pacote
const preview0 = preview()[0];
await assert.rejects(distributionFiles(pkg, [{ ...preview0, name: 'outro-nome' }]), /MAPA_PACOTE/u);
await assert.rejects(distributionFiles(pkg, [{ ...preview0, version: pkg.version + '-invalid' }]), /MAPA_PACOTE/u);
await assert.rejects(distributionFiles(pkg, [{ ...preview0, filename: 'outro-filename.tar.gz' }]), /MAPA_PACOTE/u);
await assert.rejects(distributionFiles(pkg, [{ ...preview0, entryCount: preview0.entryCount + 1 }]), /MAPA_PACOTE/u);
await assert.rejects(distributionFiles(pkg, preview(packageFiles.filter(file =>
  file.path !== 'dist/javascript/browser.min.js'))), /MAPA_INVENTARIO/u);
await assert.rejects(distributionFiles(pkg, preview([...packageFiles, { path: 'dist/inexistente.js' }])),
  /MAPA_INVENTARIO/u);
const original = await readFile('demo/shared/demo-core.js');
const catalog = await import('data:text/javascript;base64,' + original.toString('base64'));
assert.deepEqual(examples, catalog.DSLENS_DEMO_EXAMPLES);
for (const item of examples.filter(x => x.mode === 'source'))
  await assert.rejects(catalog.runDslensDemoExample(item), /DEMO_PLUGIN_REQUIRED/u);
console.log('HOME_OK', examples.length, cold, total);
