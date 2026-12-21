/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import ts from 'typescript';

const reference = 'docs/rcf/browser-plugin.md';
const name = '@jeancarloem/dslens';
const base = 'package/dslens/dist/';
const sha = (bytes) =>
  createHash('sha256').update(bytes).digest('hex');
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const byId = (a, b) =>
  a.id < b.id ? -1
  : a.id > b.id ? 1
  : 0;
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}

// Caminhos da matriz local. O manifesto não fornece caminhos para leitura.
const files = [
  ['plugin-esm', 'plugin.js', 'ESM', ['javascript-browser']],
  [
    'plugin-esm-all',
    'all-in-one.js',
    'ESM',
    ['javascript-browser', 'plugin-esm'],
  ],
  ['plugin-css', 'dslens-plugin.css', 'CSS', []],
  ...['dslens', 'dslens-plugin', 'dslens-all'].flatMap((stem) =>
    ['', '.min'].map((min) => [
      'plugin-global-' +
        (stem === 'dslens' ? 'core' : stem.slice(7)) +
        (min ? '-min' : ''),
      stem + '.browser' + min + '.js',
      'IIFE',
      stem === 'dslens-plugin' ? ['plugin-global-core'] : [],
    ]),
  ),
];
// Primeiro baseline em f185e17. Uma nova medição não aumenta os limites.
const limits = {
  'plugin-css': 1744,
  'plugin-esm': 30141,
  'plugin-esm-all': 2943,
  'plugin-global-all': 65673,
  'plugin-global-all-min': 32251,
  'plugin-global-core': 30589,
  'plugin-global-core-min': 13615,
  'plugin-global-plugin': 33166,
  'plugin-global-plugin-min': 16885,
};
async function artifact(
  [id, file, format, externalDependencies],
  target,
  projected,
) {
  const css = format === 'CSS';
  const entryPoint = base + (css ? 'css/' : 'javascript/') + file;
  const load = path => projected?.get(path) ?? readFile(path);
  const bytes = await load(entryPoint);
  const sourceMap = css ? null : await load(entryPoint + '.map');
  const types =
    format === 'ESM' ?
      base + 'typescript/' + file.slice(0, -3) + '.d.ts'
    : null;
  const artifact = {
    id,
    implementation:
      id.startsWith('plugin-global-core') ?
        'javascript-browser'
      : 'browser-plugin',
    consumer: 'browser',
    runtime: css ? 'CSS' : target + ' browser',
    format,
    entryPoint,
    externalDependencies,
    types,
    sourceMap: !css,
    minified: file.includes('.min.'),
    stability: 'experimental',
    budgetBytes: limits[id],
  };
  return {
    ...artifact,
    extension: css ? '.css' : '.js',
    loading:
      css ? 'stylesheet'
      : format === 'IIFE' ? 'script'
      : 'import',
    license: 'MPL-2.0',
    bytes: bytes.length,
    sha256: sha(bytes),
    mapSha256: sourceMap ? sha(sourceMap) : null,
    typesSha256: types ? sha(await readFile(types)) : null,
    gzipBytes: gzipSync(bytes).length,
    brotliBytes: brotliCompressSync(bytes).length,
  };
}
async function declarations(entry) {
  const path = base + 'typescript/' + entry + '.d.ts';
  const file = ts.createSourceFile(
    path,
    await readFile(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const result = [];
  for (const statement of file.statements) {
    const nodes =
      ts.isVariableStatement(statement) ?
        statement.declarationList.declarations
      : [statement];
    for (const node of nodes) {
      const type = ts.isVariableDeclaration(node) ? node.type : node;
      if (
        !type ||
        (!ts.isFunctionTypeNode(type) &&
          !ts.isFunctionDeclaration(type))
      )
        continue;
      const id = node.name.getText(file);
      const args = type.parameters
        .map((p) => p.getText(file))
        .join(', ');
      const signature = (
        id +
        '(' +
        args +
        '): ' +
        type.type.getText(file)
      )
        .replaceAll('import("./plugin.js").', '')
        .replace(/\s+/g, ' ');
      result.push({ id, signature, entry });
    }
  }
  return result;
}
export async function measurePlugin(contract, { version, projected } = {}) {
  const pkg = version ? { version } : await json('package.json');
  const api = await import(
    '../../package/dslens/dist/javascript/plugin.js'
  );
  const all = await import(
    '../../package/dslens/dist/javascript/all-in-one.js'
  );
  const core = await import(
    '../../package/dslens/dist/javascript/browser.js'
  );
  const functions = [
    ...(await declarations('plugin')),
    ...(await declarations('all-in-one')),
  ].sort(byId);
  assert.deepEqual(
    Object.keys(api).sort(),
    functions.filter((x) => x.entry === 'plugin').map((x) => x.id),
  );
  for (const [key, value] of Object.entries({ ...core, ...api }))
    assert.equal(all[key], value, key);
  assert.deepEqual(
    Object.keys(all).sort(),
    [...Object.keys(core), ...functions.map((x) => x.id)].sort(),
  );
  const { target } = await json(base + 'build-target.json');
  const artifacts = (
    await Promise.all(files.map((row) => artifact(row, target, projected)))
  ).sort(byId);
  return canonical({
    schemaVersion: 1,
    id: 'browser-plugin',
    version: pkg.version,
    core: {
      contractVersion: contract.contractVersion,
      manifest: './manifest',
      package: name,
      version: pkg.version,
    },
    compression: {
      node: process.version,
      zlib: process.versions.zlib,
      brotli: process.versions.brotli,
    },
    artifacts,
    functions,
    options: api.getConfig(),
    states: [
      'idle',
      'queued',
      'loading',
      'resolved',
      'error',
      'disposed',
    ],
    loaders: api.getLoaders(),
    events: ['DOMContentLoaded', 'dslens:init'],
    diagnostics: [
      'CONFIG',
      'DEPENDENCY',
      'LIFECYCLE',
      'MARKUP',
      'PIPE',
      'RENDER',
      'RESOLVE',
    ].map((id) => 'DSLENS_PLUGIN_' + id + '_'),
    formulaKit: {
      provider: 'FormulaKit',
      reference: 'https://github.com/jcempro/FormulaKit',
      policies: ['fail', 'ignore'],
      provenance: api.getFormulaKitProvenance(),
      validatedRelease: null,
    },
    allInOne: {
      manifests: ['./manifest', './manifests/plugin'],
      module: './all-in-one',
      style: './plugin.css',
    },
    globals: { core: 'DSLens', plugin: 'DSLens.browserPlugin' },
    normativeReference: reference,
  });
}
const key = (id) =>
  id.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
function surface(
  id,
  category,
  entry,
  signature,
  synchronism = 'n/a',
) {
  return {
    id: 'plugin-' + key(id),
    category,
    import: name + '/' + entry,
    signature,
    synchronism,
    language:
      entry === 'plugin.css' ? 'CSS' : 'TypeScript/JavaScript',
    runtime: 'browser',
    stability: 'experimental',
    normativeReference: reference,
  };
}
export function pluginEntries(plugin) {
  const items = plugin.functions.map(({ id, signature, entry }) =>
    surface(
      id,
      'function',
      entry,
      signature,
      signature.includes(': Promise<') ? 'async' : 'sync',
    ),
  );
  for (const [id, entry] of [
    ['module', 'plugin'],
    ['style', 'plugin.css'],
    ['combined', 'all-in-one'],
    ['manifest', 'manifests/plugin'],
  ])
    items.push(surface(id, 'subpath', entry, './' + entry));
  for (const option of Object.keys(plugin.options))
    items.push(
      surface('option-' + option, 'configuration', 'plugin', option),
    );
  for (const type of [
    'PluginOptions',
    'LoaderFactory',
    'ProcessOptions',
    'Target',
    'PluginRoot',
    'ScanReport',
    'RenderResult',
  ])
    items.push(surface('type' + type, 'type', 'plugin', type));
  items.push(
    surface('retry', 'event', 'plugin', 'dslens:init'),
    surface('global', 'object', 'plugin', 'DSLens.browserPlugin'),
  );
  return canonical({
    publicSurface: items.sort(byId),
    artifacts: plugin.artifacts.map(
      ({
        extension,
        loading,
        bytes,
        license,
        sha256,
        typesSha256,
        mapSha256,
        gzipBytes,
        brotliBytes,
        ...rest
      }) => rest,
    ),
    implementations: [
      {
        id: 'browser-plugin',
        capabilities: ['browser-plugin'],
        language: 'TypeScript',
        runtime: 'browser',
        status: 'experimental',
        version: plugin.version,
      },
    ],
    capabilities: [
      {
        id: 'browser-plugin',
        normativeReference: reference,
        status: 'experimental',
      },
    ],
  });
}
export function verifyPlugin(contract, record, measured) {
  assert.equal(
    JSON.stringify(record),
    JSON.stringify(canonical(record)),
    'ordem do manifesto',
  );
  const referenceCopy = structuredClone(measured);
  // Versões distintas dos compressores podem gerar tamanhos diferentes.
  // O SHA-256 e o orçamento dos bytes distribuídos são invariantes.
  assert.deepEqual(Object.keys(record.compression), [
    'brotli',
    'node',
    'zlib',
  ]);
  assert.match(record.compression.node, /^v\d+\.\d+\.\d+$/);
  for (const key of ['brotli', 'zlib'])
    assert.match(record.compression[key], /^\d+\.\d+\.\d+[-.\w]*$/);
  for (const [i, item] of record.artifacts.entries()) {
    const actual = referenceCopy.artifacts[i];
    assert.ok(
      actual && actual.bytes <= item.budgetBytes,
      'orçamento ' + item.id,
    );
    for (const [algorithm, field] of [
      ['zlib', 'gzipBytes'],
      ['brotli', 'brotliBytes'],
    ]) {
      assert.ok(
        Number.isSafeInteger(item[field]) &&
          item[field] > 0 &&
          item[field] <= item.bytes,
      );
      if (
        record.compression[algorithm] !==
        measured.compression[algorithm]
      )
        actual[field] = item[field];
    }
  }
  referenceCopy.compression = record.compression;
  assert.deepEqual(
    record,
    referenceCopy,
    'manifesto e pacote divergentes',
  );
  for (const [section, entries] of Object.entries(
    pluginEntries(record),
  )) {
    const actual = contract[section].filter(
      (item) =>
        item.id === 'browser-plugin' || item.id.startsWith('plugin-'),
    );
    assert.deepEqual(actual, entries, section);
  }
}
export async function validatePluginManifest(contract) {
  const record = await json('manifests/plugin.json');
  verifyPlugin(contract, record, await measurePlugin(contract));
  const root = await json('package.json');
  const pkg = await json('package/dslens/package.json');
  for (const path of ['./plugin', './all-in-one', './plugin.css']) {
    assert.deepEqual(
      root.exports[path],
      JSON.parse(
        JSON.stringify(pkg.exports[path]).replaceAll(
          './dist/',
          './package/dslens/dist/',
        ),
      ),
    );
  }
  assert.equal(
    root.exports['./manifests/plugin'],
    './manifests/plugin.json',
  );
  assert.deepEqual(
    root.sideEffects,
    pkg.sideEffects.map(
      (path) => './package/dslens/' + path.slice(2),
    ),
  );
  assert.equal(pkg.name, name);
  assert.equal(pkg.version, record.version);
  assert.equal(
    pkg.exports['./manifests/plugin'],
    './dist/manifests/plugin.json',
  );
  assert.equal(
    pkg.exports['./plugin.css'],
    './dist/css/dslens-plugin.css',
  );
  for (const entry of ['plugin', 'all-in-one']) {
    const route = pkg.exports['./' + entry];
    assert.equal(route.import, './dist/javascript/' + entry + '.js');
    assert.equal(route.types, './dist/typescript/' + entry + '.d.ts');
  }
  assert.deepEqual(
    await json(base + 'manifests/plugin.json'),
    record,
  );
  assert.deepEqual(await json(base + 'manifest.json'), contract);
  return record;
}
