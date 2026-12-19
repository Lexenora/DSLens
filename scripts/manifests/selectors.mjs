/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';

/** Compara o contrato publicado aos perfis efetivamente exercitados pela suíte. */
export function validateSelectorProfiles(manifest) {
  function checkOrder(value) {
    if (value && typeof value === 'object') {
      if (!Array.isArray(value)) {
        const keys = Object.keys(value);
        assert.deepEqual(keys, [...keys].sort(), 'chaves do manifesto fora de ordem');
      }
      for (const nested of Object.values(value)) checkOrder(nested);
    }
  }
  checkOrder(manifest);
  for (const field of ['artifacts', 'capabilities', 'implementations', 'publicSurface']) {
    const ids = manifest[field].map(item => item.id);
    assert.deepEqual(ids, [...new Set(ids)].sort(), field + ' exige ids únicos e ordenados');
  }
  const capabilities = new Map(manifest.capabilities.map(item => [item.id, item]));
  const implementations = new Map(manifest.implementations.map(item => [item.id, item]));
  for (const { id, implementation } of manifest.artifacts) {
    assert.ok(implementations.has(implementation), id + ' aponta para implementação ausente');
  }
  for (const { id, capabilities: ids } of manifest.implementations) {
    assert.equal(new Set(ids).size, ids.length, id + ' repete capacidade');
    for (const key of ids) assert.ok(capabilities.has(key), id + ' aponta para capacidade ausente ' + key);
  }

  const work = 'selectors-v4-regex-work';
  const timeout = 'selectors-v4-regex-timeout';
  const xml = 'selectors-v4-xml';
  const dom = 'selectors-v4-xml-dom';
  const pyYaml = 'yaml-pyyaml';
  const psYaml = 'yaml-convertfrom-yaml';
  const optional = [dom, pyYaml, psYaml];
  for (const key of ['selectors-v4', work, timeout, xml, ...optional]) {
    assert.equal(capabilities.get(key)?.status, optional.includes(key) ? 'optional' : 'supported', key);
  }
  // A operação sobre mapas já carregados independe de um parser YAML.
  const profiles = {
    'javascript-browser': [work, dom],
    'javascript-server': [work],
    powershell: [timeout, xml, psYaml],
    python: [work, xml, pyYaml],
    rust: [work, xml],
    typescript: [work, dom],
  };
  for (const [id, expected] of Object.entries(profiles)) {
    const available = implementations.get(id)?.capabilities ?? [];
    const selected = available.filter(key =>
      key === 'structural-selectors' || key.startsWith('selectors-v4') || key.startsWith('yaml-'));
    assert.deepEqual(selected.sort(), ['structural-selectors', 'selectors-v4', ...expected].sort(), id);
  }

  const settings = new Map(manifest.publicSurface.filter(item => item.category === 'configuration')
    .map(item => [item.id, item.parameters]));
  assert.deepEqual(settings.get('yaml-parser'), [
    'powershell=ConvertFrom-Yaml', 'python=yaml.safe_load',
  ], 'adaptadores YAML');
  assert.deepEqual(manifest.publicSurface.find(item => item.id === 'yaml-parser')?.errors,
    ['YAML_UNAVAILABLE'], 'diagnóstico YAML');
  assert.deepEqual(settings.get('selector-limits'), [
    'filters=32', 'literalLength=512', 'queryLength=2048', 'recursiveDepth=32',
    'results=1024', 'steps=64', 'visitedNodes=10000',
  ], 'limites estruturais');
  assert.deepEqual(settings.get(work), [
    'flags=["","i","m","im","mi"]', 'maxChoices=6', 'maxRepeats=1', 'queryTimeoutMs=45000', 'work=8000000',
  ], work);
  assert.deepEqual(settings.get(timeout), [
    'flags=["","i","m","im","mi"]', 'matchTimeoutMs=100', 'queryTimeoutMs=45000',
  ], timeout);
}
