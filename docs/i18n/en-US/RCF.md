# Global RCF — DSLens

[Português (Brasil)](../../../RCF.md) · **English (US)** · [Español](../es/RCF.md)

## 1. Authority, scope and compliance

This RCF defines the functional, architectural and public contract of DSLens. It MUST complement `./AGENTS.md`. AI processing, FTs, Git and repository operations remain subject to the higher standard. Sub-RCFs MUST specialize only their own scope and MUST NOT weaken this file.

Product precedence follows `./RCF.md` → applicable sub-RCF → published canonical manifest → `./README.md`. Discrepancies among implementations, builds, packages, manifests and documentation MUST be treated as noncompliance. The RCF MUST NOT be inferred from a divergent implementation.

`./AGENTS.md` §§0.13, 10–14 and `./.ia.rules/core/contracts.md` CT-1–CT-4 apply. Normative language follows `./.ia.rules/core/concepts/microconceitos.md` MN-2119, MN-DENS, MN-PRES, MN-REF and MN-VAL.

### 1.1 Documentation languages

Only the README and the complete RCF (index and modules) MUST be available in Brazilian Portuguese (PT-BR), US English (EN-US) and Spanish (ES). PT-BR remains the project's primary language and the authoritative source at the original paths. Governance is outside this scope.

Each document MUST link directly to the same document in all three languages at the same revision. On GitHub Pages, entry to these documents MUST default to EN-US and respect the reader's explicit choice. Revisions predating internationalization retain their original languages.

Every addition, change or removal MUST update all three editions together. Review MUST confirm equivalent meaning, normative force, exceptions, examples and references. Automated validation MUST reject missing, orphaned or stale editions and incompatible structures, link targets or examples before publication.

## 2. Purpose and boundaries

DSLens is an implementable specification and a family of libraries for deterministic, declarative resolution of values in structured data. The core MUST turn a DSL expression and an authorized source into text or a normalized failure without evaluating code, scraping or using heuristics.

The project MUST NOT be a generic parser, HTML selector, imperative automation engine or arbitrary execution language. Core network operations MUST be read-only over HTTP `GET`. Mutations, implicit authentication and undeclared external effects are prohibited.

The GET restriction above applies to the base v1 profile. Profile v2 specifies explicit POST transport in §5.1. The metadata extension in §15 specializes only HEAD requests under the same source authorization and side-effect restrictions.

## 3. Taxonomy and roots

- **Canonical contract** defines language-independent semantics in this RCF and the schemas.
- **Implementation** realizes the contract in one language.
- **Binding** maps the canonical API to language idioms.
- **Adapter** isolates integration with an environment or resource outside the core.
- **Wrapper** preserves the contract and changes only how clients consume it.
- **Hook** is a typed extension triggered at a declared lifecycle point.
- **Build** is an artifact derived for a specific consumer and runtime.
- **Generated code** is a reproducible file with a declared source and generator.
- **Package** is a unit distributable through a specific channel.
- **Interoperability protocol** is the shared representation of input, result, failure and metadata.

The repository root MUST contain governance, documentation, manifests and shared automation. Implementations MUST reside in `./src/<família>/`. Published artifacts MUST reside in a declared distribution root and MUST NOT expose `./src`, tests, caches or development settings.

## 4. Families and status

Syntax and semantics form the canonical contract. Languages, runtimes and distribution formats are equivalent implementations. They MUST NOT take functional precedence over one another. The initial families are PowerShell, Python, TypeScript and JavaScript. New languages MUST be added whenever a sustainable implementation, conformance tests and an applicable distribution channel exist.

Documented status on 2026-07-16

| Family | Status | Evidence | Authority |
|---|---|---|---|
| PowerShell | existing, convergence required | `./src/ps/dsl.ps1` | equivalent implementation |
| Python | existing, convergence required | `./src/py/dsl.py` | equivalent implementation |
| TypeScript | implemented and tested | `./src/ts/` | optionally importable source |
| JavaScript | implemented and tested | `./package/dslens/dist/javascript/` | transpiled for clients and servers |
| others | future | none | future sub-RCF required |

