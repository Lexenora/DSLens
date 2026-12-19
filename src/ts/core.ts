/*
 * Origem: https://github.com/jcempro/DSLens
 * Autor: JeanCarloEM - https://jeancarloem.com
 * Licença: MPL-2.0 - https://mozilla.org/MPL/2.0/
 * Resumo: uso, cópia, modificação e distribuição conforme a MPL-2.0.
 */

/** Resultado estruturado comum às fachadas DSLens. */
export interface DslResult {
  readonly ok: boolean;
  readonly value: string | null;
  readonly error: DslError | null;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** Falha normalizada sem exposição de dados sensíveis. */
export interface DslError {
  readonly code: string;
  readonly stage: string;
  readonly message: string;
}

/** Callback opcional comum aos bindings para telemetria segura. */
export type DslCallback = (message: string, type: string) => void;

/** Encerra uma validação interna. A fachada trata a falha sem expor a entrada. */
function invalid(): never {
  throw new SyntaxError('Invalid DSL');
}

const DSL_EXPRESSION = /\$\{\s*(["']).+?\1\s*\}/u;
const BLOCKED_HEADERS = new Set([
  'connection',
  'content-length',
  'host',
  'transfer-encoding',
]);
const BLOCKED_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor',
]);
const LIMITS = {
  queryLength: 2048,
  steps: 64,
  recursiveDepth: 32,
  visitedNodes: 10_000,
  results: 1024,
  filters: 32,
  literalLength: 512,
} as const;

export interface DslEnvReference {
  readonly env: string;
}

/** Pedido lógico da DSL. O adaptador escolhe o transporte de HEAD conforme os parâmetros. */
export interface DslRequest {
  readonly method: 'GET' | 'POST' | 'HEAD';
  readonly query: Readonly<Record<string, string | number | boolean>>;
  readonly headers: Readonly<
    Record<string, string | DslEnvReference>
  >;
  readonly body?: {
    readonly encoding: 'json' | 'form' | 'text';
    readonly value: unknown;
  };
}

export interface ParsedDslExpression {
  readonly url: string;
  readonly path: string;
  readonly request: DslRequest | null;
}

/** Interpreta a origem e o request opcional sem executar I/O. */
export function parseDslExpression(
  source: string,
): ParsedDslExpression | null {
  const prefix = source.match(/^\$\{\s*(["'])(.*?)\1/u);
  if (!prefix) return null;
  const url = prefix[2] ?? '';
  let cursor = prefix[0].length;
  while (/\s/u.test(source[cursor] ?? '')) cursor += 1;
  let request: DslRequest | null = null;
  if (source[cursor] === ';') {
    const close = findExpressionClose(source, cursor + 1);
    if (close < 0) return null;
    let parameter = source.slice(cursor + 1, close).trim();
    if (parameter.startsWith('request='))
      parameter = parameter.slice('request='.length).trim();
    else if (!parameter.startsWith('{')) return null;
    try {
      request = validateRequest(JSON.parse(parameter));
    } catch {
      return null;
    }
    cursor = close;
  }
  if (source[cursor] !== '}') return null;
  const path = source.slice(cursor + 1);
  if (
    !url ||
    !/^https?:\/\//u.test(url) ||
    !isSelectorStart(path)
  )
    return null;
  return { url, path, request };
}

/** Localiza o fechamento externo, ignorando chaves dentro de strings JSON. */
function findExpressionClose(source: string, start: number): number {
  let depth = 1;
  let quote = '';
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index] ?? '';
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = '';
      continue;
    }
    if (character === '"') quote = character;
    else if (character === '{') depth += 1;
    else if (character === '}' && --depth === 0) return index;
  }
  return -1;
}

/** Valida o objeto request e aplica defaults sem coerção silenciosa. */
function validateRequest(value: unknown): DslRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    invalid();
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).some(
      (key) => !['method', 'query', 'headers', 'body'].includes(key),
    )
  )
    invalid();
  const method = input.method ?? 'GET';
  if (method !== 'GET' && method !== 'POST' && method !== 'HEAD')
    invalid();
  const query = validateScalarRecord(input.query ?? {});
  const headers = validateHeaders(input.headers ?? {});
  const body = input.body;
  if (body !== undefined) {
    if (
      method === 'GET' ||
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    )
      invalid();
    const bodyObject = body as Record<string, unknown>;
    if (
      !['json', 'form', 'text'].includes(String(bodyObject.encoding))
    )
      invalid();
    if (!Object.prototype.hasOwnProperty.call(bodyObject, 'value'))
      invalid();
    return {
      method,
      query,
      headers,
      body: {
        encoding: bodyObject.encoding as 'json' | 'form' | 'text',
        value: bodyObject.value,
      },
    };
  }
  return { method, query, headers };
}

