/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';

/** Verifica a direção por nome com valores finais observáveis e membros herdados. */
export function verifyMapMemberNames(resolve) {
  let reads = 0;
  const props = Object.create({ herdado: 'x' });
  props['tag nome'] = 'valor';
  const data = { items: [{ id: 1, props }] };
  const ids = (predicate) => resolve(data, 'all(.items[?(' + predicate + ')].id)');
  assert.equal(ids('literal(name(@.props[*]),"tag")'), '[1]');
  assert.equal(ids('token(name(@.props[*]),"tag")'), '[]');
  assert.equal(ids('literal(name(@.props.herdado),"herdado")'), '[]');
  assert.equal(ids('literal(name(@.props.["tag nome"]),"valor")'), '[]');
  Object.defineProperty(props, 'nodeType', {
    enumerable: true,
    get() { reads += 1; return 1; },
  });
  assert.equal(ids('token(name(@.props[*]),"nodeType")'), '[]');
  assert.equal(ids('token(name(@.props.nodeType),"nodeType")'), '[]');
  assert.equal(reads, 0, 'seleção por nome leu o valor final');
  const collision = { nodeType: 1, childNodes: [], tagName: 'campo', getAttribute: 'dado' };
  assert.equal(resolve({ items: [{ props: collision }] }, 'count(.items[?(token(name(@.props[*]),"nodeType"))])'), '1');
  const dense = Object.fromEntries(Array.from({ length: 1025 }, (_, n) => ['k' + n, n]));
  assert.equal(resolve({ items: [{ props: dense }] }, 'count(.items[?(literal(name(@.props[*]),"k"))])'), null);
}

/** Confere as consultas do guia sem executar código extraído da documentação. */
async function verifyGuide(resolve) {
  const guide = await readFile(new URL('../../docs/components/resolve-data.md', import.meta.url), 'utf8');
  const json = JSON.parse(guide.split('```json')[1].split('```')[0]);
  const yaml = parse(guide.split('```yaml')[1].split('```')[0], {
    schema: 'core', uniqueKeys: true, maxAliasCount: 0,
  });
  assert.deepEqual(yaml, json);
  const xml = JSON.parse(await readFile(new URL('./selectors-v4-xml.json', import.meta.url), 'utf8'));
  const counts = { 'JSON/YAML': 0, XML: 0, Erro: 0 };
  for (const line of guide.split(/\r?\n/u)) {
    if (!/^\| (JSON\/YAML|XML|Erro) \|/u.test(line)) continue;
    const row = /^\| (JSON\/YAML|XML|Erro) \| `([^`]+)` \| `([^`]+)` \|$/u.exec(line);
    assert.ok(row, line);
    const [, type, path, expected] = row;
    counts[type]++;
    if (type === 'XML') {
      // O navegador e os bindings executam o catálogo contra elementos XML reais.
      assert.ok(xml.cases.some(item => item.path === path && item.expected === expected), line);
    } else {
      if (type === 'Erro') assert.equal(expected, 'null');
      for (const data of [json, yaml]) {
        assert.equal(resolve(data, path), type === 'Erro' ? null : expected, line);
      }
    }
  }
  assert.deepEqual(counts, { 'JSON/YAML': 20, XML: 6, Erro: 5 });
}

