# Sub-RCF — Python

[Português (Brasil)](../../../rcf/python.md) · **English (US)** · [Español](../../es/rcf/python.md)

## 1. Scope and precedence

This file specializes `../../RCF.md` for `./src/py/dsl.py`. The global RCF prevails. Python MUST constitute an equivalent implementation and MUST be updated to full compliance, with the same precedence as other languages.

## 2. Runtime and public surface

Python 3.11 or higher MUST be certified. The canonical API includes `hasParserExpression(source: str)`, `resolveDslData(data: Any, path: str, callback: Callable | None)`, and `resolveParserExpression(source: str, options: Mapping | None, callback: Callable | None)`. `has_parser_expression`, `resolve_dsl_data`, and `resolve_parser_expression` MUST remain legacy aliases compatible with the canonical surface. `main` and direct execution MAY receive the first argument or `DSL_INPUT`, and importing the module MUST NOT trigger automatic execution.

The API MUST remain synchronous and fail-safe. The optional callback MUST receive `(message, type)`. Every function and method MUST have a concise docstring as per `../../RCF.md` §9.

The optional `env` provider MUST be a mapping injected into `resolve_parser_expression`. The implementation MUST NOT implicitly consult `os.environ` to resolve headers. Transport v2 MUST apply `query`, `GET`/`POST`, headers, and body via native `urllib` APIs.

Profile v3 MUST implement its own parser and AST for the selectors in the global RCF §5.1.1. Filter expressions MUST NOT use `eval`, `ast.literal_eval` over compound expressions, external XPath, or attribute access in Python. Selection in maps MUST use only own keys. Arbitrary Python objects must not expose methods, descriptors, or inherited attributes as data.

## 3. Mandatory convergence

The implementation maintains session cache and optional YAML dependency. Persistent cache and socket fallback have been removed from the core to eliminate divergent effects and responses. YAML unavailability MUST be detectable through diagnostics. Tokenization and normalization MUST remain covered by common vectors.

Shared defaults MUST correspond to the manifest and common vectors. Result, error, textual normalization, ordering, filters, indices, limits, and rejections MUST be equivalent to PowerShell, TypeScript, and JavaScript.

XML v3 MUST use `xml.etree.ElementTree` or a secure equivalent parser with prior rejection of `<!DOCTYPE`. Elements, attributes, text, and expanded names `{uri}local` MUST be preserved. Arbitrary XPath via `find`, `findall`, or user-provided predicate is prohibited. Only compiled steps from DSLens may select nodes.

## 4. Distribution

Python MUST be usable from source, Git, submodules, and future idiomatic packages. A runtime dependency MUST exist only when necessary. YAML MAY be an optional extra. Paths MUST resolve from `__file__` or explicit configuration, never from the current directory.

## 5. Validation

Validation MUST run on Python 3.11 or higher, use offline common vectors, and cover importation, CLI, `DSL_INPUT`, callback, cache, JSON/XML/YAML availability and unavailability, limits, isolated exceptions, and local HTTP server. Live API tests MUST remain opt-in.