function validateScalarRecord(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    invalid();
  const result: Record<string, string | number | boolean> = Object.create(null);
  for (const [key, item] of Object.entries(value)) {
    if (!['string', 'number', 'boolean'].includes(typeof item))
      invalid();
    result[key] = item as string | number | boolean;
  }
  return result;
}

function validateHeaders(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    invalid();
  const result: Record<string, string | DslEnvReference> = Object.create(null);
  for (const [key, item] of Object.entries(value)) {
    if (BLOCKED_HEADERS.has(key.toLowerCase()))
      invalid();
    if (typeof item === 'string') result[key] = item;
    else if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof (item as Record<string, unknown>).env === 'string' &&
      Object.keys(item).length === 1
    )
      result[key] = { env: (item as { env: string }).env };
    else invalid();
  }
  return result;
}

/** Detecta uma expressão DSL canônica sem executar I/O. */
export function hasParserExpression(source: string): boolean {
  return DSL_EXPRESSION.test(source) || parseDslExpression(source) !== null;
}

/** Resolve sincronamente um path canônico sobre dado estruturado carregado. */
export function resolveDslData(
  data: unknown,
  path: string,
  callback?: DslCallback,
): string | null {
  const parser = new SelectorParser(path);
  try {
    const compiled = parser.parsePath();
    const values = evaluateSelector(data, compiled);
    return materialize(values, compiled.mode);
  } catch {
    // Nunca encaminhar texto de exceção, expressão ou dados ao observador.
    try {
      callback?.('INVALID_PATH select ' + parser.cursor, 'error');
    } catch {
      // Falha de telemetria não altera a ausência.
    }
    return null;
  }
}

/** Constrói resultado estruturado para integrações e transportes assíncronos. */
export function toDslResult(
  value: string | null,
  code = 'INVALID_PATH',
): DslResult {
  return value === null ?
      {
        ok: false,
        value: null,
        error: {
          code,
          stage: 'resolve',
          message: 'DSL resolution failed',
        },
        metadata: {},
      }
    : { ok: true, value, error: null, metadata: {} };
}

type ResultMode = 'default' | 'first' | 'all' | 'count' | 'exists';

type SelectorStep =
  | Readonly<{ kind: 'property'; name: string }>
  | Readonly<{ kind: 'attribute'; name: string }>
  | Readonly<{ kind: 'text' }>
  | Readonly<{ kind: 'index'; index: number }>
  | Readonly<{ kind: 'wildcard' }>
  | Readonly<{ kind: 'recursive'; target: SelectorStep }>
  | Readonly<{ kind: 'filter'; predicate: Predicate }>
  | Readonly<{ kind: 'project'; predicate: PositivePredicate; direction: 'name' | 'value' }>;

type Predicate =
  | Readonly<{ kind: 'not'; inner: Predicate }>
  | Readonly<{ kind: 'exists'; path: readonly SelectorStep[] }>
  | Readonly<{ kind: 'literal'; path: readonly SelectorStep[]; direction: 'name' | 'value'; term: string }>
  | Readonly<{ kind: 'token'; path: readonly SelectorStep[]; direction: 'name' | 'value'; term: string }>
  | Readonly<{
      kind: 'compare';
      path: readonly SelectorStep[];
      operator: CompareOperator;
      value: string | number | boolean | null;
    }>;

type PositivePredicate = Exclude<Predicate, { kind: 'not' }>;

interface MapMember {
  readonly parent: Record<string, unknown>;
  readonly name: string;
}

type CompareOperator = '=' | '!=' | '>' | '>=' | '<' | '<=';

interface CompiledSelector {
  readonly mode: ResultMode;
  readonly steps: readonly SelectorStep[];
}

interface EvalState {
  tokensByText?: Map<string, ReadonlySet<string>>;
  visited: number;
}

