/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateSelectorProfiles } from '../../scripts/manifests/selectors.mjs';

/** Exercita o contrato no pacote e simula regressões que um schema isolado aceitaria. */
export function verifySelectorManifest(manifest, packaged) {
  validateSelectorProfiles(manifest);
  if (packaged !== undefined) assert.deepEqual(packaged, manifest, 'manifesto distribuído divergente');
  const implementation = (m, id) => m.implementations.find(item => item.id === id);
  const mutations = [
    m => m.implementations.pop(),
    m => { m.project = { name: m.project.name, license: m.project.license, repository: m.project.repository }; },
    m => { m.publicSurface.find(item => item.id === 'yaml-parser').errors = []; },
    m => m.capabilities.reverse(),
    m => m.capabilities.push(m.capabilities.at(-1)),
    m => { m.artifacts[0].implementation = 'desconhecida'; },
    m => implementation(m, 'python').capabilities.push('desconhecida'),
    m => implementation(m, 'python').capabilities.push('selectors-v4'),
    m => implementation(m, 'typescript').capabilities.push('yaml-pyyaml'),
    m => implementation(m, 'javascript-server').capabilities.push('selectors-v4-xml-dom'),
    m => implementation(m, 'powershell').capabilities.push('selectors-v4-regex-work'),
    m => { m.capabilities.find(item => item.id === 'yaml-pyyaml').status = 'required'; },
    m => { m.publicSurface.find(item => item.id === 'selector-limits').parameters[0] = 'filters=33'; },
    m => { m.publicSurface.find(item => item.id === 'selectors-v4-regex-timeout').parameters.pop(); },
    m => { m.publicSurface.find(item => item.id === 'selectors-v4-regex-work').parameters.pop(); },
  ];
  for (const change of mutations) {
    const copy = structuredClone(manifest);
    change(copy);
    assert.throws(() => validateSelectorProfiles(copy), assert.AssertionError, String(change));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = new URL('../../manifests/dslens.json', import.meta.url);
  verifySelectorManifest(JSON.parse(await readFile(source, 'utf8')));
  console.log('SELECTOR_MANIFEST_OK');
}
