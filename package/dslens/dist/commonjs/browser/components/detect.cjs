/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/ts/browser/components/detect.ts
var detect_exports = {};
__export(detect_exports, {
  hasParserExpression: () => hasParserExpression,
  parseDslExpression: () => parseDslExpression
});
module.exports = __toCommonJS(detect_exports);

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
function isRecord(value) {
  return !!value && typeof value === "object" && !isArray(value);
}
function isScalar(value) {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}
function validateRequest(input) {
  if (!isRecord(input)) invalid();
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
    if (method === "GET" || !isRecord(body)) invalid();
    if (!["json", "form", "text"].includes(String(body.encoding)))
      invalid();
    if (!Object.prototype.hasOwnProperty.call(body, "value"))
      invalid();
    return {
      method,
      query,
      headers,
      body: {
        encoding: body.encoding,
        value: body.value
      }
    };
  }
  return { method, query, headers };
}
function readRecord(value, parse) {
  if (!isRecord(value)) invalid();
  const result = /* @__PURE__ */ Object.create(null);
  for (const [key, item] of Object.entries(value)) result[key] = parse(item, key);
  return result;
}
function validateScalarRecord(value) {
  return readRecord(value, (item) => {
    if (!isScalar(item)) invalid();
    return item;
  });
}
function validateHeaders(value) {
  return readRecord(value, (item, key) => {
    if (BLOCKED_HEADERS.has(key.toLowerCase())) invalid();
    if (typeof item === "string") return item;
    if (isRecord(item) && typeof item.env === "string" && Object.keys(item).length === 1)
      return { env: item.env };
    invalid();
  });
}
function hasParserExpression(source) {
  return DSL_EXPRESSION.test(source) || parseDslExpression(source) !== null;
}
function isSelectorStart(path) {
  return /^(?:[.[]|(?:first|all|count|exists)\()/u.test(path);
}
//# sourceMappingURL=detect.cjs.map