function isSelectorStart(path: string): boolean {
  return (
    /^[.[]/u.test(path) ||
    /^(?:first|all|count|exists)\(/u.test(path)
  );
}

/** Consome a consulta uma vez. O cursor indica o ponto da falha sem revelar o texto. */
class SelectorParser {
  public cursor = 0;
  private filters = 0;

  public constructor(private source: string) {}

  /** Valida a função de cardinalidade e os passos antes de consultar os dados. */
  public parsePath(): CompiledSelector {
    if (this.source.length > LIMITS.queryLength) invalid();
    this.source = this.source.trimEnd();
    this.skipSpaces();
    const wrapper = this.source.slice(this.cursor).match(/^(first|all|count|exists)\(/u);
    if (wrapper) {
      if (!this.source.endsWith(')')) invalid();
      this.cursor += wrapper[0].length;
      // Somente o fechamento externo sai do caminho. O parser exige o consumo integral.
      this.source = this.source.slice(0, -1);
    }
    const steps: SelectorStep[] = [];
    while (this.cursor < this.source.length) {
      if (steps.length >= LIMITS.steps) invalid();
      steps.push(this.parseStep());
    }
    return { mode: (wrapper?.[1] ?? 'default') as ResultMode, steps };
  }

  private parseStep(): SelectorStep {
    if (this.consume('..')) return { kind: 'recursive', target: this.parseRecursiveTarget() };
    if (this.consume('.text()')) return { kind: 'text' };
    if (this.consume('.@')) return { kind: 'attribute', name: this.parseName() };
    if (this.consume('.[')) return { kind: 'property', name: this.parseQuoted(']') };
    if (this.consume('.')) return { kind: 'property', name: this.parseName() };
    if (this.consume('[*]')) return { kind: 'wildcard' };
    if (this.peek() !== '[') invalid();
    const step = this.consume('[?(') ? this.parseFilter() : this.parseIndexOrLegacyFilter();
    if (step.kind !== 'filter' || !this.consume('->')) return step;
    if (this.consume('item')) return step;
    const direction = this.consume('name') ? 'name' : 'value';
    if (direction === 'value') this.expect('value');
    const predicate = step.predicate;
    if (predicate.kind === 'not') invalid();
    namedMember(predicate.path);
    return { kind: 'project', predicate, direction };
  }

  private parseRecursiveTarget(): SelectorStep {
    if (this.consume('@')) return { kind: 'attribute', name: this.parseName() };
    if (this.consume('[')) return { kind: 'property', name: this.parseQuoted(']') };
    return { kind: 'property', name: this.parseName() };
  }

  /** Compila o filtro inteiro antes de iniciar o percurso dos dados. */
  private parseFilter(): SelectorStep {
    this.filters += 1;
    if (this.filters > LIMITS.filters) invalid();
    const predicate = this.parsePredicate(0);
    this.skipSpaces();
    this.expect(')]');
    return { kind: 'filter', predicate };
  }

  /** O prefixo nega a comparação ou existência completa, inclusive sem ocorrências. */
  private parsePredicate(depth: number): Predicate {
    if (depth > LIMITS.steps) invalid();
    this.skipSpaces();
    if (this.consume('!')) return { kind: 'not', inner: this.parsePredicate(depth + 1) };
    if (this.consume('(')) {
      const inner = this.parsePredicate(depth + 1);
      this.skipSpaces();
      this.expect(')');
      return inner;
    }
    if (this.consume('literal(')) return this.parseTextPredicate('literal');
    if (this.consume('token(')) return this.parseTextPredicate('token');
    this.expect('@');
    const path = this.parsePredicatePath();
    const operator = this.parseOperator();
    if (!operator) return { kind: 'exists', path };
    return { kind: 'compare', path, operator, value: this.parseScalar() };
  }

  /** Mantém o cursor e o orçamento de filtros ao ler passos relativos ao candidato. */
  private parsePredicatePath(): readonly SelectorStep[] {
    const steps: SelectorStep[] = [];
    this.skipSpaces();
    while (this.peek() === '.' || this.peek() === '[') {
      steps.push(this.parseStep());
      if (steps.length > LIMITS.steps) invalid();
      this.skipSpaces();
    }
    return steps;
  }

  private parseTextPredicate(kind: 'literal' | 'token'): Predicate {
    const operand = this.parseTextOperand();
    this.expect(',');
    this.skipSpaces();
    const quote = this.peek();
    if (quote !== '"' && quote !== "'") invalid();
    const term = this.parseString(quote);
    if (kind === 'token' && (!term || /[ \t\f\r\n]/u.test(term))) {
      invalid();
    }
    this.skipSpaces();
    this.expect(')');
    return { kind, ...operand, term };
  }

  private parseTextOperand(): { path: readonly SelectorStep[]; direction: 'name' | 'value' } {
    this.skipSpaces();
    const direction = this.consume('name(') ? 'name' : 'value';
    const wrapped = direction === 'name' || this.consume('value(');
    if (wrapped) this.skipSpaces();
    this.expect('@');
    const path = this.parsePredicatePath();
    if (wrapped) {
      this.expect(')');
      this.skipSpaces();
    }
    if (direction === 'name') namedMember(path);
    return { path, direction };
  }

  private parseIndexOrLegacyFilter(): SelectorStep {
    this.expect('[');
    if (this.consume('@')) {
      const name = this.parseName();
      this.expect('=');
      const value = this.parseScalar();
      this.expect(']');
      return {
        kind: 'filter',
        predicate: {
          kind: 'compare',
          path: [{ kind: 'property', name }],
          operator: '=',
          value,
        },
      };
    }
    const digits = this.readWhile(/[0-9]/u);
    if (!digits) invalid();
    this.expect(']');
    return { kind: 'index', index: Number(digits) };
  }

  private parseScalar(): string | number | boolean | null {
    this.skipSpaces();
    const char = this.peek();
    if (char === '"' || char === "'") return this.parseString(char);
    const token = this.readWhile(/[^\]\)\s]/u);
    if (token.length > LIMITS.literalLength) invalid();
    if (token === 'true') return true;
    if (token === 'false') return false;
    if (token === 'null') return null;
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(token)) return Number(token);
    invalid();
  }

  private parseOperator(): CompareOperator | '' {
    this.skipSpaces();
    for (const operator of ['>=', '<=', '!=', '=', '>', '<'] as const)
      if (this.consume(operator)) return operator;
    return '';
  }

  private parseName(): string {
    const name = this.readWhile(/[A-Za-z0-9_:\-${}]/u);
    if (!name || name.length > LIMITS.literalLength) invalid();
    return name;
  }

  private parseQuoted(close: string): string {
    const quote = this.peek();
    if (quote !== '"' && quote !== "'") invalid();
    const value = this.parseString(quote);
    this.expect(close);
    return value;
  }

  private parseString(quote: string): string {
    this.expect(quote);
    let value = '';
    while (this.cursor < this.source.length) {
      const char = this.source[this.cursor++] ?? '';
      if (char === quote) {
        if (value.length > LIMITS.literalLength) invalid();
        return value;
      }
      if (char === '\\') {
        const next = this.source[this.cursor++] ?? '';
        if (next !== quote && next !== '\\') invalid();
        value += next;
      } else value += char;
    }
    invalid();
  }

  private readWhile(pattern: RegExp): string {
    const start = this.cursor;
    while (
      this.cursor < this.source.length &&
      pattern.test(this.source[this.cursor] ?? '')
    )
      this.cursor += 1;
    return this.source.slice(start, this.cursor);
  }

  private skipSpaces(): void {
    this.readWhile(/\s/u);
  }

  private consume(token: string): boolean {
    if (!this.source.startsWith(token, this.cursor)) return false;
    this.cursor += token.length;
    return true;
  }

  private expect(token: string): void {
    if (!this.consume(token)) invalid();
  }

  private peek(): string {
    return this.source[this.cursor] ?? '';
  }
}

