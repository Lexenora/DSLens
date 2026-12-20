/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF §§11 e 14.1 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import * as browser from '../../package/dslens/dist/javascript/browser.js';
import { verifyHead } from './head-http.mjs';
import { verifySelectorsV4 } from './selectors-v4.mjs';

/** Lê o mesmo catálogo das demais fachadas a partir deste módulo. */
async function vectors(name) {
  return JSON.parse(await readFile(new URL(name + '.json', import.meta.url), 'utf8'));
}

/** Cada limite deve aceitar o último caso permitido e rejeitar o seguinte. */
function verifyLimits({ resolveDslData: select, parseDslExpression: parse }) {
  const nest = (value, count) => {
    for (let i = 0; i < count; i++) value = { a: value };
    return value;
  };
  for (const delta of [0, 1]) {
    const check = (data, path, expected, label) => {
      assert.equal(select(data, path), delta ? null : expected, label + ' +' + delta);
    };
    check({ x: 1 }, '.x'.padEnd(2048 + delta), '1', 'consulta');
    check(nest(1, 64 + delta), '.a'.repeat(64 + delta), '1', 'passos');
    check(nest({ x: 1 }, 31 + delta), '..x', '1', 'recursão');
    check([1], '[?(@)]'.repeat(32 + delta), '1', 'filtros');
    const key = 'k'.repeat(512 + delta);
    check({ [key]: 1 }, '.["' + key + '"]', '1', 'literal');
    // O limite se aplica ao valor decodificado, mesmo com aspas e barras escapadas.
    const escaped = '"\\'.repeat(256) + 'x'.repeat(delta);
    check([{ k: escaped }], 'count([?(@.k=' + JSON.stringify(escaped) + ')])', '1', 'literal escapado');
    check(Array.from({ length: 1024 + delta }, (_, i) => i), 'count([*])', '1024', 'resultados');
    const sparse = new Array(10000 + delta);
    sparse[0] = 1;
    check(sparse, 'count([*])', '1', 'extensão da sequência');
  }
  // Uma visita à raiz, duas às listas e uma por candidato. Só o primeiro corresponde.
  const groups = [Array.from({ length: 5000 }, () => ({})), Array.from({ length: 4997 }, () => ({}))];
  groups[0][0].ok = true;
  const path = 'count([*][?(@.ok)])';
  const errors = [];
  const count = () => select(groups, path, (message, level) => errors.push([message, level]));
  assert.equal(count(), '1', '10 mil visitas distribuídas');
  groups[1].push({});
  assert.equal(count(), null, 'o excesso na segunda lista deve descartar o resultado da primeira');
  groups[1].pop();
  assert.equal(count(), '1', 'o limite deve ser independente entre consultas');
  assert.deepEqual(errors, [['INVALID_PATH select ' + (path.length - 1), 'error']]);
  // Os dois mapas têm validações distintas e conservam chaves próprias sem protótipo.
  const request = (options) => parse('${"https://example.test/";' + JSON.stringify(options) + '}.x');
  const { query, headers } = request({
    query: { ['__proto__']: 2, active: false }, headers: { token: { env: 'KEY' } },
  }).request;
  assert.equal(Object.getPrototypeOf(query), null);
  assert.equal(Object.getPrototypeOf(headers), null);
  assert.equal(query.__proto__, 2);
  assert.equal(query.active, false);
  assert.deepEqual(headers.token, { env: 'KEY' });
  for (const options of [
    { headers: { token: false } }, { headers: { token: { env: 'KEY', other: true } } },
    { query: { token: { env: 'KEY' } } }, { query: [] }, { headers: [] },
  ]) assert.equal(request(options), null);
}

/** Confere a validação antes do transporte e o primeiro pedido válido após uma rejeição. */
async function verifyFilterPreflight(resolve) {
  const errors = [];
  let requests = 0;
  const fetcher = async () => {
    requests++;
    return Response.json([{ tag: 'x' }]);
  };
  const query = n => resolve(
    '${"https://example.test/"}count([@tag="x"]' + '[?(@.tag)]'.repeat(n) + ')',
    { fetcher }, (message, level) => errors.push([message, level]),
  );
  assert.equal(await query(32), null);
  assert.equal(requests, 0, '33 filtros não devem iniciar o transporte');
  assert.equal(await query(31), '1');
  assert.equal(requests, 1, '32 filtros devem iniciar um único pedido');
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /^INVALID_PATH select \d+$/u);
  assert.equal(errors[0][1], 'error');
}

/** Compara o ESM otimizado com a API publicada e os resultados independentes dos vetores. */
export async function verifyBrowserMin(api) {
  assert.deepEqual(Object.keys(api), Object.keys(browser));
  for (const value of [null, '', 'valor']) {
    assert.deepEqual(api.toDslResult(value), browser.toDslResult(value));
  }
  if (typeof DOMParser === 'undefined') {
    for (const resolve of [browser.resolveParserExpression, api.resolveParserExpression]) {
      const errors = [];
      const fetcher = async () => new Response('<r>private</r>', { headers: { 'Content-Type': 'application/xml' } });
      const result = await resolve('${"https://example.test/"}.text()', { fetcher }, msg => errors.push(msg));
      assert.equal(result, null);
      assert.deepEqual(errors, ['Source resolution failed']);
    }
  }
  verifyLimits(browser);
  verifyLimits(api);
  await verifyFilterPreflight(browser.resolveParserExpression);
  await verifyFilterPreflight(api.resolveParserExpression);
  const v1 = await vectors('v1');
  for (const { input, expected } of v1.detection) {
    assert.equal(api.hasParserExpression(input), expected);
  }
  const request = await vectors('request-v2');
  for (const { input, id } of request.cases) {
    assert.deepEqual(api.parseDslExpression(input), browser.parseDslExpression(input), id);
  }
  for (const input of request.invalid) assert.equal(api.parseDslExpression(input), null);
  for (const catalog of [v1, await vectors('selectors-v3')]) {
    for (const { id, path, expected } of catalog.cases) {
      assert.equal(api.resolveDslData(catalog.data, path), expected, id);
    }
    for (const path of catalog.invalid ?? []) assert.equal(api.resolveDslData(catalog.data, path), null);
  }
  // As chaves de dados homônimas aos campos internos devem sobreviver à minificação.
  const row = { kind: 'sol', predicate: 'lume', cursor: 5, index: 7, source: 'origem', mode: 'azul' };
  for (const [key, value] of Object.entries(row)) {
    assert.equal(api.resolveDslData(row, '.' + key), String(value));
  }
  await verifySelectorsV4(api.resolveDslData);
  await verifyHead(api.resolveParserExpression);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifyBrowserMin(await import('../../package/dslens/dist/javascript/browser.min.js'));
  console.log('BROWSER_MIN_PARITY_OK');
}
