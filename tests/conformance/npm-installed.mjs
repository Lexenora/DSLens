/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF de distribuição §5 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyHead } from './head-http.mjs';

// Esta prova roda na instalação descartável. Não aceitar resolução pela raiz do projeto.
const require = createRequire(import.meta.url);
const name = '@jeancarloem/dslens';
const root = resolve('node_modules', name);
const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const [version, condition] = process.argv.slice(2);
assert.equal(manifest.name, name);
assert.equal(manifest.version, version);
const repository = 'https://github.com/Lexenora/DSLens';
assert.deepEqual(manifest.repository, { type: 'git', url: 'git+' + repository + '.git' });
assert.equal(manifest.bugs, repository + '/issues');
assert.equal(manifest.homepage, repository + '#readme');
for (const path of ['README.md', 'docs/i18n/en-US/README.md', 'docs/i18n/es/README.md']) {
  const readme = await readFile(resolve(root, path), 'utf8');
  assert.ok(readme.includes('[Lexenora/DSLens](' + repository + ')'), path);
}
const components = ['detect', 'resolve-data', 'resolve-source'];
const entries = ['.', './browser', './worker', './server',
  ...components.flatMap(id => ['./components/' + id, './browser/components/' + id])];
const json = ['./manifest', './manifests/plugin', './manifests/components', './build-target',
  ...components.map(id => './manifests/components/' + id)];
assert.deepEqual(Object.keys(manifest.exports).sort(), [...entries, ...json, './all-in-one', './plugin', './plugin.css', './typescript'].sort());
const specifier = key => name + key.slice(1);
const target = path => resolve(root, path);
const record = require(name + '/manifests/plugin');
assert.equal(record.core.version, version);
assert.equal(record.version, version);
assert.equal(record.core.contractVersion, require(name + '/manifest').contractVersion);
assert.equal(record.artifacts.length, 9);
assert.equal(new Set(record.artifacts.map(a => a.entryPoint)).size, 9);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const item of record.artifacts) {
  assert.match(item.entryPoint, /^package\/dslens\/dist\/(?:css\/dslens-plugin\.css|javascript\/[a-z.-]+\.js)$/u);
  const path = target(item.entryPoint.slice('package/dslens/'.length));
  const bytes = await readFile(path);
  assert.equal(bytes.length, item.bytes);
  assert.ok(item.bytes <= item.budgetBytes);
  assert.equal(digest(bytes), item.sha256);
  if (item.sourceMap) assert.equal(digest(await readFile(path + '.map')), item.mapSha256);
  if (item.types) {
    assert.match(item.types, /^package\/dslens\/dist\/typescript\/(?:plugin|all-in-one)\.d\.ts$/u);
    assert.equal(digest(await readFile(target(item.types.slice('package/dslens/'.length)))), item.typesSha256);
  }
}
const types = [];
const pluginSpec = name + '/plugin';
const pluginPath = target('./dist/javascript/plugin.js');
assert.equal(fileURLToPath(import.meta.resolve(pluginSpec)), pluginPath);
const css = './dist/css/dslens-plugin.css';
assert.deepEqual(manifest.sideEffects, ['./dist/javascript/plugin.js', css, './dist/javascript/all-in-one.js']);
assert.equal(fileURLToPath(import.meta.resolve(name + '/plugin.css')), target(css));
const sheet = await readFile(target(css), 'utf8');
assert.equal(sheet, await readFile(target('./src/plugin/dslens-plugin.css'), 'utf8'));
assert.match(sheet, /prefers-reduced-motion:\s*reduce/u);
assert.doesNotMatch(sheet, /@import|url\s*\(|\dpx/iu);
assert.equal(manifest.exports['./plugin'].types, './dist/typescript/plugin.d.ts');
const saved = Object.getOwnPropertyDescriptor(globalThis, 'DSLens');
const plugin = await import(pluginSpec);
assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'DSLens'), saved);
assert.deepEqual(Object.keys(plugin).sort(), [
  'configure', 'disconnect', 'dispose', 'getConfig', 'getFormulaKitProvenance',
  'getLoaders', 'getState', 'observe', 'process', 'registerLoader', 'scan',
]);
assert.equal(plugin.observe(), false);
assert.equal((await plugin.scan()).total, 0);
assert.equal((await plugin.process(null)).code, 'DSLENS_PLUGIN_MARKUP_INVALID_HOST');
assert.equal(plugin.getFormulaKitProvenance().state, 'unavailable');
assert.ok(Object.isFrozen(plugin.getFormulaKitProvenance()));
plugin.disconnect();
const all = await import(name + '/all-in-one');
assert.equal(all.process, plugin.process);
assert.equal(all.resolveParserExpression, (await import(name + '/browser')).resolveParserExpression);
assert.equal(all.installPluginStyles(), false);
assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'DSLens'), saved);
types.push("import { installPluginStyles, getState } from '@jeancarloem/dslens/all-in-one';",
  'const inject: boolean = installPluginStyles("fixture");');