function evaluateSelector(
  data: unknown,
  selector: CompiledSelector,
): readonly unknown[] {
  const state: EvalState = { visited: 0 };
  let current: readonly unknown[] = [data];
  for (const step of selector.steps) current = applyStep(current, step, state);
  // Cada ocorrência projetada conserva sua posição, mesmo com valor ou nome repetido.
  if (selector.steps.some((step) => step.kind === 'project')) return current;
  // O Set conserva a primeira ocorrência e compara objetos por identidade.
  return [...new Set(current)];
}

function applyStep(
  nodes: readonly unknown[],
  step: SelectorStep,
  state: EvalState,
): readonly unknown[] {
  const result: unknown[] = [];
  for (const node of nodes) {
    visit(state);
    if (step.kind === 'property') pushAll(result, selectProperty(node, step.name));
    else if (step.kind === 'attribute') pushDefined(result, selectAttribute(node, step.name));
    else if (step.kind === 'text') pushDefined(result, selectText(node));
    else if (step.kind === 'index') pushDefined(result, Array.isArray(node) ? node[step.index] : undefined);
    else if (step.kind === 'wildcard') pushAll(result, selectChildren(node));
    else if (step.kind === 'filter' || step.kind === 'project') {
      const candidates =
        Array.isArray(node) || isXmlNode(node) ? selectChildren(node) : [node];
      for (const candidate of candidates) {
        if (step.kind === 'project') projectMembers(candidate, step.predicate, step.direction, state, result);
        else if (matchesPredicate(candidate, step.predicate, state)) result.push(candidate);
      }
    } else pushAll(result, selectRecursive(node, step.target, state, 0));
    if (result.length > LIMITS.results) invalid();
  }
  return result;
}

