/*
 * Origem: https://github.com/jcempro/DSLens
 * Autor: JeanCarloEM - https://jeancarloem.com
 * Licença: MPL-2.0 - https://mozilla.org/MPL/2.0/
 * Resumo: uso, cópia, modificação e distribuição conforme a MPL-2.0.
 */
/** Encerra uma validação interna. A fachada trata a falha sem expor a entrada. */
function invalid() {
    throw new SyntaxError('Invalid DSL');
}
const DSL_EXPRESSION = /\$\{\s*(["']).+?\1\s*\}/u;
const BLOCKED_HEADERS = new Set([
    'connection',
    'content-length',
    'host',
    'transfer-encoding',
]);
const isArray = Array.isArray;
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
};
/** Interpreta a origem e o request opcional sem executar I/O. */
export function parseDslExpression(source) {
    const prefix = source.match(/^\$\{\s*(["'])(.*?)\1/u);
    if (!prefix)
        return null;
    const url = prefix[2] ?? '';
    let cursor = prefix[0].length;
    while (/\s/u.test(source[cursor] ?? ''))
        cursor += 1;
    let request = null;
    if (source[cursor] === ';') {
        const close = findExpressionClose(source, cursor + 1);
        if (close < 0)
            return null;
        let parameter = source.slice(cursor + 1, close).trim();
        if (parameter.startsWith('request='))
            parameter = parameter.slice('request='.length).trim();
        else if (!parameter.startsWith('{'))
            return null;
        try {
            request = validateRequest(JSON.parse(parameter));
        }
        catch {
            return null;
        }
        cursor = close;
    }
    if (source[cursor] !== '}')
        return null;
    const path = source.slice(cursor + 1);
    if (!url ||
        !/^https?:\/\//u.test(url) ||
        !isSelectorStart(path))
        return null;
    return { url, path, request };
}
/** Localiza o fechamento externo, ignorando chaves dentro de strings JSON. */
function findExpressionClose(source, start) {
    let depth = 1;
    let quote = '';
    let escaped = false;
    for (let index = start; index < source.length; index += 1) {
        const character = source[index] ?? '';
        if (quote) {
            if (escaped)
                escaped = false;
            else if (character === '\\')
                escaped = true;
            else if (character === quote)
                quote = '';
            continue;
        }
        if (character === '"')
            quote = character;
        else if (character === '{')
            depth += 1;
        else if (character === '}' && --depth === 0)
            return index;
    }
    return -1;
}
/** Valida o objeto request e aplica defaults sem coerção silenciosa. */
function validateRequest(value) {
    if (!value || typeof value !== 'object' || isArray(value))
        invalid();
    const input = value;
    if (Object.keys(input).some((key) => !['method', 'query', 'headers', 'body'].includes(key)))
        invalid();
    const method = input.method ?? 'GET';
    if (method !== 'GET' && method !== 'POST' && method !== 'HEAD')
        invalid();
    const query = validateScalarRecord(input.query ?? {});
    const headers = validateHeaders(input.headers ?? {});
    const body = input.body;
    if (body !== undefined) {
        if (method === 'GET' ||
            !body ||
            typeof body !== 'object' ||
            isArray(body))
            invalid();
        const bodyObject = body;
        if (!['json', 'form', 'text'].includes(String(bodyObject.encoding)))
            invalid();
        if (!Object.prototype.hasOwnProperty.call(bodyObject, 'value'))
            invalid();
        return {
            method,
            query,
            headers,
            body: {
                encoding: bodyObject.encoding,
                value: bodyObject.value,
            },
        };
    }
    return { method, query, headers };
}
function validateScalarRecord(value) {
    if (!value || typeof value !== 'object' || isArray(value))
        invalid();
    const result = Object.create(null);
    for (const [key, item] of Object.entries(value)) {
        if (!['string', 'number', 'boolean'].includes(typeof item))
            invalid();
        result[key] = item;
    }
    return result;
}
function validateHeaders(value) {
    if (!value || typeof value !== 'object' || isArray(value))
        invalid();
    const result = Object.create(null);
    for (const [key, item] of Object.entries(value)) {
        if (BLOCKED_HEADERS.has(key.toLowerCase()))
            invalid();
        if (typeof item === 'string')
            result[key] = item;
        else if (item &&
            typeof item === 'object' &&
            !isArray(item) &&
            typeof item.env === 'string' &&
            Object.keys(item).length === 1)
            result[key] = { env: item.env };
        else
            invalid();
    }
    return result;
}
/** Detecta uma expressão DSL canônica sem executar I/O. */
export function hasParserExpression(source) {
    return DSL_EXPRESSION.test(source) || parseDslExpression(source) !== null;
}
/** Resolve sincronamente um path canônico sobre dado estruturado carregado. */
export function resolveDslData(data, path, callback) {
    const parser = new SelectorParser(path);
    try {
        const compiled = parser.parsePath();
        const values = evaluateSelector(data, compiled);
        return materialize(values, compiled.mode);
    }
    catch {
        // Nunca encaminhar texto de exceção, expressão ou dados ao observador.
        try {
            callback?.('INVALID_PATH select ' + parser.cursor, 'error');
        }
        catch {
            // Falha de telemetria não altera a ausência.
        }
        return null;
    }
}
/** Constrói resultado estruturado para integrações e transportes assíncronos. */
export function toDslResult(value, code = 'INVALID_PATH') {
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
/** Discriminantes internos da árvore de seleção, sem alterar a sintaxe pública. */
var Kind;
(function (Kind) {
    Kind[Kind["Property"] = 1] = "Property";
    Kind[Kind["Legacy"] = 2] = "Legacy";
    Kind[Kind["Attribute"] = 3] = "Attribute";
    Kind[Kind["Text"] = 4] = "Text";
    Kind[Kind["Index"] = 5] = "Index";
    Kind[Kind["Wildcard"] = 6] = "Wildcard";
    Kind[Kind["Recursive"] = 7] = "Recursive";
    Kind[Kind["Filter"] = 8] = "Filter";
    Kind[Kind["Project"] = 9] = "Project";
    Kind[Kind["Not"] = 10] = "Not";
    Kind[Kind["Exists"] = 11] = "Exists";
    Kind[Kind["Literal"] = 12] = "Literal";
    Kind[Kind["Token"] = 13] = "Token";
    Kind[Kind["Compare"] = 14] = "Compare";
})(Kind || (Kind = {}));
var Direction;
(function (Direction) {
    Direction[Direction["Value"] = 0] = "Value";
    Direction[Direction["Name"] = 1] = "Name";
})(Direction || (Direction = {}));
function isSelectorStart(path) {
    return /^(?:[.[]|(?:first|all|count|exists)\()/u.test(path);
}
/** Consome a consulta uma vez. O cursor indica o ponto da falha sem revelar o texto. */
class SelectorParser {
    constructor(source) {
        this.source = source;
        this.cursor = 0;
        this.filters = 0;
    }
    /** Valida a função de cardinalidade e os passos antes de consultar os dados. */
    parsePath() {
        if (this.source.length > LIMITS.queryLength)
            invalid();
        this.source = this.source.trimEnd();
        this.skipSpaces();
        const wrapper = this.source.slice(this.cursor).match(/^(first|all|count|exists)\(/u);
        if (wrapper) {
            if (!this.source.endsWith(')'))
                invalid();
            this.cursor += wrapper[0].length;
            // Somente o fechamento externo sai do caminho. O parser exige o consumo integral.
            this.source = this.source.slice(0, -1);
        }
        const steps = [];
        while (this.cursor < this.source.length) {
            if (steps.length >= LIMITS.steps)
                invalid();
            steps.push(this.parseStep());
        }
        return { mode: (wrapper?.[1] ?? 'default'), steps };
    }
    parseStep() {
        if (this.consume('.')) {
            if (this.consume('.'))
                return { kind: Kind.Recursive, target: this.parseRecursiveTarget() };
            if (this.consume('text()'))
                return { kind: Kind.Text };
            return this.parseRecursiveTarget();
        }
        if (this.consume('[*]'))
            return { kind: Kind.Wildcard };
        const step = this.consume('[?(') ? this.parseFilter() : this.parseIndexOrLegacyFilter();
        if (step.kind !== Kind.Filter || !this.consume('->'))
            return step;
        if (this.consume('item'))
            return step;
        const direction = this.consume('name') ? Direction.Name : Direction.Value;
        if (direction === Direction.Value)
            this.expect('value');
        const predicate = step.predicate;
        if (predicate.kind === Kind.Not)
            invalid();
        namedMember(predicate.path, direction, byName(predicate));
        return { kind: Kind.Project, predicate, direction };
    }
    /** O mesmo alvo pode seguir o ponto simples ou o passo recursivo. */
    parseRecursiveTarget() {
        if (this.consume('@')) {
            // O nome expandido mantém toda a URI dentro das chaves.
            const name = this.source.slice(this.cursor).match(/^(?:\{[^{}]+\}[A-Za-z0-9_-]+|[A-Za-z0-9_:$-]+)/u)?.[0];
            if (!name || name.length > LIMITS.literalLength)
                invalid();
            this.cursor += name.length;
            return { kind: Kind.Attribute, name };
        }
        return { kind: Kind.Property, name: this.consume('[') ? this.parseQuoted(']') : this.parseName() };
    }
    /** Compila o filtro inteiro antes de iniciar o percurso dos dados. */
    parseFilter() {
        if (++this.filters > LIMITS.filters)
            invalid();
        const predicate = this.parsePredicate(0);
        this.skipSpaces();
        this.expect(')]');
        return { kind: Kind.Filter, predicate };
    }
    /** O prefixo nega a comparação ou existência completa, inclusive sem ocorrências. */
    parsePredicate(depth) {
        if (depth > LIMITS.steps)
            invalid();
        this.skipSpaces();
        if (this.consume('!'))
            return { kind: Kind.Not, inner: this.parsePredicate(depth + 1) };
        if (this.consume('(')) {
            const inner = this.parsePredicate(depth + 1);
            this.skipSpaces();
            this.expect(')');
            return inner;
        }
        if (this.consume('literal('))
            return this.parseTextPredicate(Kind.Literal);
        if (this.consume('token('))
            return this.parseTextPredicate(Kind.Token);
        this.expect('@');
        const path = this.parsePredicatePath();
        const operator = this.parseOperator();
        if (!operator)
            return { kind: Kind.Exists, path };
        return { kind: Kind.Compare, path, operator, value: this.parseScalar() };
    }
    /** Mantém o cursor e o orçamento de filtros ao ler passos relativos ao candidato. */
    parsePredicatePath() {
        const steps = [];
        this.skipSpaces();
        while (this.peek() === '.' || this.peek() === '[') {
            steps.push(this.parseStep());
            if (steps.length > LIMITS.steps)
                invalid();
            this.skipSpaces();
        }
        return steps;
    }
    parseTextPredicate(kind) {
        const operand = this.parseTextOperand();
        this.expect(',');
        this.skipSpaces();
        const term = this.parseQuoted();
        if (kind === Kind.Token && (!term || /[ \t\f\r\n]/u.test(term))) {
            invalid();
        }
        this.skipSpaces();
        this.expect(')');
        return { kind, ...operand, term };
    }
    parseTextOperand() {
        this.skipSpaces();
        const direction = this.consume('name(') ? Direction.Name : Direction.Value;
        const wrapped = direction === Direction.Name || this.consume('value(');
        if (wrapped)
            this.skipSpaces();
        this.expect('@');
        const path = this.parsePredicatePath();
        if (wrapped) {
            this.expect(')');
            this.skipSpaces();
        }
        if (direction === Direction.Name)
            namedMember(path);
        return { path, direction };
    }
    parseIndexOrLegacyFilter() {
        this.expect('[');
        if (this.consume('@')) {
            const name = this.parseName();
            this.expect('=');
            const value = this.parseScalar();
            this.expect(']');
            return {
                kind: Kind.Filter,
                predicate: {
                    kind: Kind.Compare,
                    path: [{ kind: Kind.Legacy, name }],
                    operator: '=',
                    value,
                },
            };
        }
        const digits = this.readWhile(/[0-9]/u);
        if (!digits)
            invalid();
        this.expect(']');
        return { kind: Kind.Index, index: Number(digits) };
    }
    parseScalar() {
        this.skipSpaces();
        const char = this.peek();
        if (char === '"' || char === "'")
            return this.parseString(char);
        const token = this.readWhile(/[^\]\)\s]/u);
        if (token.length > LIMITS.literalLength)
            invalid();
        if (token === 'true')
            return true;
        if (token === 'false')
            return false;
        if (token === 'null')
            return null;
        if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(token))
            return Number(token);
        invalid();
    }
    parseOperator() {
        this.skipSpaces();
        for (const operator of ['>=', '<=', '!=', '=', '>', '<'])
            if (this.consume(operator))
                return operator;
        return '';
    }
    parseName() {
        const name = this.readWhile(/[A-Za-z0-9_:\-${}]/u);
        if (!name || name.length > LIMITS.literalLength)
            invalid();
        return name;
    }
    parseQuoted(close) {
        const quote = this.peek();
        if (quote !== '"' && quote !== "'")
            invalid();
        const value = this.parseString(quote);
        if (close)
            this.expect(close);
        return value;
    }
    parseString(quote) {
        this.expect(quote);
        let value = '';
        while (this.cursor < this.source.length) {
            const char = this.source[this.cursor++] ?? '';
            if (char === quote) {
                if (value.length > LIMITS.literalLength)
                    invalid();
                return value;
            }
            if (char === '\\') {
                const next = this.source[this.cursor++] ?? '';
                if (next !== quote && next !== '\\')
                    invalid();
                value += next;
            }
            else
                value += char;
        }
        invalid();
    }
    readWhile(pattern) {
        const start = this.cursor;
        while (this.cursor < this.source.length &&
            pattern.test(this.source[this.cursor] ?? ''))
            this.cursor += 1;
        return this.source.slice(start, this.cursor);
    }
    skipSpaces() {
        this.readWhile(/\s/u);
    }
    consume(token) {
        if (!this.source.startsWith(token, this.cursor))
            return false;
        this.cursor += token.length;
        return true;
    }
    expect(token) {
        if (!this.consume(token))
            invalid();
    }
    peek() {
        return this.source[this.cursor] ?? '';
    }
}
function evaluateSelector(data, selector) {
    const state = { visited: 0 };
    let current = [data];
    for (const step of selector.steps)
        current = applyStep(current, step, state);
    // Cada ocorrência projetada conserva sua posição, mesmo com valor ou nome repetido.
    if (selector.steps.some((step) => step.kind === Kind.Project))
        return current;
    // O Set conserva a primeira ocorrência e compara objetos por identidade.
    return [...new Set(current)];
}
function applyStep(nodes, step, state) {
    const result = [];
    for (const node of nodes) {
        visit(state);
        if (step.kind === Kind.Index)
            pushDefined(result, isArray(node) ? ownValue(node, step.index) : undefined);
        else if (step.kind === Kind.Recursive)
            pushAll(result, selectRecursive(node, step.target, state, 0));
        else if (step.kind === Kind.Filter || step.kind === Kind.Project) {
            // O elemento XML já é o candidato. Apenas as sequências são expandidas.
            for (const candidate of isArray(node) ? selectChildren(node, state) : [node]) {
                if (step.kind === Kind.Project)
                    projectMembers(candidate, step.predicate, step.direction, state, result);
                else if (matchesPredicate(candidate, step.predicate, state)) {
                    result.push(candidate);
                    if (step.predicate.kind === Kind.Compare && step.predicate.path[0]?.kind === Kind.Legacy && isXmlNode(candidate))
                        return result;
                }
            }
        }
        else if (step.kind === Kind.Wildcard)
            pushAll(result, selectChildren(node, state));
        else if (isXmlNode(node)) {
            for (const member of xmlMembers(node, step, state))
                result.push(member.value);
        }
        else if (step.kind === Kind.Text) {
            if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean')
                result.push(String(node));
        }
        else if (step.kind !== Kind.Attribute && node && typeof node === 'object' && !isArray(node)) {
            pushDefined(result, ownValue(node, step.name));
        }
        if (result.length > LIMITS.results)
            invalid();
    }
    return result;
}
function byName(predicate) {
    return (predicate.kind === Kind.Literal || predicate.kind === Kind.Token) && predicate.direction === Direction.Name;
}
function matchesPredicate(node, predicate, state) {
    if (predicate.kind === Kind.Not)
        return !matchesPredicate(node, predicate.inner, state);
    if (byName(predicate)) {
        return selectMembers(node, predicate.path, state).some(({ name }) => matchesMemberValue(name, predicate, state));
    }
    let values = [node];
    for (const step of predicate.path)
        values = applyStep(values, step, state);
    if (predicate.kind === Kind.Exists)
        return values.length > 0;
    return values.some((value) => matchesMemberValue(memberValue(value, state), predicate, state));
}
function memberValue(value, state) {
    return isXmlNode(value) ? xmlText(value, state) : value;
}
function matchesMemberValue(value, predicate, state) {
    if (predicate.kind === Kind.Exists)
        return true;
    if (predicate.kind === Kind.Literal)
        return typeof value === 'string' && value.includes(predicate.term);
    if (predicate.kind === Kind.Token) {
        return predicate.direction === Direction.Name ? value === predicate.term : matchesToken(value, predicate.term, state);
    }
    return compareScalar(value, predicate.operator, predicate.value);
}
function projectMembers(node, predicate, direction, state, result) {
    const testName = byName(predicate);
    for (const { name, value } of selectMembers(node, predicate.path, state)) {
        // Ler o texto no máximo uma vez, sem descer em membros rejeitados pelo nome.
        if (testName && !matchesMemberValue(name, predicate, state))
            continue;
        const scalar = direction === Direction.Value || (!testName && predicate.kind !== Kind.Exists)
            ? memberValue(value, state) : value;
        if (!testName && !matchesMemberValue(scalar, predicate, state))
            continue;
        if (result.length >= LIMITS.results)
            invalid();
        result.push(direction === Direction.Name ? name : scalar);
    }
}
/** Exige uma ocorrência identificável em projeções e comparações por nome. */
function namedMember(path, direction = Direction.Name, self = true) {
    const last = path[path.length - 1];
    const kind = last?.kind;
    if ((kind === undefined && self) || (kind === Kind.Text && direction === Direction.Value))
        return;
    if (kind !== Kind.Attribute && !mapStep(last))
        invalid();
}
function mapStep(step) {
    return step?.kind === Kind.Property || step?.kind === Kind.Legacy || step?.kind === Kind.Wildcard;
}
function selectMembers(node, path, state) {
    const last = path[path.length - 1];
    let parents = [node];
    for (const step of path.slice(0, -1))
        parents = applyStep(parents, step, state);
    const members = [];
    for (const parent of new Set(parents)) {
        visit(state);
        if (!parent || typeof parent !== 'object' || isArray(parent))
            continue;
        if (isXmlNode(parent)) {
            members.push(...xmlMembers(parent, last, state));
            if (members.length > LIMITS.results)
                invalid();
            continue;
        }
        if (!mapStep(last))
            continue;
        const keys = last.kind === Kind.Wildcard ? dataKeys(parent) : [last.name];
        for (const key of keys) {
            visit(state);
            const value = ownValue(parent, key);
            if (value === undefined)
                continue;
            if (members.length >= LIMITS.results)
                invalid();
            members.push({ value, name: key });
        }
    }
    return members;
}
function matchesToken(value, term, state) {
    if (isArray(value)) {
        for (let i = 0; i < value.length; i++) {
            visit(state);
            if (ownValue(value, i) === term)
                return true;
        }
        return false;
    }
    if (typeof value !== 'string')
        return false;
    const cache = state.tokensByText ??= new Map();
    const cached = cache.get(value);
    if (cached)
        return cached.has(term);
    const tokens = new Set();
    for (const match of value.matchAll(/[^ \t\f\r\n]+/gu)) {
        visit(state);
        tokens.add(match[0]);
    }
    cache.set(value, tokens);
    return tokens.has(term);
}
function compareScalar(actual, operator, expected) {
    if (actual && typeof actual === 'object')
        return false;
    if (operator === '=')
        return actual === expected;
    if (operator === '!=')
        return actual !== expected;
    if (typeof actual !== 'number' || typeof expected !== 'number')
        return false;
    if (operator === '>')
        return actual > expected;
    if (operator === '>=')
        return actual >= expected;
    if (operator === '<')
        return actual < expected;
    return actual <= expected;
}
/** Aceita somente dados próprios. Descritores de acesso não têm valor de dados. */
function ownValue(node, key) {
    if (BLOCKED_KEYS.has(key))
        return;
    const value = Object.getOwnPropertyDescriptor(node, key)?.value;
    if (typeof value !== 'function')
        return value;
}
function dataKeys(node) {
    const keys = Object.keys(node);
    if (keys.length > LIMITS.visitedNodes)
        invalid();
    return keys;
}
function selectChildren(node, state) {
    if (isArray(node)) {
        if (node.length > LIMITS.visitedNodes)
            invalid();
        const result = [];
        for (let i = 0; i < node.length; i++)
            pushDefined(result, ownValue(node, i));
        return result;
    }
    if (isXmlNode(node))
        return xmlMembers(node, { kind: Kind.Wildcard }, state).map(member => member.value);
    if (node && typeof node === 'object')
        return dataKeys(node).map((key) => ownValue(node, key)).filter((item) => item !== undefined);
    return [];
}
function selectRecursive(node, target, state, depth) {
    if (depth > LIMITS.recursiveDepth)
        invalid();
    const result = [...applyStep([node], target, state)];
    for (const child of selectChildren(node, state))
        result.push(...selectRecursive(child, target, state, depth + 1));
    return result;
}
function isXmlNode(value) {
    if (!value || typeof value !== 'object' || !('nodeType' in value) || typeof Element === 'undefined')
        return false;
    // A marca nativa aceita elementos de outro frame sem invocar métodos do dado.
    try {
        Element.prototype.hasAttribute.call(value, 'id');
        return true;
    }
    catch {
        return false;
    }
}
/** Usa os acessores nativos do DOM mesmo com campos homônimos no dado ou outro frame. */
function xmlField(node, key) {
    return Reflect.get(Node.prototype, key, node);
}
function xmlText(node, state, depth = 0) {
    if (depth > LIMITS.recursiveDepth)
        invalid();
    let text = '';
    xmlField(node, 'childNodes').forEach(child => {
        visit(state);
        const type = xmlField(child, 'nodeType');
        if (type === 1)
            text += xmlText(child, state, depth + 1);
        if (type === 3 || type === 4)
            text += xmlField(child, 'nodeValue');
    });
    return text;
}
/** Mantém o elemento até a projeção e distingue o nome local do expandido. */
function xmlMembers(node, step, state) {
    if (step?.kind === Kind.Text)
        return [{ name: undefined, value: xmlText(node, state) }];
    if (step?.kind === Kind.Attribute || step?.kind === Kind.Legacy) {
        const { name } = step;
        const end = name.indexOf('}');
        const value = Element.prototype.getAttributeNS.call(node, end < 0 ? null : name.slice(1, end), name.slice(end + 1));
        return value === null ? [] : [{ name, value }];
    }
    const members = [];
    function add(value) {
        const local = Reflect.get(Element.prototype, 'localName', value);
        const uri = Reflect.get(Element.prototype, 'namespaceURI', value);
        const name = uri ? '{' + uri + '}' + local : local;
        if (step?.kind !== Kind.Property || step.name === local || step.name === name) {
            if (members.length >= LIMITS.results)
                invalid();
            members.push({ name, value });
        }
    }
    if (!step)
        add(node);
    else
        xmlField(node, 'childNodes').forEach(child => {
            visit(state);
            if (xmlField(child, 'nodeType') === 1)
                add(child);
        });
    return members;
}
function pushAll(target, values) {
    for (const value of values)
        pushDefined(target, value);
}
function pushDefined(target, value) {
    if (value !== undefined)
        target.push(value);
}
function visit(state) {
    if (++state.visited > LIMITS.visitedNodes)
        invalid();
}
function materialize(values, mode) {
    if (mode === 'exists')
        return values.length > 0 ? 'true' : 'false';
    if (mode === 'count')
        return String(values.length);
    if (mode === 'all')
        return stableJson(values);
    const selected = mode === 'first' ? values[0] : values.length === 1 ? values[0] : values;
    if (selected === undefined || selected === null)
        return null;
    if (isArray(selected))
        return selected.length ? stableJson(selected) : null;
    // O retorno legado de um mapa não deve chamar conversores fornecidos pelo dado.
    if (isXmlNode(selected))
        return xmlText(selected, { visited: 0 });
    return typeof selected === 'object' ? '[object Object]' : String(selected);
}
function toJsonValue(value, state, depth) {
    if (depth > LIMITS.recursiveDepth)
        invalid();
    visit(state);
    if (isXmlNode(value))
        return xmlText(value, state);
    if (isArray(value)) {
        if (value.length > LIMITS.visitedNodes)
            invalid();
        return Array.from({ length: value.length }, (_, i) => toJsonValue(ownValue(value, i), state, depth + 1));
    }
    if (value && typeof value === 'object') {
        const result = Object.create(null);
        for (const key of dataKeys(value).sort())
            result[key] = toJsonValue(ownValue(value, key), state, depth + 1);
        return result;
    }
    return value;
}
function stableJson(value) {
    return JSON.stringify(toJsonValue(value, { visited: 0 }, 0));
}
//# sourceMappingURL=core.js.map