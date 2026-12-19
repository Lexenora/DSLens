/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Superfícies Rust disponíveis no Git. A distribuição binária exige qualificação própria. */
const profiles = {
  core: ['src/lib.rs', 'Rust', 'rlib'],
  cli: ['src/main.rs', 'CLI', 'JSON UTF-8 stdin/stdout'],
  abi: ['src/abi.rs', 'C', 'cdylib'],
  c: ['include/dslens_client.h', 'C', 'header'],
  cpp: ['include/dslens_client.hpp', 'C++', 'header'],
  process: ['bindings/process/src/lib.rs', 'C', 'staticlib'],
  'process-c': ['include/dslens_process.h', 'C', 'header'],
  'process-cpp': ['include/dslens_process.hpp', 'C++', 'header'],
  node: ['bindings/node/index.mjs', 'JavaScript', 'ESM'],
  python: ['bindings/python/dslens_rust.py', 'Python', 'module'],
};

/** Lê somente fontes fixas da família, nunca caminhos recebidos do manifesto. */
function source(relative) {
  return readFileSync(new URL('../../src/rust/' + relative, import.meta.url), 'utf8');
}

/** Compara as entradas e operações públicas com o código e os metadados locais. */
export function validateRustManifest(manifest) {
  const entries = new Map(manifest.publicSurface.map(item => [item.id, item]));
  const implementation = manifest.implementations.find(item => item.id === 'rust');
  assert.equal(implementation?.status, 'experimental', 'qualificação Rust');
  const version = implementation.version;
  assert.match(version, /^\d+\.\d+\.\d+$/u);
  for (const path of ['Cargo.toml', 'bindings/process/Cargo.toml']) {
    assert.equal(source(path).match(/^version = "([^"]+)"$/mu)?.[1], version, path);
  }
  const node = JSON.parse(source('bindings/node/package.json'));
  assert.equal(node.version, version);
  assert.ok(source('bindings/node/protocol.mjs').includes("const version = '" + version + "'"));
  assert.ok(source('bindings/python/dslens_rust.py').includes('VERSION = "' + version + '"'));
  assert.ok(source('bindings/python/dslens_rust.py').includes('ABI = 1'));
  assert.match(source('src/abi.rs'), /fn dslens_abi_version\(\) -> u32 \{\s*1\s*\}/u);
  assert.match(source('src/path.rs'), /QUERY_TIMEOUT: Duration = Duration::from_secs\(45\)/u);
  const capabilities = new Map(manifest.capabilities.map(item => [item.id, item.status]));
  for (const key of ['detect', 'resolve-data', 'resolve-source', 'rust-abi-v1', 'rust-cli', 'rust-http']) {
    assert.ok(implementation.capabilities.includes(key), key);
  }
  assert.equal(capabilities.get('rust-abi-v1'), 'experimental');
  assert.equal(capabilities.get('rust-cli'), 'experimental');
  assert.equal(capabilities.get('rust-http'), 'optional');
  assert.deepEqual(entries.get('rust-core-http')?.parameters,
    ['allowedOrigin', 'allowPost', 'timeoutMs', 'env']);
  assert.deepEqual(entries.get('rust-core-http')?.dependencies, ['reqwest', 'tokio']);
  const artifacts = manifest.artifacts.filter(item => item.implementation === 'rust');
  assert.deepEqual(artifacts.map(item => item.id).sort(), Object.keys(profiles).map(k => 'rust-' + k).sort());
  for (const [id, [path, language, format]] of Object.entries(profiles)) {
    const artifact = artifacts.find(item => item.id === 'rust-' + id);
    assert.equal(artifact.entryPoint, 'src/rust/' + path, id);
    assert.equal(artifact.format, format, id);
    assert.equal(artifact.stability, 'experimental', id);
    assert.equal(artifact.consumer, language, id);
    const code = source(path);
    assert.ok(code.length > 0);
    if (['abi', 'cli', 'process'].includes(id)) continue;
    const operations = { detect: 'hasParserExpression', data: 'resolveDslData', source: 'resolveParserExpression' };
    if (['c', 'cpp', 'process-c', 'process-cpp'].includes(id)) operations.xml = 'resolveDslXml';
    for (const [key, name] of Object.entries(operations)) {
      const entity = entries.get('rust-' + id + '-' + key);
      assert.equal(entity?.import, artifact.entryPoint, id + '/' + key);
      assert.equal(entity.language, language, entity.id);
      const prefix = { cpp: 'dslens::', 'process-c': 'dslens_process_',
        'process-cpp': 'dslens::Process::', node: 'DSLens.', python: 'DSLens.' }[id] ?? '';
      assert.equal(entity.signature.split('(')[0], prefix + name, entity.id);
      const args = entity.signature.slice(entity.signature.indexOf('(') + 1, -1)
        .split(', ').filter(arg => arg !== '*').map(arg => arg.split(/[=?]/u)[0]);
      assert.deepEqual(args, entity.parameters, entity.id);
      if (id === 'process-c') assert.equal(args.shift(), 'cfg');
      if (key === 'detect') assert.deepEqual(args, [id === 'core' ? 'text' : 'source']);
      else {
        const cpp = id === 'cpp' || id === 'process-cpp';
        const first = { source: id === 'core' ? 'text' : 'source', xml: 'xml',
          data: cpp ? 'json' : 'data' }[key];
        const ordered = [first, key === 'source' ? 'options' : 'path',
          id === 'process-cpp' ? 'cb' : 'callback'];
        if (id === 'c' || id === 'process-c') ordered.push('out');
        if (key === 'data' && (id === 'node' || id === 'python')) ordered.push('format');
        assert.deepEqual(args, ordered, entity.id);
      }
      assert.ok(code.includes(name), entity.id);
      if (id === 'node') assert.ok(entity.compatibility.some(s => s.includes(node.dependencies.koffi)));
    }
  }
  const symbols = new Set();
  for (const item of manifest.publicSurface.filter(item => item.id.startsWith('rust-'))) {
    assert.equal(item.stability, 'experimental', item.id);
    assert.ok(['sync', 'n/a'].includes(item.synchronism), item.id);
    assert.equal(item.normativeReference, 'docs/rcf/rust.md#contrato-público', item.id);
    assert.ok(item.compatibility.includes('Git') && item.returns.length > 0, item.id);
    for (const key of ['parameters', 'effects', 'errors', 'extension', 'dependencies']) {
      assert.ok(Array.isArray(item[key]), item.id + '/' + key);
    }
    symbols.add(item.signature.split('(')[0]);
  }
  for (const file of ['include/dslens.h', 'include/dslens_client.h', 'include/dslens_process.h']) {
    for (const match of source(file).matchAll(/^(?:int32_t|uint32_t|void) (dslens_\w+)\(/gmu)) {
      assert.ok(symbols.has(match[1]), 'símbolo ausente ' + match[1]);
    }
  }
  assert.equal(entries.get('rust-abi-version')?.returns, 'uint32_t = 1');
  assert.equal(entries.get('rust-cli-command')?.signature, 'dslens-cli');
  assert.equal(entries.get('rust-core-max-input')?.returns, '1048576 bytes');
}