Future features MUST NOT be advertised as implemented. PowerShell and Python MUST be updated until they comply with the canonical contract and shared vectors. Valid public compatibility MUST be preserved during convergence. Implementations MUST NOT be promoted to sole semantic authority.

## 5. Canonical grammar and semantics

### 5.1 Minimal form

```ebnf
expression = "${", quote, source, quote, "}", path ;
quote      = "\"" | "'" ;
path       = { member | index | filter } ;
member     = ".", identifier ;
index      = "[", non-negative-integer, "]" ;
filter     = "[@", identifier, "=", quote, literal, quote, "]" ;
request-expression = "${", quote, source, quote, ";", [ "request", "=" ], request-object, "}", path ;
request-object = JSON-object ;
```

Canonical profile v1 MUST accept exactly one expression per input. `source` MUST be an absolute HTTP(S) URL. `member` MUST select a member by literal name. `index` MUST be zero-based. `filter` MUST select the first occurrence whose attribute or member matches the text exactly. Absence, incompatible types, out-of-bounds indices, malformed expressions and invalid sources MUST fail without heuristic fallback.

Text without an expression MUST be returned unchanged. Text with a malformed `${` opening MUST fail. External content combined with an expression, multiple expressions, results containing a new expression and recursive chaining MUST NOT be part of canonical v1.

Backticks, inline sources, local/remote files, `.find()`, partial interpolation and HTTP methods other than GET/POST remain outside the stable contract. Wildcards are stable only in v3 as a delimited `[*]` step. Other matching patterns, globs or `.find()` MUST NOT be accepted as equivalent.

Profile v2 adds exactly one optional second parameter `request` in equivalent forms `; request={...}` and `; {...}`. A positional second parameter MUST mean `request`. Any other future parameter MUST be named. Mixing positional and named forms, unknown names, non-JSON objects and extra parameters MUST fail. Omitting `request` preserves the full v1 profile with `GET`, no body and no custom headers.

`request` MAY contain `method`, `query`, `headers` and `body`. `method` accepts only `GET` or `POST` and defaults to `GET`. `query` MUST be an object of deterministically serialized scalars. `headers` MUST be an object of strings or `{ "env": "NOME" }` references. `Host`, `Content-Length`, `Connection` and runtime-controlled equivalents MUST be rejected. `body` MAY exist only in `POST` and declares `encoding` (`json`, `form` or `text`) and `value`. Environment references MUST resolve through an injected provider. Browsers and workers MUST NOT implicitly read the global environment. Missing values fail without exposing sensitive names or contents. Sensitive headers MUST NOT cross origins on redirect.

### 5.1.1 Compatible structural selectors

Profile v3 adds structural queries over loaded data and v1/v2 sources without changing earlier valid paths. Its syntax reuses JSONPath, XPath and YAMLPath concepts with an implicit DSLens root without copying those languages. The stable form follows.

```ebnf
selector-expression = result-function, "(", selector-path, ")" | selector-path ;
result-function     = "first" | "all" | "count" | "exists" ;
selector-path       = { step } ;
step                = member | quoted-member | xml-attribute | xml-text | index | wildcard | recursive | filter ;
quoted-member       = ".", "[", quote, literal, quote, "]" ;
xml-attribute       = ".", "@", name-or-expanded-name ;
xml-text            = ".", "text", "(", ")" ;
wildcard            = "[*]" ;
recursive           = "..", ( identifier | "[", quote, literal, quote, "]" | "@", name-or-expanded-name ) ;
filter              = "[?", "(", predicate, ")", "]" | legacy-filter ;
legacy-filter       = "[@", identifier, "=", quote, literal, quote, "]" ;
predicate           = existence | comparison ;
existence           = "@", selector-path ;
comparison          = "@", selector-path, comparator, scalar ;
comparator          = "=" | "!=" | ">" | ">=" | "<" | "<=" ;
scalar              = quoted-string | number | "true" | "false" | "null" ;
```

`member`, `index` and `legacy-filter` fully preserve v1 semantics. `quoted-member` selects a property or element name containing a special character. Single or double quotes delimit names. Only escapes for the delimiter itself and the backslash are recognized. Negative indices, slices, field unions, sorting and transformational projections remain outside v3 due to semantic cost and conflicts with the current text return type.