function matchesPredicate(
  node: unknown,
  predicate: Predicate,
  state: EvalState,
): boolean {
  if (predicate.kind === 'not') return !matchesPredicate(node, predicate.inner, state);
  if ((predicate.kind === 'literal' || predicate.kind === 'token') && predicate.direction === 'name') {
    return selectMembers(node, predicate.path, state).some(({ name }) =>
      matchesMemberValue(name, predicate, state),
    );
  }
  let values: readonly unknown[] = [node];
  for (const step of predicate.path) values = applyStep(values, step, state);
  if (predicate.kind === 'exists') return values.length > 0;
  return values.some((value) => matchesMemberValue(value, predicate, state));
}

function matchesMemberValue(value: unknown, predicate: PositivePredicate, state: EvalState): boolean {
  if (predicate.kind === 'exists') return true;
  if (predicate.kind === 'literal') return typeof value === 'string' && value.includes(predicate.term);
  if (predicate.kind === 'token') {
    return predicate.direction === 'name' ? value === predicate.term : matchesToken(value, predicate.term, state);
  }
  return compareScalar(value, predicate.operator, predicate.value);
}

function projectMembers(
  node: unknown, predicate: PositivePredicate, direction: 'name' | 'value', state: EvalState, result: unknown[],
): void {
  const testName = (predicate.kind === 'literal' || predicate.kind === 'token') && predicate.direction === 'name';
  for (const { parent, name } of selectMembers(node, predicate.path, state)) {
    // Só lê o valor se a comparação ou a projeção o exigir.
    let value: unknown;
    if (testName) {
      if (!matchesMemberValue(name, predicate, state)) continue;
      if (direction === 'value') value = parent[name];
    } else if (predicate.kind !== 'exists' || direction === 'value') {
      value = parent[name];
      if (!matchesMemberValue(value, predicate, state)) continue;
    }
    if (result.length >= LIMITS.results) invalid();
    result.push(direction === 'name' ? name : value);
  }
}

/** Exige uma ocorrência identificável em projeções e comparações por nome. */
function namedMember(path: readonly SelectorStep[]) {
  const last = path[path.length - 1];
  if (last?.kind !== 'property' && last?.kind !== 'wildcard') invalid();
  return last;
}

function selectMembers(node: unknown, path: readonly SelectorStep[], state: EvalState): MapMember[] {
  const last = namedMember(path);
  let parents: readonly unknown[] = [node];
  for (const step of path.slice(0, -1)) parents = applyStep(parents, step, state);
  const members: MapMember[] = [];
  for (const parent of new Set(parents)) {
    visit(state);
    if (!parent || typeof parent !== 'object' || Array.isArray(parent) || isXmlNode(parent)) continue;
    const keys = last.kind === 'property' ? [last.name] : Object.keys(parent);
    for (const key of keys) {
      visit(state);
      if (BLOCKED_KEYS.has(key) || !Object.prototype.hasOwnProperty.call(parent, key)) continue;
      if (members.length >= LIMITS.results) invalid();
      members.push({ parent: parent as Record<string, unknown>, name: key });
    }
  }
  return members;
}

function matchesToken(value: unknown, term: string, state: EvalState): boolean {
  if (Array.isArray(value)) {
    for (const member of value) {
      visit(state);
      if (member === term) return true;
    }
    return false;
  }
  if (typeof value !== 'string') return false;
  const cache = state.tokensByText ??= new Map<string, ReadonlySet<string>>();
  const cached = cache.get(value);
  if (cached) return cached.has(term);
  const tokens = new Set<string>();
  for (const match of value.matchAll(/[^ \t\f\r\n]+/gu)) {
    visit(state);
    tokens.add(match[0]);
  }
  cache.set(value, tokens);
  return tokens.has(term);
}

function compareScalar(
  actual: unknown,
  operator: CompareOperator,
  expected: string | number | boolean | null,
): boolean {
  const normalized = normalizeScalar(actual);
  if (operator === '=') return normalized === expected;
  if (operator === '!=') return normalized !== expected;
  if (typeof normalized !== 'number' || typeof expected !== 'number') return false;
  if (operator === '>') return normalized > expected;
  if (operator === '>=') return normalized >= expected;
  if (operator === '<') return normalized < expected;
  return normalized <= expected;
}

