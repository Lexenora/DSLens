/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/ts/plugin/global.ts
  function own(target, key) {
    return Object.getOwnPropertyDescriptor(target, key)?.value;
  }
  function compatible(candidate, version) {
    if (!candidate || typeof candidate !== "object" || own(candidate, "version") !== version)
      return false;
    return [
      "resolveParserExpression",
      "resolveDslData",
      "parseDslExpression",
      "hasParserExpression",
      "toDslResult"
    ].every((name) => typeof own(candidate, name) === "function");
  }
  function publishCore(version, browser) {
    try {
      if (!("DSLens" in globalThis)) {
        Object.defineProperty(globalThis, "DSLens", {
          value: { ...browser, version },
          configurable: true,
          enumerable: true,
          writable: true
        });
      }
      return compatible(own(globalThis, "DSLens"), version);
    } catch {
      return false;
    }
  }

  // src/ts/browser.ts
  var browser_exports = {};
  __export(browser_exports, {
    hasParserExpression: () => hasParserExpression,
    parseDslExpression: () => parseDslExpression,
    resolveDslData: () => resolveDslData,
    resolveParserExpression: () => resolveParserExpression,
    toDslResult: () => toDslResult
  });

  // src/ts/core.ts
  function invalid() {
    throw new SyntaxError("Invalid DSL");
  }
  var DSL_EXPRESSION = /\$\{\s*(["']).+?\1\s*\}/u;
  var BLOCKED_HEADERS = /* @__PURE__ */ new Set([
    "connection",
    "content-length",
    "host",
    "transfer-encoding"
  ]);
  var isArray = Array.isArray;
  var BLOCKED_KEYS = /* @__PURE__ */ new Set([
    "__proto__",
    "prototype",
    "constructor"
  ]);
  var LIMITS = {
    queryLength: 2048,
    steps: 64,
    recursiveDepth: 32,
    visitedNodes: 1e4,
    results: 1024,
    filters: 32,
    literalLength: 512
  };
  function parseDslExpression(source) {
    const prefix = source.match(/^\$\{\s*(["'])(.*?)\1/u);
    if (!prefix) return null;
    const url = prefix[2] ?? "";
    let cursor = prefix[0].length;
    while (/\s/u.test(source[cursor] ?? "")) cursor += 1;
    let request = null;
    if (source[cursor] === ";") {
      const close = findExpressionClose(source, cursor + 1);
      if (close < 0) return null;
      let parameter = source.slice(cursor + 1, close).trim();
      if (parameter.startsWith("request="))
        parameter = parameter.slice("request=".length).trim();
      else if (!parameter.startsWith("{")) return null;
      try {
        request = validateRequest(JSON.parse(parameter));
      } catch {
        return null;
      }
      cursor = close;
    }
    if (source[cursor] !== "}") return null;
    const path = source.slice(cursor + 1);
    if (!url || !/^https?:\/\//u.test(url) || !isSelectorStart(path))
      return null;
    return { url, path, request };
  }
  function findExpressionClose(source, start) {
    let depth = 1;
    let quote = "";
    let escaped = false;
    for (let index = start; index < source.length; index += 1) {
      const character = source[index] ?? "";
      if (quote) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === quote) quote = "";
        continue;
      }
      if (character === '"') quote = character;
      else if (character === "{") depth += 1;
      else if (character === "}" && --depth === 0) return index;
    }
    return -1;
  }
  function validateRequest(value) {
    if (!value || typeof value !== "object" || isArray(value))
      invalid();
    const input = value;
    if (Object.keys(input).some(
      (key) => !["method", "query", "headers", "body"].includes(key)
    ))
      invalid();
    const method = input.method ?? "GET";
    if (method !== "GET" && method !== "POST" && method !== "HEAD")
      invalid();
    const query = validateScalarRecord(input.query ?? {});
    const headers = validateHeaders(input.headers ?? {});
    const body = input.body;
    if (body !== void 0) {
      if (method === "GET" || !body || typeof body !== "object" || isArray(body))
        invalid();
      const bodyObject = body;
      if (!["json", "form", "text"].includes(String(bodyObject.encoding)))
        invalid();
      if (!Object.prototype.hasOwnProperty.call(bodyObject, "value"))
        invalid();
      return {
        method,
        query,
        headers,
        body: {
          encoding: bodyObject.encoding,
          value: bodyObject.value
        }
      };
    }
    return { method, query, headers };
  }
  function validateScalarRecord(value) {
    if (!value || typeof value !== "object" || isArray(value))
      invalid();
    const result = /* @__PURE__ */ Object.create(null);
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number", "boolean"].includes(typeof item))
        invalid();
      result[key] = item;
    }
    return result;
  }
  function validateHeaders(value) {
    if (!value || typeof value !== "object" || isArray(value))
      invalid();
    const result = /* @__PURE__ */ Object.create(null);
    for (const [key, item] of Object.entries(value)) {
      if (BLOCKED_HEADERS.has(key.toLowerCase()))
        invalid();
      if (typeof item === "string") result[key] = item;
      else if (item && typeof item === "object" && !isArray(item) && typeof item.env === "string" && Object.keys(item).length === 1)
        result[key] = { env: item.env };
      else invalid();
    }
    return result;
  }
  function hasParserExpression(source) {
    return DSL_EXPRESSION.test(source) || parseDslExpression(source) !== null;
  }
  function resolveDslData(data, path, callback) {
    return compileSelector(path, callback)?.(data) ?? null;
  }
  function compileSelector(source, callback) {
    let cursor = 0;
    let filters = 0;
    let work = 8e6;
    const deadline = Date.now() + 45e3;
    const patterns = /* @__PURE__ */ new Map();
    let diagnostic = "";
    try {
      const compiled = parsePath();
      return (data) => {
        try {
          return materialize(evaluateSelector(data, compiled), compiled.mode);
        } catch {
          return fail();
        }
      };
    } catch {
      return fail();
    }
    function fail() {
      try {
        callback?.(diagnostic || "INVALID_PATH select " + cursor, "error");
      } catch {
      }
      return null;
    }
    function parsePath() {
      if (source.length > LIMITS.queryLength) invalid();
      source = source.trimEnd();
      skipSpaces();
      const wrapper = source.slice(cursor).match(/^(first|all|count|exists)\(/u);
      if (wrapper) {
        if (!source.endsWith(")")) invalid();
        cursor += wrapper[0].length;
        source = source.slice(0, -1);
      }
      const steps = [];
      while (cursor < source.length) {
        if (steps.length >= LIMITS.steps) invalid();
        steps.push(parseStep());
      }
      return { mode: wrapper?.[1] ?? "default", steps };
    }
    function parseStep() {
      if (consume(".")) {
        if (consume(".")) return { kind: 7 /* Recursive */, target: parseRecursiveTarget() };
        if (consume("text()")) return { kind: 4 /* Text */ };
        return parseRecursiveTarget();
      }
      if (consume("[*]")) return { kind: 6 /* Wildcard */ };
      const step = consume("[?(") ? parseFilter() : parseIndexOrLegacyFilter();
      if (step.kind !== 8 /* Filter */ || !consume("->")) return step;
      if (consume("item")) return step;
      const direction = consume("name") ? 1 /* Name */ : 0 /* Value */;
      if (direction === 0 /* Value */) expect("value");
      const predicate = step.predicate;
      if (predicate.kind === 10 /* Not */) invalid();
      namedMember(predicate.path, direction, byName(predicate));
      return { kind: 9 /* Project */, predicate, direction };
    }
    function parseRecursiveTarget() {
      if (consume("@")) {
        return { kind: 3 /* Attribute */, name: parseName(true) };
      }
      return { kind: 1 /* Property */, name: consume("[") ? parseQuoted("]") : parseName() };
    }
    function parseFilter() {
      if (++filters > LIMITS.filters) invalid();
      const predicate = parsePredicate(0);
      skipSpaces();
      expect(")]");
      return { kind: 8 /* Filter */, predicate };
    }
    function parsePredicate(depth) {
      if (depth > LIMITS.steps) invalid();
      skipSpaces();
      if (consume("!")) return { kind: 10 /* Not */, inner: parsePredicate(depth + 1) };
      if (consume("(")) {
        const inner = parsePredicate(depth + 1);
        skipSpaces();
        expect(")");
        return inner;
      }
      if (consume("regex(")) return parseTextPredicate(15 /* Regex */);
      if (consume("literal(")) return parseTextPredicate(12 /* Literal */);
      if (consume("token(")) return parseTextPredicate(13 /* Token */);
      expect("@");
      const path = parsePredicatePath();
      const operator = readToken(/^(?:[<>!]=|[<>=])/u);
      if (!operator) return { kind: 11 /* Exists */, path };
      return { kind: 14 /* Compare */, path, operator, value: parseScalar() };
    }
    function parsePredicatePath() {
      const steps = [];
      skipSpaces();
      while (peek() === "." || peek() === "[") {
        steps.push(parseStep());
        if (steps.length > LIMITS.steps) invalid();
        skipSpaces();
      }
      return steps;
    }
    function parseTextPredicate(kind) {
      const position = cursor - "regex(".length;
      if (kind === 15 /* Regex */) diagnostic = "INVALID_PATH regex " + position;
      const operand = parseTextOperand();
      expect(",");
      skipSpaces();
      const term = parseQuoted();
      if (kind === 13 /* Token */ && (!term || /[ \t\f\r\n]/u.test(term))) {
        invalid();
      }
      skipSpaces();
      if (kind === 15 /* Regex */) {
        expect(",");
        skipSpaces();
        const flags = parseQuoted();
        skipSpaces();
        expect(")");
        const test = compileRegex(term, flags, position);
        diagnostic = "";
        return { kind, ...operand, term: test };
      }
      expect(")");
      return { kind, ...operand, term };
    }
    function compileRegex(pattern, flags, position) {
      if (flags === "mi") flags = "im";
      const choices = pattern.split(/[?|]/u).length - 1;
      const repeats = pattern.split(/[+*]/u).length - 1;
      if (!/^i?m?$/u.test(flags) || choices > 6 || repeats > 1 || repeats && /[(?]/u.test(pattern) || /\(\?|[{}]|\\[^nrtf.\\^$|?*+(){}\[\]-]/u.test(pattern)) invalid();
      const key = flags + ":" + pattern;
      const engine = patterns.get(key) ?? new RegExp(pattern, flags + "u");
      patterns.set(key, engine);
      const weight = (pattern.length + 1) * (1 << choices);
      return (text) => {
        const n = text.length + 1;
        work -= weight * n * (repeats ? n : 1);
        if (work < 0 || Date.now() >= deadline) {
          diagnostic = "REGEX_LIMIT regex " + position;
          invalid();
        }
        return engine.test(text);
      };
    }
    function parseTextOperand() {
      skipSpaces();
      const direction = consume("name(") ? 1 /* Name */ : 0 /* Value */;
      const wrapped = direction === 1 /* Name */ || consume("value(");
      if (wrapped) skipSpaces();
      expect("@");
      const path = parsePredicatePath();
      if (wrapped) {
        expect(")");
        skipSpaces();
      }
      if (direction === 1 /* Name */) namedMember(path);
      return { path, direction };
    }
    function parseIndexOrLegacyFilter() {
      expect("[");
      if (consume("@")) {
        const name = parseName();
        expect("=");
        const value = parseScalar();
        expect("]");
        return {
          kind: 8 /* Filter */,
          predicate: {
            kind: 14 /* Compare */,
            path: [{ kind: 2 /* Legacy */, name }],
            operator: "=",
            value
          }
        };
      }
      const digits = readToken(/^\d+/u);
      if (!digits) invalid();
      expect("]");
      return { kind: 5 /* Index */, index: Number(digits) };
    }
    function parseScalar() {
      skipSpaces();
      const char = peek();
      if (char === '"' || char === "'") return parseQuoted();
      const token = readToken(/^[^\]\)\s]+/u);
      if (token.length > LIMITS.literalLength) invalid();
      if (!/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?)$/u.test(token)) invalid();
      return JSON.parse(token);
    }
    function parseName(attribute = false) {
      const name = readToken(attribute ? /^(?:\{[^{}]+\}[\w-]+|[\w:$-]+)/u : /^[\w:{}$-]+/u);
      if (!name || name.length > LIMITS.literalLength) invalid();
      return name;
    }
    function parseQuoted(close) {
      const quote = peek();
      if (quote !== '"' && quote !== "'") invalid();
      cursor++;
      let value = "";
      while (cursor < source.length) {
        const char = source[cursor++] ?? "";
        if (char === quote) {
          if (value.length > LIMITS.literalLength) invalid();
          if (close) expect(close);
          return value;
        }
        if (char === "\\") {
          const next = source[cursor++] ?? "";
          if (next !== quote && next !== "\\") invalid();
          value += next;
        } else value += char;
      }
      invalid();
    }
    function readToken(pattern) {
      const token = source.slice(cursor).match(pattern)?.[0] ?? "";
      cursor += token.length;
      return token;
    }
    function skipSpaces() {
      readToken(/^\s+/u);
    }
    function consume(token) {
      if (!source.startsWith(token, cursor)) return false;
      cursor += token.length;
      return true;
    }
    function expect(token) {
      if (!consume(token)) invalid();
    }
    function peek() {
      return source[cursor] ?? "";
    }
  }
  function toDslResult(value, code = "INVALID_PATH") {
    return value === null ? {
      ok: false,
      value: null,
      error: {
        code,
        stage: "resolve",
        message: "DSL resolution failed"
      },
      metadata: {}
    } : { ok: true, value, error: null, metadata: {} };
  }
  function isSelectorStart(path) {
    return /^(?:[.[]|(?:first|all|count|exists)\()/u.test(path);
  }
  function evaluateSelector(data, selector) {
    const state = { visited: 0 };
    let current = [data];
    for (const step of selector.steps) current = applyStep(current, step, state);
    if (selector.steps.some((step) => step.kind === 9 /* Project */)) return current;
    return [...new Set(current)];
  }
  function applyStep(nodes, step, state) {
    const result = [];
    for (const node of nodes) {
      visit(state);
      if (step.kind === 5 /* Index */) pushDefined(result, isArray(node) ? ownValue(node, step.index) : void 0);
      else if (step.kind === 7 /* Recursive */) pushAll(result, selectRecursive(node, step.target, state, 0));
      else if (step.kind === 8 /* Filter */ || step.kind === 9 /* Project */) {
        for (const candidate of isArray(node) ? selectChildren(node, state) : [node]) {
          if (step.kind === 9 /* Project */) projectMembers(candidate, step.predicate, step.direction, state, result);
          else if (matchesPredicate(candidate, step.predicate, state)) {
            result.push(candidate);
            if (step.predicate.kind === 14 /* Compare */ && step.predicate.path[0]?.kind === 2 /* Legacy */ && isXmlNode(candidate)) return result;
          }
        }
      } else if (step.kind === 6 /* Wildcard */) pushAll(result, selectChildren(node, state));
      else if (isXmlNode(node)) {
        for (const member of xmlMembers(node, step, state)) result.push(member.value);
      } else if (step.kind === 4 /* Text */) {
        if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") result.push(String(node));
      } else if (step.kind !== 3 /* Attribute */ && node && typeof node === "object" && !isArray(node)) {
        pushDefined(result, ownValue(node, step.name));
      }
      if (result.length > LIMITS.results) invalid();
    }
    return result;
  }
  function byName(predicate) {
    return predicate.direction === 1 /* Name */;
  }
  function matchesPredicate(node, predicate, state) {
    if (predicate.kind === 10 /* Not */) return !matchesPredicate(node, predicate.inner, state);
    if (byName(predicate)) {
      return selectMembers(node, predicate.path, state).some(
        ({ name }) => matchesMemberValue(name, predicate, state)
      );
    }
    let values = [node];
    for (const step of predicate.path) values = applyStep(values, step, state);
    if (predicate.kind === 11 /* Exists */) return values.length > 0;
    return values.some((value) => matchesMemberValue(memberValue(value, state), predicate, state));
  }
  function memberValue(value, state) {
    return isXmlNode(value) ? xmlText(value, state) : value;
  }
  function matchesMemberValue(value, predicate, state) {
    if (predicate.kind === 11 /* Exists */) return true;
    if (predicate.kind === 12 /* Literal */) return typeof value === "string" && value.includes(predicate.term);
    if (predicate.kind === 15 /* Regex */) return typeof value === "string" && predicate.term(value);
    if (predicate.kind === 13 /* Token */) {
      return predicate.direction === 1 /* Name */ ? value === predicate.term : matchesToken(value, predicate.term, state);
    }
    return compareScalar(value, predicate.operator, predicate.value);
  }
  function projectMembers(node, predicate, direction, state, result) {
    const testName = byName(predicate);
    for (const { name, value } of selectMembers(node, predicate.path, state)) {
      if (testName && !matchesMemberValue(name, predicate, state)) continue;
      const scalar = direction === 0 /* Value */ || !testName && predicate.kind !== 11 /* Exists */ ? memberValue(value, state) : value;
      if (!testName && !matchesMemberValue(scalar, predicate, state)) continue;
      if (result.length >= LIMITS.results) invalid();
      result.push(direction === 1 /* Name */ ? name : scalar);
    }
  }
  function namedMember(path, direction = 1 /* Name */, self = true) {
    const last = path[path.length - 1];
    const kind = last?.kind;
    if (kind === void 0 && self || kind === 4 /* Text */ && direction === 0 /* Value */) return;
    if (kind !== 3 /* Attribute */ && !mapStep(last)) invalid();
  }
  function mapStep(step) {
    return step?.kind === 1 /* Property */ || step?.kind === 2 /* Legacy */ || step?.kind === 6 /* Wildcard */;
  }
  function selectMembers(node, path, state) {
    const last = path[path.length - 1];
    let parents = [node];
    for (const step of path.slice(0, -1)) parents = applyStep(parents, step, state);
    const members = [];
    for (const parent of new Set(parents)) {
      visit(state);
      if (!parent || typeof parent !== "object" || isArray(parent)) continue;
      if (isXmlNode(parent)) {
        members.push(...xmlMembers(parent, last, state));
        if (members.length > LIMITS.results) invalid();
        continue;
      }
      if (!mapStep(last)) continue;
      const keys = last.kind === 6 /* Wildcard */ ? dataKeys(parent) : [last.name];
      for (const key of keys) {
        visit(state);
        const value = ownValue(parent, key);
        if (value === void 0) continue;
        if (members.length >= LIMITS.results) invalid();
        members.push({ value, name: key });
      }
    }
    return members;
  }
  function matchesToken(value, term, state) {
    if (isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        visit(state);
        if (ownValue(value, i) === term) return true;
      }
      return false;
    }
    if (typeof value !== "string") return false;
    const cache = state.tokensByText ??= /* @__PURE__ */ new Map();
    const cached = cache.get(value);
    if (cached) return cached.has(term);
    const tokens = /* @__PURE__ */ new Set();
    for (const match of value.matchAll(/[^ \t\f\r\n]+/gu)) {
      visit(state);
      tokens.add(match[0]);
    }
    cache.set(value, tokens);
    return tokens.has(term);
  }
  function compareScalar(actual, operator, expected) {
    if (actual && typeof actual === "object") return false;
    if (operator === "=") return actual === expected;
    if (operator === "!=") return actual !== expected;
    if (typeof actual !== "number" || typeof expected !== "number") return false;
    if (operator === ">") return actual > expected;
    if (operator === ">=") return actual >= expected;
    if (operator === "<") return actual < expected;
    return actual <= expected;
  }
  function ownValue(node, key) {
    if (BLOCKED_KEYS.has(key)) return;
    const value = Object.getOwnPropertyDescriptor(node, key)?.value;
    if (typeof value !== "function") return value;
  }
  function dataKeys(node) {
    const keys = Object.keys(node);
    if (keys.length > LIMITS.visitedNodes) invalid();
    return keys;
  }
  function selectChildren(node, state) {
    if (isArray(node)) {
      if (node.length > LIMITS.visitedNodes) invalid();
      const result = [];
      for (let i = 0; i < node.length; i++) pushDefined(result, ownValue(node, i));
      return result;
    }
    if (isXmlNode(node)) return xmlMembers(node, { kind: 6 /* Wildcard */ }, state).map((member) => member.value);
    if (node && typeof node === "object")
      return dataKeys(node).map((key) => ownValue(node, key)).filter((item) => item !== void 0);
    return [];
  }
  function selectRecursive(node, target, state, depth) {
    if (depth > LIMITS.recursiveDepth) invalid();
    const result = [...applyStep([node], target, state)];
    for (const child of selectChildren(node, state))
      result.push(...selectRecursive(child, target, state, depth + 1));
    return result;
  }
  function isXmlNode(value) {
    if (!value || typeof value !== "object" || !("nodeType" in value) || typeof Element === "undefined") return false;
    try {
      Element.prototype.hasAttribute.call(value, "id");
      return true;
    } catch {
      return false;
    }
  }
  function xmlField(node, key) {
    return Reflect.get(Node.prototype, key, node);
  }
  function xmlText(node, state, depth = 0) {
    if (depth > LIMITS.recursiveDepth) invalid();
    let text = "";
    xmlField(node, "childNodes").forEach((child) => {
      visit(state);
      const type = xmlField(child, "nodeType");
      if (type === 1) text += xmlText(child, state, depth + 1);
      if (type === 3 || type === 4) text += xmlField(child, "nodeValue");
    });
    return text;
  }
  function xmlMembers(node, step, state) {
    if (step?.kind === 4 /* Text */) return [{ name: void 0, value: xmlText(node, state) }];
    if (step?.kind === 3 /* Attribute */ || step?.kind === 2 /* Legacy */) {
      const { name } = step;
      const end = name.indexOf("}");
      const value = Element.prototype.getAttributeNS.call(node, end < 0 ? null : name.slice(1, end), name.slice(end + 1));
      return value === null ? [] : [{ name, value }];
    }
    const members = [];
    function add(value) {
      const local = Reflect.get(Element.prototype, "localName", value);
      const uri = Reflect.get(Element.prototype, "namespaceURI", value);
      const name = uri ? "{" + uri + "}" + local : local;
      if (step?.kind !== 1 /* Property */ || step.name === local || step.name === name) {
        if (members.length >= LIMITS.results) invalid();
        members.push({ name, value });
      }
    }
    if (!step) add(node);
    else xmlField(node, "childNodes").forEach((child) => {
      visit(state);
      if (xmlField(child, "nodeType") === 1) add(child);
    });
    return members;
  }
  function pushAll(target, values) {
    for (const value of values) pushDefined(target, value);
  }
  function pushDefined(target, value) {
    if (value !== void 0) target.push(value);
  }
  function visit(state) {
    if (++state.visited > LIMITS.visitedNodes) invalid();
  }
  function materialize(values, mode) {
    if (mode === "exists") return values.length > 0 ? "true" : "false";
    if (mode === "count") return String(values.length);
    if (mode === "all") return stableJson(values);
    const selected = mode === "first" ? values[0] : values.length === 1 ? values[0] : values;
    if (selected === void 0 || selected === null) return null;
    if (isArray(selected)) return selected.length ? stableJson(selected) : null;
    if (isXmlNode(selected)) return xmlText(selected, { visited: 0 });
    return typeof selected === "object" ? "[object Object]" : String(selected);
  }
  function toJsonValue(value, state, depth) {
    if (depth > LIMITS.recursiveDepth) invalid();
    visit(state);
    if (isXmlNode(value)) return xmlText(value, state);
    if (isArray(value)) {
      if (value.length > LIMITS.visitedNodes) invalid();
      return Array.from({ length: value.length }, (_, i) => toJsonValue(ownValue(value, i), state, depth + 1));
    }
    if (value && typeof value === "object") {
      const result = /* @__PURE__ */ Object.create(null);
      for (const key of dataKeys(value).sort()) result[key] = toJsonValue(ownValue(value, key), state, depth + 1);
      return result;
    }
    return value;
  }
  function stableJson(value) {
    return JSON.stringify(toJsonValue(value, { visited: 0 }, 0));
  }

  // src/ts/browser.ts
  var privateHeader = /^(?:authorization|proxy-authorization|cookie|set-cookie2?)$/iu;
  function notify(callback, message, severity = "error") {
    try {
      callback?.(message, severity);
    } catch {
    }
  }
  function readMetadata(response, sensitiveNames) {
    const headers = /* @__PURE__ */ Object.create(null);
    response.headers.forEach((value, name) => {
      const key = name.toLowerCase();
      if (!privateHeader.test(key) && !sensitiveNames.has(key)) headers[key] = value;
    });
    const metadata = { status: response.status, headers };
    if (typeof response.statusText === "string") metadata.statusText = response.statusText;
    if (typeof response.redirected === "boolean") metadata.redirected = response.redirected;
    if (response.url) {
      const url = new URL(response.url);
      if (url.protocol === "http:" || url.protocol === "https:") metadata.url = url.origin + url.pathname;
    }
    return metadata;
  }
  async function resolveParserExpression(source, options = {}, callback) {
    const expression = parseDslExpression(source);
    if (!expression) {
      notify(callback, "Invalid DSL expression");
      return null;
    }
    const select = compileSelector(expression.path, callback);
    if (!select) return null;
    const request = expression.request;
    const metadataOnly = request?.method === "HEAD";
    const controller = new AbortController();
    const abort = () => controller.abort();
    const started = Date.now();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      abort();
    }, options.timeoutMs ?? 3e4);
    const external = options.signal;
    if (external?.aborted) abort();
    else external?.addEventListener("abort", abort, { once: true });
    try {
      if (controller.signal.aborted) throw new Error("aborted");
      const url = new URL(expression.url);
      for (const [key, value] of Object.entries(request?.query ?? {}))
        url.searchParams.append(key, String(value));
      const headers = new Headers({ accept: "application/json" });
      const sensitiveNames = /* @__PURE__ */ new Set();
      for (const [key, value] of Object.entries(request?.headers ?? {})) {
        if (privateHeader.test(key) || typeof value !== "string") sensitiveNames.add(key.toLowerCase());
        const resolved = typeof value === "string" ? value : options.env?.[value.env];
        if (typeof resolved !== "string") {
          notify(callback, "Environment value unavailable");
          return null;
        }
        headers.set(key, resolved);
      }
      let body;
      if (request?.body) {
        const { encoding, value } = request.body;
        if (encoding === "json") {
          body = JSON.stringify(value);
          if (!headers.has("content-type")) headers.set("content-type", "application/json");
        } else if (encoding === "form") {
          if (!value || typeof value !== "object") return null;
          body = new URLSearchParams(Object.entries(value).map(([k, v]) => [k, String(v)])).toString();
          if (!headers.has("content-type")) headers.set("content-type", "application/x-www-form-urlencoded");
        } else body = String(value);
      }
      const privatePost = metadataOnly && (body !== void 0 || sensitiveNames.size > 0);
      const response = await (options.fetcher ?? fetch)(url, {
        method: privatePost ? "POST" : request?.method ?? "GET",
        signal: controller.signal,
        headers,
        ...body === void 0 ? {} : { body },
        redirect: privatePost || sensitiveNames.size ? "error" : "follow"
      });
      if (metadataOnly) {
        try {
          const metadata = readMetadata(response, sensitiveNames);
          if (!privatePost && (response.status === 405 || response.status === 501))
            notify(callback, "HEAD unsupported by endpoint", "warning");
          notify(callback, `Metadata received in ${Date.now() - started} ms`, "info");
          return select(metadata);
        } finally {
          if (response.body) {
            try {
              void response.body.cancel().catch(() => {
              });
            } catch {
            }
            notify(callback, "Response body cancellation requested", "info");
          } else notify(callback, "Response body absent", "info");
        }
      }
      if (!response.ok) {
        notify(callback, "Source request failed");
        return null;
      }
      return select(await response.json());
    } catch {
      let reason = "Source resolution failed";
      if (controller.signal.aborted) reason = timedOut ? "Source request timed out" : "Source request aborted";
      notify(callback, reason);
      return null;
    } finally {
      clearTimeout(timeout);
      external?.removeEventListener("abort", abort);
    }
  }

  // src/ts/dslens.entry.js
  if (typeof Window === "function" && globalThis instanceof Window) {
    if (!publishCore("0.0.1", browser_exports)) console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");
  }
})();
//# sourceMappingURL=dslens.browser.js.map