`wildcard` expands all direct children of a map, object, sequence or XML element in the format's deterministic native order. `recursive` searches depth-first in preorder from the current node within safety limits. The new `?()` filter operates item by item on sequences or node sets and accepts only existence and scalar comparisons. Logical operators, function calls and arithmetic expressions are prohibited.

Result functions are explicit and may wrap only the entire query. After `${...}`, selection MAY start with `.`, `[`, `first(`, `all(`, `count(` or `exists(`. Without a function, v1 compatibility prevails. A single result returns text, multiple results with new syntax return deterministic compact JSON and an empty set returns absence. `first(path)` returns the first item in selection order or absence. `all(path)` always produces a compact JSON list. `count(path)` returns a decimal count. `exists(path)` returns `true` or `false`.

### 5.1.2 Selector data model

Evaluation uses an ordered set of zero or more nodes. Each step takes and returns a set. Duplicate node identities MUST be removed, keeping the first occurrence. Absence is an empty set. `null` is an existing value that can materialize as `null` in `all` but returns absence in legacy mode without a function to preserve v1. A type mismatch in a structural step returns an empty set unless the query is malformed, which fails as `INVALID_EXPRESSION` or `INVALID_PATH`.

JSON and YAML share semantics for equivalent maps, sequences and scalars. Properties access only own members. Prototype chains, class attributes, methods, getters and code execution are prohibited. XML preserves elements, attributes, text, namespaces and document order when exposed by the runtime. Select elements by local name or expanded name `{uri}local` in `quoted-member`, attributes with `.@nome` or `.@{uri}nome` and text with `.text()`. Arbitrary XPath, external entities, external DTDs, HTML and XML-to-JSON conversion are prohibited.

### 5.1.3 Query limits and safety

The shared v3 baseline allows up to 2,048 query characters, 64 syntax steps, 32 recursion levels, 10,000 visited nodes, 1,024 materialized results, 32 filters per query and 512 characters per literal. An implementation MAY impose lower runtime-specific limits only when documented and tested. Exceeding a limit yields a safe failure and telemetry free of sensitive data.

Queries, filters and external data are untrusted inputs. During selection implementations MUST NOT use `eval`, `Invoke-Expression`, dynamic compilation, arbitrary XPath, unsafe deserialization, YAML with executable tags or access to the environment, prototypes, methods or inherited properties. XML MUST disable external entities and DTDs when configurable. When native parsers lack sufficient controls, input containing `<!DOCTYPE` MUST be rejected before parsing.

### 5.2 Pipeline

The pipeline MUST follow detection → expression and source validation → authorized retrieval → structural interpretation → deterministic navigation → text normalization → result. Implementations MUST preserve semantic order even when optimizing internal stages.

The certified base profile MUST support JSON and XML. An additional profile MAY include YAML when a safe compatible parser is available. Parser absence MUST be distinguishable in the capability profile and MUST NOT silently switch interpretation to another format. HTML MUST NOT be interpreted.

## 6. Inputs, outputs, failures and telemetry

Canonical public input is text. Success MUST return a deterministic text representation of the terminal value. Expected failure MUST return absence (`null`, `None` or an idiomatic equivalent mapped to `null` in the protocol) and MUST NOT propagate an exception to the fail-safe facade consumer.

Each implementation MUST expose expression detection, synchronous resolution over loaded structured data and a source resolution facade according to environmental capabilities. The canonical cross-language surface MUST use `hasParserExpression(source)`, `resolveDslData(data, path, callback?)` and `resolveParserExpression(source, options?, callback?)` in that order. `source` and `path` MUST be text. `data` accepts a native structured value. `options` MUST be an object, mapping or equivalent hash table. `callback` MUST be an optional callable or equivalent ScriptBlock. A binding MAY preserve a legacy idiomatic alias, which MUST NOT replace or diverge from the canonical surface. Environmental asynchrony MAY change only the return wrapper to `Promise` or a declared equivalent.

The structured result protocol for adapters, async operations and interoperability MUST contain `ok`, `value`, `error` and `metadata`. `value` MUST be text or `null`. `error` MUST contain a stable code, stage and safe message. `metadata` MAY include implementation, version, cache and duration. Messages MUST NOT expose secrets, credentials, sensitive content or local paths.

