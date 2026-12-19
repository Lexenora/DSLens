/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  measurePlugin,
  verifyPlugin,
  validatePluginManifest,
} from '../../scripts/manifests/plugin.mjs';

const contract = JSON.parse(
  await readFile('manifests/dslens.json', 'utf8'),
);
const record = JSON.parse(
  await readFile('manifests/plugin.json', 'utf8'),
);
await validatePluginManifest(contract);
const measured = await measurePlugin(contract);
assert.equal(record.artifacts.length, 9);
assert.equal(record.functions.length, 12);
for (const section of [
  'publicSurface',
  'artifacts',
  'capabilities',
  'implementations',
]) {
  const ids = contract[section].map((item) => item.id);
  assert.deepEqual(ids, [...new Set(ids)].sort(), section);
}
const cases = [
  (p) => p.artifacts.reverse(),
  (p) => p.artifacts.pop(),
  (p) => p.artifacts.push(p.artifacts[0]),
  (p) => p.artifacts[0].budgetBytes--,
  (p) => p.artifacts[0].bytes++,
  (p) => (p.artifacts[0].sha256 = '0'.repeat(64)),
  (p) => (p.artifacts[1].mapSha256 = null),
  (p) => (p.artifacts[1].typesSha256 = null),
  (p) => (p.artifacts[0].gzipBytes = 0),
  (p) => (p.artifacts[0].brotliBytes = -1),
  (p) => (p.artifacts[0].entryPoint = '../fake'),
  (p) => (p.artifacts[1].externalDependencies = []),
  (p) => (p.functions[0].signature = 'configure(): void'),
  (p) => (p.options.observe = false),
  (p) => (p.options.nonce = 'test'),
  (p) => (p.core.version = '0.0.0'),
  (p) => (p.formulaKit.validatedRelease = '0.1.0'),
  (p) => (p.formulaKit.provenance.state = 'trusted'),
  (p) => p.allInOne.manifests.pop(),
  (p) => (p.globals.plugin = 'other'),
  (p) => {
    const { artifacts } = p;
    delete p.artifacts;
    p.artifacts = artifacts;
  },
  (_, c) =>
    (c.publicSurface.find((i) => i.id === 'plugin-scan').signature =
      'scan(): void'),
  (_, c) =>
    c.artifacts.find((i) => i.id === 'plugin-css').budgetBytes++,
  (_, c) =>
    (c.implementations = c.implementations.filter(
      (i) => i.id !== 'browser-plugin',
    )),
  (_, c) =>
    (c.capabilities = c.capabilities.filter(
      (i) => i.id !== 'browser-plugin',
    )),
];
for (const change of cases) {
  const p = structuredClone(record);
  const c = structuredClone(contract);
  change(p, c);
  assert.throws(
    () => verifyPlugin(c, p, measured),
    assert.AssertionError,
    String(change),
  );
}
console.log(
  'plugin-manifest OK',
  cases.length,
  'divergências rejeitadas',
);
