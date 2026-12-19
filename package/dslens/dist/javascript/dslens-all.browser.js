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
  function warn() {
    try {
      console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");
    } catch {
    }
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
  function registerGlobal(version, create) {
    function start() {
      try {
        const core = own(globalThis, "DSLens");
        if (!compatible(core, version)) return false;
        if ("browserPlugin" in core) {
          const current = own(core, "browserPlugin");
          return !!current && typeof current === "object" && [
            "process",
            "scan",
            "observe",
            "disconnect",
            "dispose",
            "configure",
            "registerLoader",
            "getConfig",
            "getLoaders",
            "getState",
            "getFormulaKitProvenance"
          ].every((key) => typeof own(current, key) === "function");
        }
        const plugin = create(core.resolveParserExpression);
        Object.defineProperty(core, "browserPlugin", {
          value: plugin,
          enumerable: true,
          configurable: true
        });
        plugin.observe();
        return true;
      } catch {
        return false;
      }
    }
    if (start()) return true;
    warn();
    const script = document.currentScript;
    if (script) {
      const retry = () => {
        if (start()) script.removeEventListener("dslens:init", retry);
        else warn();
      };
      script.addEventListener("dslens:init", retry);
    }
    return false;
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
    const input2 = value;
    if (Object.keys(input2).some(
      (key) => !["method", "query", "headers", "body"].includes(key)
    ))
      invalid();
    const method = input2.method ?? "GET";
    if (method !== "GET" && method !== "POST" && method !== "HEAD")
      invalid();
    const query = validateScalarRecord(input2.query ?? {});
    const headers = validateHeaders(input2.headers ?? {});
    const body = input2.body;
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
    const result2 = /* @__PURE__ */ Object.create(null);
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number", "boolean"].includes(typeof item))
        invalid();
      result2[key] = item;
    }
    return result2;
  }
  function validateHeaders(value) {
    if (!value || typeof value !== "object" || isArray(value))
      invalid();
    const result2 = /* @__PURE__ */ Object.create(null);
    for (const [key, item] of Object.entries(value)) {
      if (BLOCKED_HEADERS.has(key.toLowerCase()))
        invalid();
      if (typeof item === "string") result2[key] = item;
      else if (item && typeof item === "object" && !isArray(item) && typeof item.env === "string" && Object.keys(item).length === 1)
        result2[key] = { env: item.env };
      else invalid();
    }
    return result2;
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
    let diagnostic2 = "";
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
        callback?.(diagnostic2 || "INVALID_PATH select " + cursor, "error");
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
      if (kind === 15 /* Regex */) diagnostic2 = "INVALID_PATH regex " + position;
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
        diagnostic2 = "";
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
          diagnostic2 = "REGEX_LIMIT regex " + position;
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
  function evaluateSelector(data, selector2) {
    const state = { visited: 0 };
    let current = [data];
    for (const step of selector2.steps) current = applyStep(current, step, state);
    if (selector2.steps.some((step) => step.kind === 9 /* Project */)) return current;
    return [...new Set(current)];
  }
  function applyStep(nodes, step, state) {
    const result2 = [];
    for (const node of nodes) {
      visit(state);
      if (step.kind === 5 /* Index */) pushDefined(result2, isArray(node) ? ownValue(node, step.index) : void 0);
      else if (step.kind === 7 /* Recursive */) pushAll(result2, selectRecursive(node, step.target, state, 0));
      else if (step.kind === 8 /* Filter */ || step.kind === 9 /* Project */) {
        for (const candidate of isArray(node) ? selectChildren(node, state) : [node]) {
          if (step.kind === 9 /* Project */) projectMembers(candidate, step.predicate, step.direction, state, result2);
          else if (matchesPredicate(candidate, step.predicate, state)) {
            result2.push(candidate);
            if (step.predicate.kind === 14 /* Compare */ && step.predicate.path[0]?.kind === 2 /* Legacy */ && isXmlNode(candidate)) return result2;
          }
        }
      } else if (step.kind === 6 /* Wildcard */) pushAll(result2, selectChildren(node, state));
      else if (isXmlNode(node)) {
        for (const member of xmlMembers(node, step, state)) result2.push(member.value);
      } else if (step.kind === 4 /* Text */) {
        if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") result2.push(String(node));
      } else if (step.kind !== 3 /* Attribute */ && node && typeof node === "object" && !isArray(node)) {
        pushDefined(result2, ownValue(node, step.name));
      }
      if (result2.length > LIMITS.results) invalid();
    }
    return result2;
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
  function projectMembers(node, predicate, direction, state, result2) {
    const testName = byName(predicate);
    for (const { name, value } of selectMembers(node, predicate.path, state)) {
      if (testName && !matchesMemberValue(name, predicate, state)) continue;
      const scalar = direction === 0 /* Value */ || !testName && predicate.kind !== 11 /* Exists */ ? memberValue(value, state) : value;
      if (!testName && !matchesMemberValue(scalar, predicate, state)) continue;
      if (result2.length >= LIMITS.results) invalid();
      result2.push(direction === 1 /* Name */ ? name : scalar);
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
      const result2 = [];
      for (let i = 0; i < node.length; i++) pushDefined(result2, ownValue(node, i));
      return result2;
    }
    if (isXmlNode(node)) return xmlMembers(node, { kind: 6 /* Wildcard */ }, state).map((member) => member.value);
    if (node && typeof node === "object")
      return dataKeys(node).map((key) => ownValue(node, key)).filter((item) => item !== void 0);
    return [];
  }
  function selectRecursive(node, target, state, depth) {
    if (depth > LIMITS.recursiveDepth) invalid();
    const result2 = [...applyStep([node], target, state)];
    for (const child of selectChildren(node, state))
      result2.push(...selectRecursive(child, target, state, depth + 1));
    return result2;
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
      const result2 = /* @__PURE__ */ Object.create(null);
      for (const key of dataKeys(value).sort()) result2[key] = toJsonValue(ownValue(value, key), state, depth + 1);
      return result2;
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

  // src/ts/plugin/pipeline.ts
  var forbidden = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
  var invalid2 = Symbol("invalid-pipeline");
  var Parser = class {
    constructor(source) {
      this.source = source;
      this.cursor = 0;
      this.calls = 0;
      this.values = 0;
    }
    parse() {
      const root = this.call(1);
      this.space();
      if (this.cursor !== this.source.length) throw invalid2;
      return root;
    }
    parseObject() {
      const value = this.literal(1);
      this.space();
      if (this.cursor !== this.source.length || !value || typeof value !== "object" || Array.isArray(value))
        throw invalid2;
      return value;
    }
    space() {
      while (/[ \t\r\n]/.test(this.source.charAt(this.cursor)))
        this.cursor++;
    }
    take(token) {
      this.space();
      if (!this.source.startsWith(token, this.cursor)) return false;
      this.cursor += token.length;
      return true;
    }
    expect(token) {
      if (!this.take(token)) throw invalid2;
    }
    match(pattern) {
      pattern.lastIndex = this.cursor;
      const token = pattern.exec(this.source);
      if (!token) throw invalid2;
      this.cursor = pattern.lastIndex;
      return token[0];
    }
    call(depth) {
      if (depth > 12 || ++this.calls > 32) throw invalid2;
      this.expect("$.");
      const name = this.match(/[\p{ID_Start}_][\p{ID_Continue}_]*/uy);
      if (name.length > 128 || forbidden.has(name)) throw invalid2;
      this.expect("(");
      const args = [];
      if (!this.take(")")) {
        do {
          if (args.length >= 16) throw invalid2;
          if (this.take("@")) {
            args.push(Object.freeze({ kind: "input" }));
          } else if (this.source.startsWith("$.", this.cursor)) {
            args.push(this.call(depth + 1));
          } else {
            const value = this.literal(1);
            args.push(Object.freeze({ kind: "literal", value }));
          }
        } while (this.take(","));
        this.expect(")");
      }
      return Object.freeze({
        kind: "call",
        name,
        args: Object.freeze(args)
      });
    }
    string() {
      const raw = this.match(
        /"(?:[^"\\\u0000-\u001f]|\\["\\/bfnrt]|\\u[\da-fA-F]{4})*"/y
      );
      return JSON.parse(raw);
    }
    // Os limites valem durante a leitura, inclusive dentro de objetos e listas.
    // Em JSON, "@" e "$." nunca introduzem avaliação.
    literal(depth) {
      if (depth > 12 || ++this.values > 256) throw invalid2;
      if (this.take("[")) {
        const items = [];
        if (!this.take("]")) {
          do {
            items.push(this.literal(depth + 1));
          } while (this.take(","));
          this.expect("]");
        }
        return Object.freeze(items);
      }
      if (this.take("{")) {
        const record = /* @__PURE__ */ Object.create(null);
        if (!this.take("}")) {
          do {
            this.space();
            const key = this.string();
            if (forbidden.has(key) || Object.prototype.hasOwnProperty.call(record, key))
              throw invalid2;
            this.expect(":");
            record[key] = this.literal(depth + 1);
          } while (this.take(","));
          this.expect("}");
        }
        return Object.freeze(record);
      }
      if (this.source[this.cursor] === '"') return this.string();
      if (this.take("null")) return null;
      if (this.take("true")) return true;
      if (this.take("false")) return false;
      const number = Number(
        this.match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y)
      );
      if (!Number.isFinite(number)) throw invalid2;
      return number;
    }
  };
  function parseOptionsObject(source) {
    if (!source.length || source.length > 16384) return null;
    try {
      return new Parser(source).parseObject();
    } catch (reason) {
      if (reason === invalid2) return null;
      throw reason;
    }
  }
  function parsePipeline(source) {
    if (typeof source !== "string" || !source.length || source.length > 4096)
      return null;
    try {
      return new Parser(source).parse();
    } catch (reason) {
      if (reason === invalid2) return null;
      throw reason;
    }
  }

  // src/ts/plugin/host.ts
  var defaults = Object.freeze({
    placeholder: true,
    loading: true,
    loadingPosition: "after",
    loader: "default",
    pipeline: null,
    timeoutMs: 3e4,
    errorMode: "preserve",
    observe: true,
    accessibility: false,
    formulaKitPolicy: "ignore",
    formulaKitFallback: "[error]"
  });
  function error(code) {
    return { ok: false, code };
  }
  function loaderName(value) {
    return typeof value === "string" && /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value) && value !== "constructor" && value !== "prototype";
  }
  function valid(key, value) {
    switch (key) {
      case "loading":
      case "placeholder":
      case "observe":
      case "accessibility":
        return typeof value === "boolean";
      case "loadingPosition":
        return value === "before" || value === "after";
      case "loader":
        return loaderName(value);
      case "timeoutMs":
        return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= 6e4;
      case "errorMode":
        return value === "preserve" || value === "empty" || value === "message";
      case "formulaKitPolicy":
        return value === "fail" || value === "ignore";
      case "formulaKitFallback":
        return typeof value === "string" && value.length <= 4096;
      default:
        return false;
    }
  }
  function resolveOptions(attribute, global = {}, manual = {}) {
    try {
      const host = attribute === null ? {} : parseOptionsObject(attribute);
      const result2 = { ...defaults };
      let pipeline = null;
      for (const layer of [global, host, manual]) {
        if (!layer || typeof layer !== "object" || Array.isArray(layer))
          return error("INVALID_OPTIONS");
        const proto = Object.getPrototypeOf(layer);
        if (proto !== null && Object.getPrototypeOf(proto) !== null)
          return error("INVALID_OPTIONS");
        for (const key of Reflect.ownKeys(layer)) {
          if (typeof key !== "string") return error("INVALID_OPTIONS");
          const entry = Object.getOwnPropertyDescriptor(layer, key);
          if (!entry?.enumerable || !Object.prototype.hasOwnProperty.call(entry, "value"))
            return error("INVALID_OPTIONS");
          const value = entry.value;
          if (key === "pipeline") {
            pipeline = value === null ? null : parsePipeline(value);
            if (value !== null && !pipeline)
              return error("INVALID_PIPELINE");
          } else if (!valid(key, value))
            return error("INVALID_OPTIONS");
          Object.defineProperty(result2, key, { value });
        }
      }
      return Object.freeze({
        ok: true,
        options: Object.freeze(result2),
        pipeline
      });
    } catch {
      return error("INVALID_OPTIONS");
    }
  }
  function span(element2) {
    return element2.localName === "span" && element2.namespaceURI === "http://www.w3.org/1999/xhtml";
  }
  function inspectHost(element2, global, manual, expression) {
    try {
      if (!span(element2) || !element2.hasAttribute("data-dslens-plugin") || element2.hasAttribute("data-dslens-result"))
        return error("INVALID_HOST");
      if (element2.parentElement?.closest("[data-dslens-result]"))
        return error("INVALID_HOST");
      const slots = element2.querySelectorAll(
        ":scope > [data-dslens-result]"
      );
      const slot2 = slots.item(0);
      if (slots.length !== 1 || !slot2 || !span(slot2) || slot2.hasAttribute("data-dslens-plugin") || slot2.querySelector("[data-dslens-plugin], [data-dslens-result]"))
        return error("INVALID_SLOT");
      const source = expression === void 0 ? element2.getAttribute("data-dslens-expression") : expression;
      if (typeof source !== "string" || !source.trim())
        return error("INVALID_EXPRESSION");
      const settings = resolveOptions(
        element2.getAttribute("data-dslens-options"),
        global,
        manual
      );
      if (!settings.ok) return settings;
      return Object.freeze({ ...settings, slot: slot2, expression: source });
    } catch {
      return error("INVALID_HOST");
    }
  }

  // src/ts/plugin/view.ts
  function passive(node, depth = 0) {
    if (depth > 16) return false;
    if (node.nodeType === 3) return true;
    if (node.nodeType === 1) {
      const el = node;
      if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !["span", "small", "strong", "em", "b", "i", "mark"].includes(
        el.localName
      ) || el.getAttributeNames().some(
        (name) => ![
          "class",
          "title",
          "dir",
          "lang",
          "role",
          "aria-hidden",
          "aria-label"
        ].includes(name)
      ))
        return false;
    } else if (node.nodeType !== 11 || "host" in node) return false;
    for (let i = 0; i < node.childNodes.length; i++) {
      if (!passive(node.childNodes.item(i), depth + 1)) return false;
    }
    return true;
  }
  function indicator(doc, factory) {
    const wrapper = doc.createElement("span");
    wrapper.setAttribute("aria-hidden", "true");
    if (factory) {
      try {
        const node = factory(doc);
        if (node.parentNode === null && !node.isConnected && passive(node)) {
          wrapper.appendChild(node);
          if (wrapper.hasChildNodes()) {
            wrapper.setAttribute("data-dslens-loader", "custom");
            return wrapper;
          }
        }
      } catch {
      }
    }
    wrapper.setAttribute("data-dslens-loader", "default");
    wrapper.textContent = "\u2026";
    return wrapper;
  }
  var SlotView = class {
    constructor(host, slot2) {
      this.host = host;
      this.slot = slot2;
      this.attributes = /* @__PURE__ */ new Map();
      this.loader = null;
      this.disposed = false;
      this.revision = 0;
      this.creatingLoader = false;
      this.fallback = Array.from(slot2.childNodes);
    }
    write(key, value) {
      const previous = this.attributes.get(key);
      const current = this.host.getAttribute(key);
      const original = previous && current === previous.written ? previous.original : current;
      this.attributes.set(key, { original, written: value });
      if (current !== value) this.host.setAttribute(key, value);
    }
    release(key) {
      const change = this.attributes.get(key);
      this.attributes.delete(key);
      if (!change || this.host.getAttribute(key) !== change.written)
        return;
      if (change.original === null) this.host.removeAttribute(key);
      else this.host.setAttribute(key, change.original);
    }
    restore() {
      if (this.slot.childNodes.length === this.fallback.length && this.fallback.every(
        (node, i) => this.slot.childNodes.item(i) === node
      ))
        return;
      const fragment = this.slot.ownerDocument.createDocumentFragment();
      for (const node of this.fallback) fragment.appendChild(node);
      this.slot.replaceChildren(fragment);
    }
    clear() {
      this.revision++;
      this.loader?.remove();
      this.loader = null;
      this.release("aria-busy");
    }
    begin(options, factory) {
      if (this.disposed) return;
      this.clear();
      const revision = this.revision;
      if (options.accessibility) this.write("aria-live", "polite");
      else this.release("aria-live");
      this.write("data-dslens-state", "loading");
      this.write("aria-busy", "true");
      if (options.placeholder) this.restore();
      else this.slot.replaceChildren();
      if (!options.loading || revision !== this.revision) return;
      const nested = this.creatingLoader;
      let loader;
      this.creatingLoader = true;
      try {
        loader = indicator(
          this.slot.ownerDocument,
          nested ? void 0 : factory
        );
      } finally {
        this.creatingLoader = nested;
      }
      if (revision !== this.revision || this.disposed || this.slot.parentElement !== this.host)
        return;
      this.loader = loader;
      if (options.loadingPosition === "before")
        this.slot.before(loader);
      else this.slot.after(loader);
    }
    success(value) {
      if (this.disposed) return;
      this.slot.replaceChildren(
        this.slot.ownerDocument.createTextNode(value)
      );
      this.write("data-dslens-state", "resolved");
      this.clear();
    }
    fail(mode = "preserve", message = "[error]") {
      if (this.disposed) return;
      if (mode === "empty") this.slot.replaceChildren();
      else if (mode === "message")
        this.slot.replaceChildren(
          this.slot.ownerDocument.createTextNode(message)
        );
      else this.restore();
      this.write("data-dslens-state", "error");
      this.clear();
    }
    /** Sem contratos semânticos validados, nem ignore permite inferir o resultado. */
    unavailable(message) {
      this.fail(this.fallback.length ? "preserve" : "message", message);
    }
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.clear();
      this.restore();
      for (const key of this.attributes.keys()) this.release(key);
    }
  };

  // src/ts/plugin/controller.ts
  function failure(code) {
    return Object.freeze({
      state: code === "DISPOSED" || code === "SUPERSEDED" || code === "DETACHED" ? "disposed" : "error",
      code
    });
  }
  function input(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new TypeError();
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && Object.getPrototypeOf(proto) !== null)
      throw new TypeError();
    const copy = /* @__PURE__ */ Object.create(null);
    for (const key of Reflect.ownKeys(value)) {
      const item = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== "string" || !item?.enumerable || !Object.prototype.hasOwnProperty.call(item, "value"))
        throw new TypeError();
      copy[key] = item.value;
    }
    return copy;
  }
  function trackRoot(element2) {
    const owner = element2.ownerDocument;
    let root = element2.getRootNode();
    return () => {
      if (element2.ownerDocument !== owner) return false;
      const current = element2.getRootNode();
      if (current === root) return true;
      if (root.nodeType !== 1 || current !== owner || !root.contains(element2))
        return false;
      root = current;
      return true;
    };
  }
  function createController(resolve) {
    const active = /* @__PURE__ */ new WeakMap();
    const disposed = /* @__PURE__ */ new WeakSet();
    const loaders = /* @__PURE__ */ new Map();
    let config = defaults;
    let revision = 0;
    let sequence = 0;
    function configure(options) {
      const parsed = resolveOptions(null, config, options);
      if (!parsed.ok) return false;
      config = parsed.options;
      return true;
    }
    function registerLoader(name, factory) {
      if (!loaderName(name) || name === "default" || typeof factory !== "function")
        return false;
      if (loaders.get(name) !== factory) {
        loaders.set(name, factory);
        revision++;
      }
      return true;
    }
    function dispose(target) {
      const element2 = "element" in target ? target.element : target;
      const current = active.get(element2);
      if (!current) return;
      active.delete(element2);
      disposed.add(element2);
      current.view.dispose();
      current.abort.abort();
    }
    async function execute(element2, current, host, attached, factory) {
      const { view, abort, token } = current;
      const { options, expression, slot: slot2 } = host;
      const owns = () => active.get(element2)?.token === token;
      const outdated = () => failure(active.has(element2) ? "SUPERSEDED" : "DISPOSED");
      const detached = () => !attached() || slot2.parentElement !== element2;
      if (!owns()) return outdated();
      if (detached()) {
        dispose(element2);
        return failure("DETACHED");
      }
      current.state = "loading";
      let timedOut = false;
      let interrupt;
      const stopped = new Promise((accept) => {
        interrupt = () => accept(null);
      });
      abort.signal.addEventListener("abort", interrupt, { once: true });
      const timer = setTimeout(() => {
        timedOut = true;
        abort.abort();
      }, options.timeoutMs);
      try {
        view.begin(options, factory);
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        const value = await Promise.race([
          stopped,
          resolve(expression, {
            signal: abort.signal,
            timeoutMs: options.timeoutMs
          })
        ]);
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        if (timedOut || typeof value !== "string") {
          current.state = "error";
          view.fail(options.errorMode);
          return failure(timedOut ? "TIMEOUT" : "RESOLUTION_FAILED");
        }
        if (host.pipeline) {
          current.state = "error";
          view.unavailable(options.formulaKitFallback);
          return failure("FORMULAKIT_UNAVAILABLE");
        }
        current.state = "resolved";
        view.success(value);
        return Object.freeze({ state: "resolved", value });
      } catch {
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        current.state = "error";
        view.fail(options.errorMode);
        return failure(timedOut ? "TIMEOUT" : "RESOLUTION_FAILED");
      } finally {
        clearTimeout(timer);
        abort.signal.removeEventListener("abort", interrupt);
      }
    }
    function process(target, options = {}) {
      let element2;
      try {
        if (!target || typeof target !== "object")
          return Promise.resolve(failure("INVALID_HOST"));
        const descriptor = "element" in target ? input(target) : null;
        element2 = descriptor ? descriptor.element : target;
        if (!element2 || typeof element2 !== "object")
          return Promise.resolve(failure("INVALID_HOST"));
        if (descriptor && Object.keys(descriptor).some(
          (key) => !["element", "expression", "options"].includes(key)
        ))
          throw new TypeError();
        const manual = input(options);
        const force = manual.force;
        if ("force" in manual && typeof force !== "boolean")
          throw new TypeError();
        delete manual.force;
        const local = descriptor && "options" in descriptor ? input(descriptor.options) : {};
        const checked = resolveOptions(null, local);
        if (!checked.ok) {
          dispose(element2);
          return Promise.resolve(failure(checked.code));
        }
        const host = inspectHost(
          element2,
          config,
          { ...local, ...manual },
          descriptor?.expression
        );
        if (!host.ok) {
          dispose(element2);
          return Promise.resolve(failure(host.code));
        }
        const old = active.get(element2);
        const identity = JSON.stringify([
          host.expression,
          host.options,
          "unavailable",
          revision
        ]);
        const same = old?.view.slot === host.slot;
        if (same && !force && old.identity === identity)
          return old.result;
        const view = same ? old.view : new SlotView(element2, host.slot);
        const attached = trackRoot(element2);
        const factory = loaders.get(host.options.loader);
        const owner = element2;
        const current = {
          view,
          identity,
          token: ++sequence,
          abort: new AbortController(),
          state: "queued",
          result: Promise.resolve().then(
            () => execute(owner, current, host, attached, factory)
          )
        };
        active.set(owner, current);
        disposed.delete(owner);
        if (!same) old?.view.dispose();
        old?.abort.abort();
        return current.result;
      } catch {
        if (element2 && active.has(element2)) dispose(element2);
        return Promise.resolve(failure("INVALID_OPTIONS"));
      }
    }
    return Object.freeze({
      configure,
      registerLoader,
      process,
      dispose,
      getConfig: () => config,
      getLoaders: () => Object.freeze(["default", ...loaders.keys()]),
      getState: (element2) => active.get(element2)?.state ?? (disposed.has(element2) ? "disposed" : "idle")
    });
  }

  // src/ts/plugin/lifecycle.ts
  var marker = "data-dslens-plugin";
  var result = "data-dslens-result";
  var selector = "[data-dslens-plugin]";
  var slot = "[data-dslens-result]";
  var attributes = [
    marker,
    result,
    "data-dslens-expression",
    "data-dslens-options"
  ];
  var limit = 128;
  function diagnostic(code) {
    const family = code === "INVALID_OPTIONS" ? "CONFIG" : code === "INVALID_PIPELINE" ? "PIPE" : code.startsWith("INVALID_") ? "MARKUP" : code === "FORMULAKIT_UNAVAILABLE" ? "DEPENDENCY" : code === "TIMEOUT" || code === "RESOLUTION_FAILED" ? "RESOLVE" : "LIFECYCLE";
    return "DSLENS_PLUGIN_" + family + "_" + code;
  }
  function currentDocument() {
    return typeof document === "undefined" ? void 0 : document;
  }
  function element(node) {
    return node.nodeType === 1;
  }
  function eachHost(root, visit2) {
    if (element(root) && root.hasAttribute(marker)) visit2(root);
    if (element(root) || root.nodeType === 9 || root.nodeType === 11)
      root.querySelectorAll(selector).forEach(visit2);
  }
  function watchBoundary(root, stop) {
    if (root.nodeType === 9 || root.nodeType === 11 && !("host" in root))
      return;
    let connected = root.isConnected;
    let chain = /* @__PURE__ */ new Set();
    const observer = new MutationObserver((records) => {
      if (!root.isConnected) {
        if (connected) stop();
        return;
      }
      if (!connected || records.some(
        (record) => Array.from(record.removedNodes).some(
          (child) => chain.has(child)
        )
      ))
        bind();
    });
    function bind() {
      observer.disconnect();
      chain = /* @__PURE__ */ new Set();
      connected = root.isConnected;
      if (!connected) {
        if (root.ownerDocument)
          observer.observe(root.ownerDocument, {
            childList: true,
            subtree: true
          });
        return;
      }
      let node = root;
      while (node && !chain.has(node)) {
        chain.add(node);
        if (node.parentNode) {
          node = node.parentNode;
          observer.observe(node, { childList: true });
        } else if (node.nodeType === 11 && "host" in node)
          node = node.host;
        else break;
      }
    }
    bind();
    return observer;
  }
  function createLifecycle(controller) {
    const watches = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    const roots = /* @__PURE__ */ new WeakMap();
    const manual = /* @__PURE__ */ new WeakMap();
    function snapshot(host) {
      return attributes.map((name) => host.getAttribute(name));
    }
    function dispose(target) {
      const host = "element" in target ? target.element : target;
      manual.delete(host);
      roots.delete(host);
      pending.delete(host);
      controller.dispose(host);
    }
    function process(target, options) {
      return start(target, options, false);
    }
    function start(target, options, automatic) {
      const task = controller.process(target, options);
      try {
        const host = "element" in target ? Object.getOwnPropertyDescriptor(target, "element")?.value : target;
        const state = controller.getState(host);
        if (!automatic && state !== "idle" && state !== "disposed") {
          const owner = host.querySelector(":scope > " + slot);
          if (owner)
            manual.set(host, { slot: owner, values: snapshot(host) });
        }
        if ((state === "queued" || state === "loading") && pending.get(host)?.task !== task) {
          const owners = new Set(
            Array.from(watches.keys()).filter(
              (key) => key.contains(host)
            )
          );
          pending.set(host, { task, owners });
          roots.set(host, trackRoot(host));
          const clear = () => {
            if (pending.get(host)?.task === task) pending.delete(host);
          };
          void task.then(clear, clear);
        }
      } catch {
      }
      return task;
    }
    function run(host) {
      if (roots.has(host) && roots.get(host)?.() === false)
        dispose(host);
      const ref = manual.get(host);
      if (ref) {
        const same = inspectHost(
          host,
          controller.getConfig(),
          {},
          "manual"
        );
        if (same.ok && same.slot === ref.slot && snapshot(host).every((value, i) => value === ref.values[i]))
          return;
        manual.delete(host);
      }
      const inspected = inspectHost(host, controller.getConfig());
      if (inspected.ok && !inspected.options.observe) {
        if (pending.has(host)) dispose(host);
        return;
      }
      return start(host, void 0, true);
    }
    async function scan(root = currentDocument()) {
      const tasks = [];
      if (root) eachHost(root, (host) => tasks.push(process(host)));
      const counts = { resolved: 0, error: 0, disposed: 0 };
      const diagnostics = [];
      (await Promise.all(tasks)).forEach((entry, index) => {
        counts[entry.state]++;
        if (entry.state !== "resolved")
          diagnostics.push(
            Object.freeze({ index, code: diagnostic(entry.code) })
          );
      });
      return Object.freeze({
        total: tasks.length,
        ...counts,
        diagnostics: Object.freeze(diagnostics)
      });
    }
    function covered(host) {
      for (const root of watches.keys())
        if (root.contains(host)) return true;
      return false;
    }
    function disconnect(root) {
      for (const [key, watch] of watches) {
        if (root && key !== root) continue;
        watches.delete(key);
        watch.observer.disconnect();
        watch.boundary?.disconnect();
        key.removeEventListener("DOMContentLoaded", watch.ready);
        watch.queue.clear();
      }
      for (const [host, { owners }] of pending)
        if ((!root || owners.delete(root) || root.contains(host)) && !covered(host) && ["queued", "loading"].includes(controller.getState(host)))
          dispose(host);
    }
    function observe(root = currentDocument()) {
      if (!root || ![1, 9, 11].includes(root.nodeType) || typeof MutationObserver === "undefined")
        return false;
      return attach(root);
    }
    function attach(root) {
      if (watches.has(root)) return true;
      const queue = /* @__PURE__ */ new Set();
      function flush() {
        if (watches.get(root) !== watch) return;
        for (const host of queue) {
          if (!root.contains(host)) {
            if (!covered(host) || roots.get(host)?.() === false)
              dispose(host);
          } else if (!host.hasAttribute(marker)) dispose(host);
          else run(host);
        }
        queue.clear();
      }
      function enqueue(host) {
        queue.add(host);
        if (queue.size >= limit) flush();
      }
      function ready() {
        eachHost(root, enqueue);
        flush();
      }
      function slotOwner(node) {
        const owner = node?.closest(slot)?.parentElement;
        if (owner?.hasAttribute(marker) && root.contains(owner))
          enqueue(owner);
      }
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          const node = record.target;
          if (record.type === "attributes" && element(node)) {
            if (node.hasAttribute(marker) || record.attributeName === marker)
              enqueue(node);
            if (record.attributeName === result && node.parentElement?.hasAttribute(marker) && root.contains(node.parentElement))
              enqueue(node.parentElement);
            slotOwner(node.parentElement);
            continue;
          }
          for (const list of [record.removedNodes, record.addedNodes])
            list.forEach((child) => {
              if (!element(child)) return;
              eachHost(child, enqueue);
              if (child.hasAttribute(result) && element(node) && node.hasAttribute(marker))
                enqueue(node);
              if (child.matches(selector + "," + slot) || child.querySelector(selector + "," + slot))
                slotOwner(element(node) ? node : null);
            });
        }
        flush();
      });
      const boundary = watchBoundary(root, () => disconnect(root));
      const watch = { observer, queue, ready, boundary };
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: attributes
      });
      watches.set(root, watch);
      if (root.nodeType === 9 && root.readyState === "loading")
        root.addEventListener("DOMContentLoaded", ready, {
          once: true
        });
      ready();
      return true;
    }
    return Object.freeze({
      ...controller,
      process,
      dispose,
      scan,
      observe,
      disconnect
    });
  }

  // src/ts/plugin/public.ts
  function createPlugin(resolveParserExpression2) {
    const runtime = createLifecycle(
      createController(resolveParserExpression2)
    );
    const {
      configure,
      scan,
      observe,
      disconnect,
      dispose,
      registerLoader,
      getConfig,
      getLoaders,
      getState
    } = runtime;
    const unavailable = Object.freeze({
      state: "unavailable",
      code: "DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED"
    });
    function getFormulaKitProvenance() {
      return unavailable;
    }
    const results = /* @__PURE__ */ new WeakMap();
    function process(target, options) {
      const task = runtime.process(target, options);
      const cached = results.get(task);
      if (cached) return cached;
      const published = task.then(
        (result2) => result2.state === "resolved" ? result2 : Object.freeze({
          state: result2.state,
          code: diagnostic(result2.code)
        })
      );
      results.set(task, published);
      return published;
    }
    return Object.freeze({
      configure,
      scan,
      observe,
      disconnect,
      dispose,
      registerLoader,
      getConfig,
      getLoaders,
      getState,
      process,
      getFormulaKitProvenance
    });
  }

  // src/ts/plugin/styles.ts
  function installStyles(doc, css, nonce) {
    try {
      const key = "data-dslens-plugin-style";
      for (const style2 of Array.from(
        doc.querySelectorAll("style[" + key + "]")
      )) {
        if (style2.sheet && style2.textContent === css) return true;
      }
      if (!doc.head) return false;
      const style = doc.createElement("style");
      style.setAttribute(key, "");
      if (nonce) style.nonce = nonce;
      style.textContent = css;
      doc.head.append(style);
      if (style.sheet) return true;
      style.remove();
    } catch {
    }
    return false;
  }

  // src/ts/plugin/dslens-plugin.css
  var dslens_plugin_default = '/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */\r\n\r\n:where(span[data-dslens-plugin], span[data-dslens-plugin] > span[data-dslens-result]) {\r\n  display: inline;\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"] {\r\n  --_dslens-gap: clamp(0em, var(--dslens-loader-gap, 0.07em), 0.4ch);\r\n  --_dslens-size: min(var(--dslens-loader-size, 0.58em), 1ch - var(--_dslens-gap), 0.7lh);\r\n  display: inline-block;\r\n  position: relative;\r\n  vertical-align: var(--dslens-loader-align, baseline);\r\n  inline-size: calc(var(--_dslens-size) + var(--_dslens-gap));\r\n  block-size: var(--_dslens-size);\r\n  overflow: hidden;\r\n  white-space: nowrap;\r\n  text-indent: 200%;\r\n  color: var(--dslens-loader-color, currentColor);\r\n  opacity: var(--dslens-loader-opacity, 0.75);\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]::before {\r\n  content: "";\r\n  position: absolute;\r\n  inset-block-start: 0;\r\n  inset-inline-end: 0;\r\n  box-sizing: border-box;\r\n  inline-size: var(--_dslens-size);\r\n  block-size: var(--_dslens-size);\r\n  border: var(--dslens-loader-thickness, 0.1em) solid currentColor;\r\n  border-inline-end-color: transparent;\r\n  border-radius: 50%;\r\n  animation: var(--dslens-loader-animation, dslens-plugin-turn)\r\n    var(--dslens-loader-speed, 0.85s) var(--dslens-loader-easing, linear) infinite;\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]:first-child::before {\r\n  inset-inline-start: 0;\r\n}\r\n\r\n@keyframes dslens-plugin-turn {\r\n  to { transform: rotate(1turn); }\r\n}\r\n\r\n@media (prefers-reduced-motion: reduce) {\r\n  :where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]::before {\r\n    animation: none;\r\n  }\r\n}\r\n';

  // src/ts/dslens-all.entry.js
  if (typeof Window === "function" && globalThis instanceof Window) {
    if (!publishCore("0.0.1", browser_exports)) console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");
    else if (registerGlobal("0.0.1", createPlugin)) installStyles(document, dslens_plugin_default, document.currentScript?.nonce);
  }
})();
//# sourceMappingURL=dslens-all.browser.js.map