/** Compara os seis operadores com um oráculo numérico e verifica ordem, contagem e ausência. */
function verifyNumericSelection(resolve) {
  const rows = [-2, -0.5, 0, 0.5, 2, 2].map((score, id) => ({ id, score }));
  const comparisons = {
    '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b,
    '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  };
  for (const [operator, compare] of Object.entries(comparisons)) {
    for (const limit of [-3, -2, -0.5, 0, 0.5, 2, 3]) {
      // Os IDs distinguem empates, sem depender da deduplicação do próprio seletor.
      const ids = rows.filter(row => compare(row.score, limit)).map(row => row.id);
      const path = '[?(@.score' + operator + limit + ')].id';
      for (const [mode, expected] of Object.entries({
        count: String(ids.length), exists: String(ids.length > 0),
        first: ids.length ? String(ids[0]) : null, all: JSON.stringify(ids),
      })) {
        const query = mode + '(' + path + ')';
        assert.equal(resolve(rows, query), expected, query);
      }
    }
  }
}

/** Exercita as 33 combinações no limite e detecta consulta inválida que lê dados. */
function verifyFilterLimit(resolve) {
  let reads = 0;
  const guarded = new Proxy({}, {
    getOwnPropertyDescriptor() { reads++; throw Error('acesso indevido'); },
  });
  const legacy = '[@tag="x"]';
  const modern = '[?(@.tag)]';
  const row = { tag: 'x' };
  for (let n = 0; n <= 32; n++) {
    const path = legacy.repeat(n) + modern.repeat(32 - n);
    for (const extra of [legacy, modern]) {
      const diagnostics = [];
      assert.equal(resolve(guarded, 'count(.rows' + path + extra + ')',
        (message, level) => diagnostics.push([message, level])), null);
      assert.equal(diagnostics.length, 1);
      assert.match(diagnostics[0][0], /^INVALID_PATH select \d+$/u);
      assert.equal(diagnostics[0][1], 'error');
    }
    // O orçamento da consulta rejeitada não afeta a próxima resolução.
    assert.equal(resolve([row], 'count(' + path + ')'), '1', path);
  }
  assert.equal(reads, 0);
  const groups = [[{ ...row, id: 1 }, { ...row, id: 2 }], [], [{ ...row, id: 3 }]];
  assert.equal(resolve(groups, 'all([*]' + legacy + '.id)'), '[1,3]');
  assert.equal(resolve(groups, 'all([*]' + modern + '.id)'), '[1,2,3]');
}

/** Executa o catálogo pela API pública, incluindo consultas inválidas com resultado distinguível de zero. */
export async function verifySelectorsV4(resolve) {
  verifyNumericSelection(resolve);
  verifyFilterLimit(resolve);
  // O invólucro não deve consumir o delimitador de uma string ou ocultar sufixos.
  const nested = { rows: [{ k: 'a)b', 'x(y)': 1 }, { k: 'c', 'x(y)': 2 }] };
  assert.equal(resolve(nested, '  all(.rows[?(@.k="a)b")].["x(y)"])  '), '[1]');
  for (const path of ['all(.rows).k)', 'count(.rows[?(@.k="a)b")]', 'first(.rows))']) {
    assert.equal(resolve(nested, path), null, path);
  }
  const messages = [];
  const report = (message, level) => {
    messages.push([message, level]);
    throw new Error('observador indisponível');
  };
  const diagnostics = JSON.parse(await readFile(new URL('./selectors-v4-diagnostics.json', import.meta.url), 'utf8'));
  const boundary = 'count(.items)'.padStart(2048);
  assert.equal(resolve({ items: [1] }, boundary, report), '1');
  assert.equal(resolve({}, 'count(.absent)', report), '0');
  assert.deepEqual(messages, []);
  for (const path of [boundary + ' ', 'count(.items)'.padEnd(2049), 'count(.items[?(' + ' '.repeat(2030) + '@.id)])']) {
    diagnostics.push({ path, position: 0 });
  }
  for (const { path, position } of diagnostics) {
    messages.length = 0;
    assert.equal(resolve(nested, path, report), null);
    assert.deepEqual(messages, [['INVALID_PATH select ' + position, 'error']]);
  }
  const repeated = { x: 1 };
  const mixed = [1, '1', 1, true, 'true', null, null, repeated, repeated, { x: 1 }];
  assert.equal(resolve(mixed, 'all([*])'), '[1,"1",true,"true",null,{"x":1},{"x":1}]');
  assert.equal(resolve(Array.from({ length: 1024 }, (_, i) => i), 'count([*])'), '1024');
  assert.equal(resolve(Array(1025).fill(1), 'all([*])'), null, 'excesso antes da deduplicação');

  const vectors = JSON.parse(await readFile(new URL('./selectors-v4.json', import.meta.url), 'utf8'));
  for (const { id, path, expected } of vectors.cases) {
    assert.equal(resolve(vectors.data, path), expected, id);
  }
  for (const path of vectors.invalid) assert.equal(resolve(vectors.data, path), null, path);
  const tooDeep = '!('.repeat(65) + '@.id' + ')'.repeat(65);
  assert.equal(resolve(vectors.data, 'count(.items[?(' + tooDeep + ')])'), null, 'limite de profundidade');
  // O limite permite 64 prefixos. A consulta inválida deve falhar antes de ler dados.
  const atLimit = '!'.repeat(64) + '@.id';
  assert.equal(resolve(vectors.data, 'count(.items[?(' + atLimit + ')])'), '3');
  let reads = 0;
  const observed = { get items() { reads += 1; return vectors.data.items; } };
  for (const path of [...vectors.invalid, 'count(.items[?(' + tooDeep + ')])']) {
    assert.equal(resolve(observed, path), null);
  }
  assert.equal(reads, 0, 'validação precisa preceder o percurso');

  const text = JSON.parse(await readFile(new URL('./selectors-v4-text.json', import.meta.url), 'utf8'));
  for (const { id, path, expected } of text.cases) {
    assert.equal(resolve(text.data, path), expected, id);
  }
  for (const path of text.invalid) assert.equal(resolve(observed, path), null, path);
  assert.equal(reads, 0, 'operando ou termo inválido não pode ler os dados');

  const query = 'count(.items[?(token(@.v,"lume"))])';
  const repeatedText = 'a '.repeat(100) + 'lume';
  const items = Array.from({ length: 120 }, () => ({ v: repeatedText }));
  assert.equal(resolve({ items }, query), '120', 'tokenização reutilizada na mesma consulta');
  assert.equal(resolve({ items: [{ v: Array(10001).fill('x') }] }, query), null, 'limite da sequência');

  const occurrences = JSON.parse(await readFile(new URL('./selectors-v4-occurrences.json', import.meta.url), 'utf8'));
  verifyMapMemberNames(resolve);
  for (const { id, path, expected } of occurrences.cases) {
    assert.equal(resolve(occurrences.data, path), expected, id);
  }
  for (const path of occurrences.invalid) assert.equal(resolve(observed, path), null, path);
  assert.equal(reads, 0, 'projeção inválida não pode ler os dados');

  const formats = JSON.parse(await readFile(new URL('./selectors-v4-formats.json', import.meta.url), 'utf8'));
  const yaml = parse(await readFile(new URL('./selectors-v4-formats.yaml', import.meta.url), 'utf8'),
    { schema: 'core', uniqueKeys: true, maxAliasCount: 0 });
  assert.deepEqual(yaml, formats.data);
  for (const data of [formats.data, yaml]) {
    for (const { id, path, expected } of formats.cases) assert.equal(resolve(data, path), expected, id);
  }
  verifyOwnData(resolve);
  await verifyRegex(resolve);
  await verifyGuide(resolve);
}

/** O orçamento cobre todas as ocorrências e rejeita a consulta inteira antes de emitir resultados. */
async function verifyRegex(resolve) {
  const vectors = JSON.parse(await readFile(new URL('./selectors-v4-regex.json', import.meta.url), 'utf8'));
  for (const { id, path, expected } of vectors.cases) {
    assert.equal(resolve(vectors.data, path), expected, id);
  }
  let reads = 0;
  const observed = new Proxy({}, {
    getOwnPropertyDescriptor() { reads++; return undefined; },
    has() { reads++; return false; },
  });
  for (const path of [...vectors.invalid, ...['(a+)+$', 'x*y*', 'a{10000}', 'a?'.repeat(7), 'segredo[']
    .map(pattern => '  count(.items[?(regex(@.n,"' + pattern + '",""))])')]) {
    const messages = [];
    assert.equal(resolve(observed, path, (msg, level) => messages.push([msg, level])), null);
    assert.deepEqual(messages, [['INVALID_PATH regex ' + path.indexOf('regex('), 'error']]);
  }
  assert.equal(reads, 0, 'consulta regex inválida percorreu os dados');
  const path = 'all([?(regex(@,"^a+$",""))])';
  assert.equal(resolve(['a', 'aa', 'x'], path), '["a","aa"]');
  for (const data of [['a', 'a'.repeat(10000)], Array(10).fill('a'.repeat(600))]) {
    const messages = [];
    assert.equal(resolve(data, path, msg => messages.push(msg)), null);
    assert.deepEqual(messages, ['REGEX_LIMIT regex ' + path.indexOf('regex(')]);
  }
  assert.equal(resolve(vectors.data, 'count(.items[?(!regex(@.n,"x",""))]->value)'), null);
}

/** Prova que a seleção, a comparação e a materialização não executam código do dado. */
function verifyOwnData(resolve) {
  let calls = 0;
  function trap() { calls++; return 'sol'; }
  const members = {
    keep: 'sol',
    get skip() { return trap(); },
    get nested() { trap(); return { keep: 'sol' }; },
    method: trap,
    toJSON: trap,
    toString: trap,
    [Symbol.toPrimitive]: trap,
  };
  const owner = { items: [{ members }] };
  const byName = 'all(.items[?(token(name(@.members[*]),"keep"))]';
  assert.equal(resolve(owner, byName + '->name)'), '["keep"]');
  assert.equal(resolve(owner, byName + '->value)'), '["sol"]');
  assert.equal(resolve(owner, 'all(.items[?(literal(@.members.keep,"sol"))]->value)'), '["sol"]');
  for (const path of ['.skip', '.nested.keep', '.method', '.toJSON', '.toString']) {
    assert.equal(resolve(members, 'exists(' + path + ')'), 'false', path);
  }
  for (const predicate of ['@.members.skip', '@.members.nested.keep', '@.members="sol"',
    'token(name(@.members[*]),"skip")', 'literal(@.members.skip,"sol")']) {
    assert.equal(resolve(owner, 'count(.items[?(' + predicate + ')])'), '0', predicate);
  }
  assert.equal(resolve(owner, 'all(.items[?(@.members[*])]->name)'), '["keep"]');
  assert.equal(resolve(owner, 'all(.items[?(literal(@.members[*],"sol"))]->value)'), '["sol"]');
  assert.equal(resolve(owner, 'first(.items[0].members)'), '[object Object]');
  assert.equal(resolve(owner, 'all(.items[0].members)'), '[{"keep":"sol"}]');
  assert.equal(resolve(owner, 'all(..keep)'), '["sol"]');
  const seq = ['lua'];
  Object.defineProperty(seq, '1', { get: trap, enumerable: true });
  Object.defineProperty(seq, Symbol.iterator, { get: trap });
  Object.defineProperty(seq, 'map', { get: trap });
  const proto = Object.create(Array.prototype);
  Object.defineProperty(proto, '2', { get: trap });
  Object.setPrototypeOf(seq, proto);
  seq.length = 3;
  assert.equal(resolve(seq, 'exists([1])'), 'false');
  assert.equal(resolve(seq, 'exists([2])'), 'false');
  assert.equal(resolve(seq, 'all([*])'), '["lua"]');
  assert.equal(resolve({ seq }, 'all(.seq)'), '[["lua",null,null]]');
  assert.equal(resolve([{ seq }], 'count([?(token(@.seq,"sol"))])'), '0');
  const fake = { nodeType: 1, tagName: 'x', getAttribute: trap, get childNodes() { return trap(); } };
  assert.equal(resolve(fake, '.tagName'), 'x');
  assert.equal(resolve(fake, '.@id'), null);
  assert.equal(resolve(fake, 'count([*])'), '2');
  assert.equal(calls, 0, 'o percurso executou código do dado');
  const cycle = {};
  cycle.self = cycle;
  assert.equal(resolve({ cycle }, 'all(.cycle)'), null);
  assert.equal(resolve({ cycle }, 'count(.cycle)'), '1');
}

// A execução direta testa a fonte sem modificar os bundles versionados.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { build } = await import('esbuild');
  const { outputFiles } = await build({ entryPoints: ['src/ts/core.ts'], format: 'esm', bundle: true, write: false });
  const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  await verifySelectorsV4(api.resolveDslData);
  const v3 = JSON.parse(await readFile(new URL('./selectors-v3.json', import.meta.url), 'utf8'));
  for (const { id, path, expected } of v3.cases) assert.equal(api.resolveDslData(v3.data, path), expected, id);
  for (const path of v3.invalid) assert.equal(api.resolveDslData(v3.data, path), null, path);
  console.log('SELECTORS_V4_OK');
}
