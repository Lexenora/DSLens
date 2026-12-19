/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';

const files = [
  ['json', 'usgs', 'tests/real-data-sample-json/usgs.json'],
  ['xml', 'wikidata', 'tests/real-data-sample-xml/mars.xml'],
  ['yaml', 'wikidata', 'tests/real-data-sample-yaml/mars.yaml'],
];

/** Carrega apenas as cópias versionadas. O DOM de cada janela interpreta o XML. */
export async function publicSamples() {
  const { sources, samples } = JSON.parse(await readFile(new URL('./public-data.json', import.meta.url), 'utf8'));
  assert.deepEqual(samples.map(s => [s.format, s.source, s.file]), files);
  const ids = new Set();
  const result = [];
  for (const { format, file, source, sha256, cases } of samples) {
    const meta = sources[source];
    for (const key of ['origin', 'license', 'purpose', 'transform']) assert.ok(meta[key].trim());
    for (const key of ['url', 'terms']) assert.equal(new URL(meta[key]).protocol, 'https:');
    assert.match(meta.retrieved, /^\d{4}-\d\d-\d\d$/u);
    assert.match(meta.rawSha256, /^[a-f0-9]{64}$/u);
    const raw = (await readFile(new URL('../../' + file, import.meta.url), 'utf8')).replace(/\r\n/gu, '\n');
    assert.equal(createHash('sha256').update(raw).digest('hex'), sha256, file);
    assert.ok(cases.length >= 8);
    for (const { id, path, expected } of cases) {
      assert.ok(id.startsWith(format + '-') && !ids.has(id) && path.trim(), id);
      assert.ok(expected === null || typeof expected === 'string', id);
      ids.add(id);
    }
    const data = format === 'json' ? JSON.parse(raw) : format === 'yaml'
      ? parse(raw, { schema: 'core', uniqueKeys: true, maxAliasCount: 0 }) : raw;
    result.push({ format, data, cases });
  }
  return result;
}

/** Node não oferece DOMParser. O navegador e os bindings cobrem o XML real. */
export async function verifyPublicData(resolve) {
  for (const { format, data, cases } of await publicSamples()) {
    if (format === 'xml') continue;
    for (const { id, path, expected } of cases) assert.equal(resolve(data, path), expected, id);
  }
}