Minimum codes include `INVALID_EXPRESSION`, `INVALID_SOURCE`, `FETCH_FAILED`, `TIMEOUT`, `PARSE_FAILED`, `INVALID_PATH`, `CHAIN_FORBIDDEN`, `BUSY`, `UNSUPPORTED_CAPABILITY` and `INTERNAL_FAILURE`.

Optional telemetry MUST receive a message and stable severity. Bindings MAY retain legacy severities `t`, `l`, `i`, `w`, `e`. The shared protocol MUST map them to `step`, `log`, `info`, `warning`, `error`. Callback failures MUST NOT affect resolution results.

## 7. Synchrony, state, caching and limits

The synchronous API MUST remain canonical where synchronous retrieval is supported. Environments that prohibit synchronous networking, including the browser main thread, MUST separate asynchronous retrieval from synchronous resolution. The synchronous core MUST accept previously obtained data. The async facade MAY fetch and then invoke the same core. Synchronous consumers MUST NOT be forced to use `Promise`, callbacks or workers.

An async facade MUST preserve value, error, metadata and ordering. It MUST declare timeout, cancellation, concurrency, reentrancy and effects. It MUST NOT replace or change the synchronous API. A worker MAY encapsulate an operation without changing semantics.

Caching MUST be optional, bounded, invalidatable and semantically transparent. Keys MUST cover the normalized source, path and all options affecting results. Negative caching MAY exist with a declared TTL. Persistent caching MUST NOT be a core requirement and MUST stay in an adapter with privacy, isolation and an expiration policy. Published limits and defaults MUST appear in the manifest. Limits MUST NOT be silently relaxed.

## 8. Extensibility and environments

The core MUST remain independent of the DOM, Node.js, frameworks, workers, file systems, processes, binaries, external services and heuristic environment detection. Environment dependencies MUST enter through a binding, adapter, hook, subpath or export condition.

Hooks MUST declare name, version, cycle, order, frozen input, structured return, synchrony, reentrancy, cancellation, isolation, errors and stability. Missing optional hooks MUST NOT block the core. Hooks MUST NOT mutate managed state outside authorized actions or absorb contracted failures. `./.ia.rules/core/contracts.md` CT-2 and CT-3 apply.

Planned profiles include `core`, `browser`, `worker`, `node`, `server`, `ssr`, `build` and `test`. Each build MUST declare the exact profiles included. Importing `browser` MUST NOT load Node.js or server code.

Classes SHOULD represent state, lifecycle or replaceable strategies. Composition and injection SHOULD take priority over rigid inheritance. Pure functions MUST remain permitted when they reduce state and bundle size. Object orientation MUST NOT introduce purposeless abstractions, global state, deep inheritance or disproportionate loss of tree shaking.

DSLens integration with HTML/Markdown MUST remain in an optional, decoupled browser plugin that depends on the library's public API and is governed by `./docs/rcf/browser-plugin.md`. The core MUST NOT discover the DOM, interpret document text, render markup, load CSS, observe page lifecycles or include any `$` utility function. FormulaKit alone implements and defines every `$.<nome>()` function, with exact public names, optional integration, absence policy `ignore|fail` (default `ignore`) and provenance verified before execution. DSLens MUST NOT maintain a local catalog, alias, copy, fork or substitute. [PENDENTE-CODIGO]

## 9. Public surface and code documentation

Every public entity MUST appear in the canonical manifest with its applicable name, category, language, runtime, signature, parameters, return, effects, errors, synchrony, stability, import, compatibility, extension and normative reference. Accidental exports MUST NOT become stable.

Public and internal methods and functions MUST have concise idiomatic documentation covering purpose and, where applicable, parameters, return, effects, errors, preconditions, postconditions, synchrony, mutability, stability and hooks. Comments SHOULD NOT merely repeat the code. Generated documentation SHOULD derive from source or be checked against it.

## 10. Distribution, paths and versioning

Each family MUST support Git and approved idiomatic channels. TypeScript/JavaScript MUST support npm under the lowercase name `@jeancarloem/dslens`, explicit TypeScript source, executable ESM and CommonJS JavaScript, types, client-side builds, CDNs and direct imports. Consumers MUST NOT require development tools, unrelated runtimes, unused modules or internal paths.

