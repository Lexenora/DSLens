/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/** Verifica a direção por nome com valores finais observáveis e membros herdados. */
export function verifyMapMemberNames(resolve) {
  let reads = 0;
  const props = Object.create({ herdado: 'x' });
  Object.defineProperty(props, 'tag nome', {
    enumerable: true,
    get() { reads += 1; return 'valor'; },
  });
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
  assert.equal(ids('token(name(@.props[*]),"nodeType")'), '[1]');
  assert.equal(ids('token(name(@.props.nodeType),"nodeType")'), '[1]');
  assert.equal(reads, 0, 'seleção por nome leu o valor final');
  const collision = { nodeType: 1, childNodes: [], tagName: 'campo', getAttribute: 'dado' };
  assert.equal(resolve({ items: [{ props: collision }] }, 'count(.items[?(token(name(@.props[*]),"nodeType"))])'), '1');
  const dense = Object.fromEntries(Array.from({ length: 1025 }, (_, n) => ['k' + n, n]));
  assert.equal(resolve({ items: [{ props: dense }] }, 'count(.items[?(literal(name(@.props[*]),"k"))])'), null);
}

/** Executa o catálogo pela API pública, incluindo consultas inválidas com resultado distinguível de zero. */
export async function verifySelectorsV4(resolve) {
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
  assert.equal(resolve(nested, '  count(.secret[?)', report), null);
  assert.deepEqual(messages, [['INVALID_PATH select 16', 'error']]);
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

  let valueReads = 0;
  const members = {
    get keep() { valueReads += 1; return 'sol'; },
    get skip() { throw new Error('projeção leu membro sem correspondência'); },
  };
  const owner = { items: [{ members }] };
  const byName = 'all(.items[?(token(name(@.members[*]),"keep"))]';
  assert.equal(resolve(owner, byName + '->name)'), '["keep"]');
  assert.equal(valueReads, 0, 'projeção de nome leu o valor');
  assert.equal(resolve(owner, byName + '->value)'), '["sol"]');
  assert.equal(valueReads, 1, 'a projeção deve ler apenas a testemunha');
  valueReads = 0;
  assert.equal(resolve(owner, 'all(.items[?(literal(@.members.keep,"sol"))]->value)'), '["sol"]');
  assert.equal(valueReads, 1, 'valor já comparado foi lido novamente');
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