types.push("import { process, scan, type RenderResult, type ScanReport } from '@jeancarloem/dslens/plugin';",
  'declare const host: Element;',
  'const rendering: Promise<RenderResult> = process({ element: host }, { force: true });',
  'const scanning: Promise<ScanReport> = scan(host);');
for (const key of entries) {
  const spec = specifier(key);
  const entry = manifest.exports[key];
  const route = key === '.' ? entry[condition] : entry;
  assert.equal(fileURLToPath(import.meta.resolve(spec)), target(route.import), spec);
  assert.equal(require.resolve(spec), target(route.require), spec);
  assert.equal(Object.keys(entry)[0], 'types');
  assert.equal(entry.default, entry.import);
  assert.ok((await readFile(target(entry.types), 'utf8')).trim(), spec);
  types.push('import * as m' + types.length + ' from ' + JSON.stringify(spec) + ';');
  const esm = await import(spec);
  const cjs = require(spec);
  assert.deepEqual(Object.keys(esm).sort(), Object.keys(cjs).sort(), spec);
  for (const api of [esm, cjs]) {
    const facade = !key.includes('/components/');
    if (facade || key.endsWith('/detect')) {
      assert.equal(api.hasParserExpression('texto'), false);
      assert.equal(api.parseDslExpression('texto'), null);
    }
    if (facade || key.endsWith('/resolve-data')) {
      assert.equal(api.resolveDslData({ a: 7 }, '.a'), '7');
      assert.equal(api.resolveDslData({}, '.a'), null);
      assert.equal(typeof api.toDslResult, 'function');
    }
    if (key === './worker' || (key === '.' && condition === 'worker')) {
      assert.deepEqual(api.resolveWorkerRequest({ id: 'x', data: { a: 4 }, path: '.a' }),
        { id: 'x', value: '4' });
    } else if (facade || key.endsWith('/resolve-source')) {
      await verifyHead(api.resolveParserExpression);
    }
  }
}
for (const key of json) {
  const spec = specifier(key);
  assert.equal(require.resolve(spec), target(manifest.exports[key]));
  const loaded = await import(spec, { with: { type: 'json' } });
  assert.deepEqual(loaded.default, require(spec));
  if (key === './manifests/components') assert.ok(Array.isArray(loaded.default.components));
}
assert.equal(require.resolve(name + '/typescript'), target('./src/index.ts'));
assert.throws(() => require.resolve(name + '/dist/javascript/index.js'),
  { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
types.push("import { resolveDslData } from '@jeancarloem/dslens/typescript';",
  "const result: string | null = resolveDslData({ a: 7 }, '.a');");
await writeFile('consumer.mts', types.join('\n') + '\n');
console.log('DSLENS_INSTALLED_OK', condition, entries.length, json.length, 'typescript', 'plugin-esm');