Git submodule use MUST allow configurable directories, monorepos, workspaces and symbolic links. Resolution MUST start from the module location or explicit configuration, never a fixed name, depth or current directory. Structural failures MUST produce actionable diagnostics and MUST NOT be hidden by a fallback.

The project MUST use semantic versioning. Incompatible changes to grammar, results, errors, ordering, defaults, public exports or types MUST be major. Compatible additions MUST be minor. Contract-preserving fixes MUST be patches. Published families MUST use a coordinated contract version and declare their own artifact version when different.

The browser documentation plugin MUST ship as TypeScript, JavaScript and separate CSS without becoming a mandatory dependency of the main library. Releases MUST offer independent JavaScript builds for the library and plugin, separate CSS and an optional all-in-one version with both and embedded CSS under `./docs/rcf/browser-plugin.md` and `./docs/rcf/distribution.md`. [PENDENTE-CODIGO]

## 11. Builds, dependencies and supply chain

Builds MUST declare consumer, runtime, format, entry point, types, external dependencies, loading, compatibility, minification, source map and stability. Distinct builds MUST NOT diverge semantically. Formats MUST NOT exist solely by tradition.

TypeScript/JavaScript builds MUST determine ECMAScript compatibility annually from the UTC calendar year of execution minus five, with ES2020 as the floor. The compiler target, ECMAScript type library and transpiler target MUST use the same resolved value. The module format MUST remain ES2020 while published as such. Versioned base settings MUST retain ES2020. Each build MUST generate derived settings and deterministic metadata with year, formula and effective value. Unsupported targets MUST fail explicitly without silent downgrades.

Optimization MUST preserve behavior, necessary effects, public names, types, maps and license. It MUST favor determinism, tree shaking, dead code elimination, deduplication and avoidance of accidental dependencies. `sideEffects` MUST reflect pure modules, hook registration, initialization, styles and actual order.

Dependencies MUST be classified by use. Lockfiles, licenses, vulnerabilities, installation scripts, provenance and origin MUST be auditable. Builds MUST NOT depend on unpinned remote resources. Secrets MUST NOT appear in sources, builds, maps, manifests, packages, logs or published fixtures.

Optional FormulaKit use MUST separate discovery, history authenticity, trust continuity, release authenticity and artifact integrity, use a public trust anchor obtained independently, validate `FormulaKitKeyHistory/v1`, append-only continuity, rotation/co-signing, revocation, validity, signature and hash before execution or accepting exports, maintain a verified cache and downgrade protection floors, compare alternative sources and prohibit all private material. A URL, HTTPS, GitHub, npm, a manifest or a global object alone cannot establish trust. [PENDENTE-CODIGO]

Relevant artifacts MUST have reproducible raw, minified, gzip and Brotli size measurements and a baseline. The optimized client-side build budget MUST be set after approval of the first real baseline. Changing the limit requires a cause, quantification, alternatives and an explicit decision.

## 12. Manifests and schemas

The canonical manifest MUST be UTF-8 JSON in canonical order without examples, validated by `./schemas/dslens-manifest.schema.json`. JSON provides native browser and Node.js support, an established schema and no extra parser. Tokenization comparison with YAML/TOML remains pending before first publication.

A hybrid Markdown manifest MUST derive from or be validated against JSON and prioritize contracts, imports, compatibility, customization and minimal examples. Normative information MUST NOT be maintained manually in two independent sources.

The future pipeline MUST detect exports without contracts, contracts without exports, missing signatures, paths, types or builds, cross-language discrepancies and broken references. Publishing inconsistent content is prohibited.

## 13. Headers and license

Sources and text artifacts supporting comments MUST carry only the authorship/license header under `./AGENTS.md` §12 using verified repository data. Minified builds MUST retain a very short banner. Formats without comments MUST use their own metadata or a sidecar. Generated files MUST identify source, generator and prohibition of manual edits.

The project uses Mozilla Public License 2.0 under `./LICENSE`. Verified details include primary author JeanCarloEM, origin `https://github.com/jcempro/DSLens` and website `https://jeancarloem.com`. No email or secondary author was found. These details MUST NOT be inferred.