function normalizeScalar(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (['string', 'number', 'boolean'].includes(typeof value))
    return value as string | number | boolean;
  return String(value);
}

function selectProperty(node: unknown, name: string): readonly unknown[] {
  if (Array.isArray(node)) return [];
  if (isXmlNode(node)) return xmlChildrenByName(node, name);
  if (
    node &&
    typeof node === 'object' &&
    !BLOCKED_KEYS.has(name) &&
    Object.prototype.hasOwnProperty.call(node, name)
  )
    return [(node as Record<string, unknown>)[name]];
  return [];
}

function selectAttribute(node: unknown, name: string): unknown {
  if (!isXmlNode(node)) return undefined;
  const element = node as Element;
  if (name.startsWith('{')) {
    const close = name.indexOf('}');
    if (close > 1) return element.getAttributeNS(name.slice(1, close), name.slice(close + 1)) ?? undefined;
  }
  return element.getAttribute(name) ?? undefined;
}

function selectText(node: unknown): unknown {
  if (isXmlNode(node)) return (node as Element).textContent ?? '';
  return typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean' ? String(node) : undefined;
}

function selectChildren(node: unknown): readonly unknown[] {
  if (Array.isArray(node)) return node;
  if (isXmlNode(node))
    return Array.from((node as Element).childNodes).filter(
      (child) => (child as Node).nodeType === 1,
    );
  if (node && typeof node === 'object')
    return Object.keys(node)
      .filter((key) => !BLOCKED_KEYS.has(key))
      .map((key) => (node as Record<string, unknown>)[key]);
  return [];
}

function selectRecursive(
  node: unknown,
  target: SelectorStep,
  state: EvalState,
  depth: number,
): readonly unknown[] {
  if (depth > LIMITS.recursiveDepth) invalid();
  const result = [...applyStep([node], target, state)];
  for (const child of selectChildren(node))
    result.push(...selectRecursive(child, target, state, depth + 1));
  return result;
}

function isXmlNode(value: unknown): value is Element {
  if (!value || typeof value !== 'object' || !('nodeType' in value) ||
      !('childNodes' in value) || !('tagName' in value)) return false;
  // Verifica o método do DOM sem executar getters de membros homônimos.
  for (let proto: object | null = value; proto; proto = Object.getPrototypeOf(proto)) {
    const method = Object.getOwnPropertyDescriptor(proto, 'getAttribute');
    if (method) return typeof method.value === 'function';
  }
  return false;
}

function xmlChildrenByName(node: unknown, name: string): readonly unknown[] {
  if (!isXmlNode(node)) return [];
  return Array.from(node.childNodes).filter((child) => {
    const item = child as Element;
    if (item.nodeType !== 1) return false;
    if (name.startsWith('{')) {
      const close = name.indexOf('}');
      return close > 1 && item.namespaceURI === name.slice(1, close) && item.localName === name.slice(close + 1);
    }
    return item.localName === name || item.nodeName === name;
  });
}

function pushAll(target: unknown[], values: readonly unknown[]): void {
  for (const value of values) pushDefined(target, value);
}

function pushDefined(target: unknown[], value: unknown): void {
  if (value !== undefined) target.push(value);
}

function visit(state: EvalState): void {
  state.visited += 1;
  if (state.visited > LIMITS.visitedNodes) invalid();
}

function materialize(
  values: readonly unknown[],
  mode: ResultMode,
): string | null {
  if (mode === 'exists') return values.length > 0 ? 'true' : 'false';
  if (mode === 'count') return String(values.length);
  if (mode === 'all') return stableJson(values);
  const selected = mode === 'first' ? values[0] : values.length === 1 ? values[0] : values;
  if (selected === undefined || selected === null) return null;
  if (Array.isArray(selected)) return selected.length ? stableJson(selected) : null;
  return typeof selected === 'object' && !isXmlNode(selected) ? String(selected) : String(toJsonValue(selected));
}

function toJsonValue(value: unknown): unknown {
  if (isXmlNode(value)) return (value as Element).textContent ?? '';
  if (Array.isArray(value)) return value.map(toJsonValue);
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort())
      if (!BLOCKED_KEYS.has(key)) result[key] = toJsonValue((value as Record<string, unknown>)[key]);
    return result;
  }
  return value;
}

function stableJson(value: unknown): string {
  return JSON.stringify(toJsonValue(value));
}
