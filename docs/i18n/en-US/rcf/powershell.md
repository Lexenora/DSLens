# Sub-RCF — PowerShell

[Português (Brasil)](../../../rcf/powershell.md) · **English (US)** · [Español](../../es/rcf/powershell.md)

## 1. Scope and precedence

This file specializes `../../RCF.md` for `./src/ps/dsl.ps1`. The global RCF prevails. The existing implementation MUST be updated to full compliance, preserving valid public compatibility and defensive corrections.

## 2. Runtime and public surface

The PowerShell binding MUST support Windows PowerShell 5.1 and PowerShell 7.4 or later while those runtimes remain declared. The canonical API includes `hasParserExpression([string] source)`, `resolveDslData([object] data, [string] path, [ScriptBlock] callback)`, and `resolveParserExpression([string] source, [hashtable] options, [ScriptBlock] callback)`. `has_parser_expression`, `resolve_dsl_data`, and `resolve_parser_expression` MUST remain compatible legacy aliases. `main` and direct execution MAY accept the first argument or `DSL_INPUT`. Dot-sourcing MUST NOT auto-execute.

`resolve_parser_expression` MUST remain synchronous and fail-safe. Callback, if provided, MUST receive `($msg, $type)`. `main` MUST serialize execution via mutex, reset the global demand clock, and release the resource even on failure.

The optional `envValues` provider MUST be an injected `hashtable`. The implementation MUST NOT implicitly query `$env:` to resolve headers. Transport v2 MUST apply `query`, `GET`/`POST`, headers, and body via native HTTP APIs.

Profile v3 MUST implement the selector parser from RCF global §5.1.1 without `Invoke-Expression` or arbitrary XPath. Tokenization via `-split '\.'` is insufficient for delimited names, wildcards, recursion, `?()` filters, or result functions. The binding MUST compile the query into explicit steps before navigating. PowerShell 5.1 and 7.4+ MUST produce the same textual cardinality for `first`, `all`, `count`, and `exists`.

## 3. Behavior preserved

The current profile MUST preserve single or double quotes, HTTP(S) URLs, GET by default, GET attempts via `Invoke-RestMethod`, `Invoke-WebRequest` and `WebClient`, v2 requests via `Invoke-RestMethod`, JSON, XML and YAML conditional on `ConvertFrom-Yaml`, field access, zero-based indexing, exact text filters, final conversion to `[string]`, `$null` on failure, in-memory caching by full identity with a 60 s TTL and rejection of multiple expressions and nested results.

Verified legacy defaults include depth 5, chaining 3, execution 90 s, network 30 s, DSL demand 45 s, global 300 s, declared cache maximum 512, three attempts, declared backoff 200–2000 ms, and mutex wait 5 s. A declared but not fully applied constant MUST be treated as a divergence, not as a guaranteed behavior.

## 4. Specifics and divergences

TLS, `ExecutionPolicy`, Windows global mutex, .NET XML types, and fetch strategies are binding details and MUST NOT contaminate the common contract.

The code declares backticks, inline/file source, options, `.find`, wildcards, preservation of external text, effective depth/chain, and cache maximum, but does not implement them fully. Fetch timeout uses 15 s per attempt. `MAX_NETWORK_TIMEOUT`, `MAX_EXECUTION_TIMEOUT`, error codes, backoff limits, and `CACHE_MAX_ENTRIES` do not govern all paths. Current tests depend on network and validate primarily the resulting URL. These divergences MUST be corrected or removed from the declared surface per the canonical profile and MUST be covered by common offline tests.

XML MUST use .NET APIs with external entity disabled when parsing textual content. Input with `<!DOCTYPE` MUST be rejected before `[xml]` if no equivalent safe control exists. XML selection v3 uses `.elemento`, `.@atributo`, `.text()`, and expanded names `{uri}local`. `SelectNodes` with a user-provided string MUST NOT be used to execute arbitrary XPath.

## 5. Packaging and documentation

PowerShell distribution MAY offer a self-contained script and module, provided both preserve the same API. Public and internal functions MUST receive concise comment-based help when implementation is authorized. The artifact MUST preserve the MPL-2.0 banner and proven origin.

## 6. Future validation

Validation MUST run on PowerShell 5.1 and 7.4+, without network for canonical vectors, and with a local controlled server for fetch. It MUST cover importation, direct execution, `DSL_INPUT`, callback, positive/negative cache, TTL, mutex, limits, JSON/XML/YAML available and unavailable, normalized errors, and absence of exception.