## 14. Parity and validation

The capability matrix MUST classify each item as `required`, `supported`, `optional`, `experimental`, `unavailable` or `environment-incompatible`. Shared contracts MUST have common offline vectors with deterministic inputs, data, results, errors and ordering.

Validation MUST compare results, failures, normalization, ordering, defaults, synchrony and effects. It MUST also cover schemas, exports, declarations, real browsers, workers, Node.js, tree shaking, headers, size, reproducible builds, tarballs, CDN, renamed submodules, monorepos, symbolic links, execution outside the root, licenses and secrets where applicable. Unexecuted tests MUST NOT be reported as run.

PowerShell, Python, TypeScript and JavaScript MUST demonstrate identical semantics using the shared vectors. Existing discrepancies MUST be fixed in the divergent implementation. A single language MUST NOT serve as sole evidence of the contract.

Capabilities exclusive to the documentation plugin are outside core PowerShell/Python parity. Compliance MUST be demonstrated in the browser through the functional contract, dynamic DOM, fallback without JavaScript, text safety, `$` composition delegated to FormulaKit, absence policies, cryptographic provenance, API integration and inline visual preservation. [PENDENTE-CODIGO]

### 14.1 Automated tests and CI

`npm test` MUST orchestrate unit, integration, cross-language conformance and end-to-end tests. The required deterministic suite MUST use mocks and generated local fixtures. Tests against live APIs MUST use a separate opt-in profile. External failures MUST NOT invalidate the deterministic suite without a diagnosed local cause.

The runner MUST detect CI through an explicit environment signal. Local runs MUST offer compact, readable, colored output when the terminal supports ANSI. CI runs MUST disable color and animation. Both MUST preserve stable structure, severity, case, language, duration and error without excessive logs, allowing human reading and AI parsing.

The test workflow MUST run on `push` for changes to runtimes, tests, fixtures, manifests, dependencies, logical configuration or the workflow itself. Documentation-only changes MUST NOT trigger it. `workflow_dispatch` MUST allow manual execution. The matrix MUST validate approved runtimes and publish status based only on actual execution.

## 15. Specializations

Modules remain in `docs/rcf/` to preserve public paths used by the library, README, manifests and documentation history. The extensions here specify future capabilities until qualification on the announced runtimes. Profile v4 adds closed predicates and explicit projections to v3. The ban on functions and transformational projections in v3 and legacy expressions remain in effect in that profile.

- [PowerShell](rcf/powershell.md) — API, environment and conformance.
- [Python](rcf/python.md) — API, environment and conformance.
- [TypeScript and JavaScript](rcf/typescript-javascript.md) — npm and JS environments.
- [Distribution](rcf/distribution.md) — builds, manifests and demos.
- [Documentation plugin](rcf/browser-plugin.md) — optional browser integration.
- [Logical HEAD](rcf/head.md) — metadata response profile.
- [Text selectors](rcf/seletores-textuais.md) — v4 matching and projection extension.
- [Rust family](rcf/rust.md) — CLI, ABI, interoperability and candidate targets.
- [Validation, site and portal](rcf/validacao-portal.md) — integrated suite, data, versioned documentation and demo.

## 16. Pending decisions

A human decision MUST resolve the following before implementation.

1. **Extended grammar** — Keep strict v1, add inline/file support or add options, wildcards and `.find`. This affects security, parsing and parity. Implement and certify v1 before extensions as the recommended approach.
2. **Legacy global core artifact** — The documentation plugin establishes a browser IIFE consumer for the four assets defined in `./docs/rcf/browser-plugin.md` without authorizing UMD or a new global. Other global artifacts still require a verified consumer.
3. **Client-side budget** — Options depend on the actual baseline and affect builds and dependencies. The recommendation is to set a limit in the first build FT without estimating it in documentation.
4. **Manifest tokenization** — JSON, YAML and TOML affect AI and tooling. The recommendation is to retain JSON for interoperability and measure before first publication.
5. **Worker runtime condition** — `worker` is still a custom condition that some npm resolvers do not automatically activate. Root imports MAY resolve to the neutral core. The recommendation is to retain `./worker` as the normative subpath, test `--conditions=worker` and track standardization without environment heuristics.
