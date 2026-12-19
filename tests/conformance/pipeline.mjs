/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';

// Este subprocesso não instala DOM, catálogo nem funções. Qualquer acesso falha.
let reads = 0;
for (const name of [
  'FormulaKit',
  'document',
  'window',
  'MutationObserver',
  'fetch',
]) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get() {
      reads++;
      throw new Error(name);
    },
  });
}
const { parsePipeline } = await import(
  '../../package/dslens/dist/typescript/plugin/pipeline.js'
);
let accepted = 0;
let rejected = 0;
function valid(expression) {
  const root = parsePipeline(expression);
  assert.equal(root?.kind, 'call');
  accepted++;
  return root;
}
function invalid(expression) {
  assert.equal(parsePipeline(expression), null);
  rejected++;
}

const tree = valid(
  ' \t$.Outer( $.inner(@), "\\u0040", [true,false, null, -1.2e+3, {"x":"$.n(@)"}], @ )\r\n',
);
assert.equal(tree.name, 'Outer');
assert.deepEqual(tree.args[0], {
  kind: 'call',
  name: 'inner',
  args: [{ kind: 'input' }],
});
assert.deepEqual(tree.args[1], { kind: 'literal', value: '@' });
assert.deepEqual(tree.args[3], { kind: 'input' });
const list = tree.args[2].value;
assert.equal(
  JSON.stringify(list),
  '[true,false,null,-1200,{"x":"$.n(@)"}]',
);
assert.equal(Object.getPrototypeOf(list[4]), null);
for (const part of [
  tree,
  tree.args,
  ...tree.args,
  tree.args[0].args,
  tree.args[0].args[0],
  list,
  list[4],
]) {
  assert.ok(Object.isFrozen(part));
}
assert.throws(() => {
  tree.args[0].name = 'changed';
}, TypeError);
assert.throws(() => {
  list[4].x = 'changed';
}, TypeError);
assert.equal(valid('$.Ação_2()').name, 'Ação_2');
assert.ok(Object.is(valid('$.n(-0)').args[0].value, -0));
assert.equal(valid('$.n(@, @)').args.length, 2);
assert.deepEqual(valid('$.a()').args, []);

// A serialização JSON de cada dado deve atravessar como um só literal.
const texts = [
  '@',
  '$.nested(@)',
  '),@,(',
  '\\',
  '"',
  'á',
  '漢字',
  '\u{1f600}',
  '\0',
  '\n\t',
  '<script>',
  'constructor',
];
for (const left of texts)
  for (const right of texts) {
    const value = [
      { [left + ':']: [right, null, false] },
      left + right,
    ];
    const serialized = JSON.stringify(value);
    const call = valid('$.probe(' + serialized + ')');
    assert.equal(call.args.length, 1);
    assert.equal(call.args[0].kind, 'literal');
    assert.equal(JSON.stringify(call.args[0].value), serialized);
  }

for (const item of [
  null,
  true,
  1,
  [],
  {},
  {
    toString() {
      throw new Error('coercion');
    },
  },
  '',
  ' ',
  '@',
  'n(@)',
  ' $. n(@)',
  '$ .n(@)',
  '$.0n()',
  '$.a.b(@)',
  '$["n"](@)',
  '$.n.call(@)',
  '$.n(@).x',
  '$.n(@)()',
  '$.n(@);',
  '$.n()$.a()',
  '$.n(',
  '$.n(@',
  '$.n(@))',
  '$.n(@,)',
  '$.n(,)',
  '$.n(@,,@)',
  '$.n(@ @)',
  '$.n(@.x)',
  '$.n(@[0])',
  '$.n(globalThis)',
  '$.n(new Date())',
  '$.n(@=1)',
  '$.n(@+1)',
  '$.n(@?1:2)',
  '$.n(a=>1)',
  '$.n(\x60x\x60)',
  "$.n('x')",
  '$.n(/* */@)',
  '$.n([@])',
  '$.n({"x":$.a(@)})',
  '$.n({"x":1,"\\u0078":2})',
  '$.constructor(@)',
  '$.__proto__()',
  '$.prototype()',
  '$.n($.constructor())',
  '$.n({"__proto__":{}})',
  '$.n([{"\\u0063onstructor":1}])',
  '$.n({"prototype":null})',
  '$.n("\\q")',
  '$.n("\\u12")',
  '$.n("a\nb")',
  '$.n(")',
  '$.n([1,])',
  '$.n({"x":0,})',
  '$.n({x:1})',
  '$.n(01)',
  '$.n(1.)',
  '$.n(+1)',
  '$.n(.5)',
  '$.n(1e)',
  '$.n(1e309)',
  '$.n(NaN)',
  '$.n(Infinity)',
  '$.n(falsee)',
  '$.n(\u00a0@)',
  '$.n(\u0000)',
])
  invalid(item);
const nest = (n) => '$.x('.repeat(n) + '@' + ')'.repeat(n);
const array = (n) =>
  '$.x(' + '['.repeat(n) + '0' + ']'.repeat(n) + ')';
const args = (n) => '$.x(' + Array(n).fill('@').join(',') + ')';
const calls = (n) =>
  '$.x(' + argsOfCalls(15) + ',' + argsOfCalls(n - 18) + ')';
function argsOfCalls(n) {
  return '$.y(' + Array(n).fill('$.z()').join(',') + ')';
}
const values = (n) =>
  '$.x([' +
  Array(n - 1)
    .fill('0')
    .join(',') +
  '])';
const name = (n) => '$.' + 'a'.repeat(n) + '()';
const length = (n) => '$.x("' + 'x'.repeat(n - 7) + '")';
for (const [build, limit] of [
  [nest, 12],
  [array, 11],
  [args, 16],
  [calls, 32],
  [values, 256],
  [name, 128],
  [length, 4096],
]) {
  valid(build(limit));
  invalid(build(limit + 1));
}
invalid(nest(800));
invalid(array(1900));
for (const input of [
  '$.x($.y(@),"\\u0040")',
  '$.x({"a":[true,{"b":null}]})',
]) {
  for (let i = 0; i < input.length; i++) invalid(input.slice(0, i));
}
assert.equal(reads, 0);
console.log(
  JSON.stringify({
    stage: 'plugin-pipeline',
    accepted,
    rejected,
    reads,
  }),
);
