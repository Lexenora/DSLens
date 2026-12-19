# Sub-RCF — Browser documentation plugin

[Português (Brasil)](../../../rcf/browser-plugin.md) · **English (US)** · [Español](../../es/rcf/browser-plugin.md)

## 1. Scope, identity and decoupling

This file specializes `../../RCF.md` for the optional layer integrating DSLens into HTML/Markdown documents in browsers. The plugin MUST depend on the library's public browser API, remain separately distributable and versionable and MUST NOT transfer DOM, markup, styles, document lifecycle or utility functions to the DSLens core. [PENDENTE-CODIGO]

The plugin MUST operate only in browsers with a DOM. Imports in SSR, Node.js, workers or build tools MAY expose types and pure functions but MUST NOT access `window`, `document`, `MutationObserver`, insert styles or start observation during import outside the browser. [PENDENTE-CODIGO]

The **host** is the explicitly marked element. Its **result slot** is the replaceable direct child. The **fallback** is the original slot content. A **placeholder** optionally keeps that content during resolution. A **loader** is the temporary indicator. The **`$` pipeline** explicitly transforms the value after DSL resolution. These concepts MUST NOT change the canonical core grammar. [PENDENTE-CODIGO]

## 2. HTML/Markdown encapsulation

Canonical notation MUST use native inline HTML, also usable as raw HTML in Markdown, with a `span[data-dslens-plugin]` host, exactly one `span[data-dslens-result]` direct child, the expression in `data-dslens-expression` and optional strict JSON settings in the `data-dslens-options` attribute. DSL-like text outside this host MUST NOT be discovered or processed. [PENDENTE-CODIGO]

```html
CPF:
<span
  data-dslens-plugin
  data-dslens-expression='${"https://example.test/customer.json"}.cpf'
  data-dslens-options='{"pipeline":"$.formatCpf(@)"}'
>
  <span data-dslens-result>CPF indisponível</span>
</span>
```

The same snippet MUST remain semantically valid in Markdown supporting inline HTML. Processors that strip raw HTML receive no proprietary Markdown syntax. Integration MUST occur after rendering through an explicit adapter producing the same canonical tree. [PENDENTE-CODIGO]

Host, expression and slot MUST be unambiguous. Missing host, empty expression, invalid JSON, zero or multiple direct slots, a nested host without its own boundary or unknown configuration MUST prevent mutation of that host, preserve its content and produce structured diagnostics without throwing an unhandled global error. [PENDENTE-CODIGO]

The fallback MUST be actual slot content. Pseudo-elements, hidden attributes, scripts, templates and JavaScript dependencies are excluded. Without the plugin, with JavaScript disabled, with incompatible CSP or on any failure, it MUST stay visible, selectable, accessible and in normal flow without exposing the DSL expression as page text. [PENDENTE-CODIGO]

`data-dslens-options` MUST accept only the versioned properties `placeholder`, `loading`, `loadingPosition`, `loader`, `pipeline`, `timeoutMs`, `errorMode`, `observe`, `accessibility`, `formulaKitPolicy` and `formulaKitFallback`. Defaults are `placeholder:true`, `loading:true`, `loadingPosition:'after'`, `loader:'default'`, `pipeline:null`, browser adapter timeout, `errorMode:'preserve'`, `observe:true`, live region disabled, `formulaKitPolicy:'ignore'` and `formulaKitFallback:'[error]'`. Unknown properties, incorrect types or excessive values MUST fail closed for the host. Typed JavaScript settings MAY supplement the attribute in order of precedence from manual execution to host to global, without mutating supplied objects. FormulaKit sources, trust anchors and trust minimums MAY be configured only through the JavaScript API, never in document attributes. [PENDENTE-CODIGO]

## 3. Lifecycle, state and idempotency

On browser load the plugin MUST install observation before waiting for events and schedule a scan of the current document. If `document.readyState` is still `loading`, it MUST also run a full scan after `DOMContentLoaded`. If the event has already fired, it MUST run a full scan immediately without relying on `load` or future events. [PENDENTE-CODIGO]

A `MutationObserver` MUST track subtree insertions and changes to canonical attributes only, batch work in a finite queue and process only new hosts or hosts with changed signatures. The plugin's own mutations MUST be identified and ignored to prevent loops, reentry and duplicate processing. [PENDENTE-CODIGO]

Each host MUST have observable state `idle|queued|loading|resolved|error|disposed` in `data-dslens-state` and private state in `WeakMap`. Execution identity MUST combine host, expression, effective options, verified FormulaKit release identity and loader revision. Repeated calls with the same identity MUST return the current result without a new request unless `force: true` is explicit. [PENDENTE-CODIGO]

A new run on the same host MUST abort the previous one when possible and use a monotonic token to prevent stale results from winning races. Removing the host MUST cancel associated resources. `disconnect()` MUST stop observers and future tasks without clearing rendered results. `dispose(target)` MUST restore the captured fallback and remove only plugin-owned nodes and attributes. [PENDENTE-CODIGO]

Failure of one host MUST NOT interrupt others. Timeout, abort, network error, invalid DSL or pipeline, faulty custom loader or removed DOM MUST yield a structured code, safe loader removal, restoration or preservation according to `errorMode` and continued queue processing. [PENDENTE-CODIGO]

## 4. Public API and integration

The TypeScript/JavaScript API MUST expose `configure(options)`, `scan(root?)`, `process(target, options?)`, `observe(root?)`, `disconnect(root?)`, `dispose(target)`, `registerLoader(name, factory)` and immutable getters for configuration, loaders, state and FormulaKit provenance. It MUST NOT expose registration of `$` functions. Every `$.<nome>()` call belongs exclusively to FormulaKit. `root` MUST accept `Document`, `DocumentFragment`, `ShadowRoot` or `Element`. `target` MUST accept a host element or `{ element, expression?, options? }` descriptor. [PENDENTE-CODIGO]

`scan` MUST return `Promise<ScanReport>` with per-state counts and diagnostics. `process` MUST return `Promise<RenderResult>` without relying on global events. The global IIFE entry MUST use only `globalThis.DSLens.browserPlugin`. npm/ESM MUST use named exports and create no global. [PENDENTE-CODIGO]

React and Preact MUST integrate through canonical markup, `ref` and an effect calling `process`/`dispose` without mandatory peer dependencies or parallel rendering. The plugin MUST NOT take over the framework lifecycle, reconcile children outside the slot, maintain its own Virtual DOM or process JSX strings before they become real DOM. [PENDENTE-CODIGO]

Shadow DOM MUST be observed only when the root is passed explicitly or registered through configuration. Cross-origin iframes and documents MUST NOT be traversed. Same-origin iframes require an explicit root and their own lifecycle. [PENDENTE-CODIGO]

## 5. Inline rendering and accessibility

Before resolution the plugin MUST capture original slot nodes for exact restoration. During resolution `placeholder` controls their visibility and `loading` independently controls loader presence. Both MAY coexist, both MAY be disabled and `loadingPosition` accepts `before|after` with `after` as default. [PENDENTE-CODIGO]

The loader MUST be inserted as a sibling of the slot inside the host and be the only temporary node. Success MUST remove it and replace only slot contents with a single `Text` created from safe serialization. `innerHTML`, `insertAdjacentHTML`, script evaluation, executable URLs and implicit markup activation are prohibited. [PENDENTE-CODIGO]

Default error mode `preserve` MUST restore the original fallback and remove all temporary state. Opt-in modes `message` and `empty` MAY respectively write a configured plain-text message or empty the slot, never interpret HTML. Configuration errors always use `preserve`. [PENDENTE-CODIGO]

Host, slot, placeholder and result MUST remain inline and inherit font, size, weight, `line-height`, direction, writing mode, alignment, color and spacing. Plugin CSS MUST NOT impose font, background color, line height, margin, position, block width, theme or visual identity on the host or result. [PENDENTE-CODIGO]

The default loader MUST use pure CSS, appear instantly, be neutral and proportional, reserve at most the configured inline advance equivalent to one character and never increase the observed line box. Its CSS-free fallback MUST be a discreet text glyph. Size, color, thickness, opacity, speed, easing, gap, alignment and animation MUST be controllable through CSS Custom Properties relative to `em`/`lh`, never fixed dimensions in `px`. [PENDENTE-CODIGO]

`prefers-reduced-motion: reduce` MUST disable continuous rotation and retain a clear static indicator. The default loader MUST use `aria-hidden="true"` while the host uses `aria-busy`. Live region announcements of results/errors are opt-in to avoid duplicate reading. [PENDENTE-CODIGO]

Alternative loaders MUST be registered by name and return `Node` or `DocumentFragment`, never HTML strings. Custom loader failure MUST use the minimal text fallback without canceling resolution. The standalone build MUST NOT inject the separate CSS. The all-in-one build MUST inject the same CSS once, respect configured `nonce` and remain fail-safe if CSP blocks insertion. [PENDENTE-CODIGO]

## 6. `$` pipeline, FormulaKit and failures

The pipeline MUST live only in `options.pipeline` after DSL resolution and use its own grammar without altering the DSL expression. `pipeline = call; call = "$.", name, "(", [ argument, { ",", argument } ], ")"; argument = "@" | call | JSON-literal`. `@` represents the resolved value. Only FormulaKit calls, JSON literals and balanced nesting are accepted. The parser MUST produce an AST before evaluation and impose conservative limits on length, depth, calls, arguments and values. `eval`, `Function`, arbitrary access, global variables, operators, assignments, prototypes and indirect calls are prohibited. A regex alone MUST NOT determine multiplicity where nesting, escaping, arguments or composition can change paths. [PENDENTE-CODIGO]

### 6.1 Authority, names and decoupling

FormulaKit, the canonical public project `jcempro/FormulaKit`, is the sole authority on implementation, calculation, names, signatures, types and semantics of every function exposed by the plugin as `$.<nome>()`. `<nome>` MUST exactly match the case-sensitive public name documented and exported by the verified FormulaKit release. DSLens MUST NOT maintain an authoritative catalog, alias, renaming, semantic wrapper, copy, fork, substitute, polyfill, custom registry in the `$` namespace or equivalent logic. Local documentation references the FormulaKit API without reproducing its list. [PENDENTE-CODIGO]

The FormulaKit 0.1.0 API observed on 2026-08-10 exports functions by namespace in the root module and documents its surface in `docs/API.md`. `globalThis.FormulaKit.manifests` contains structural artifact signatures and neither exposes nor authenticates functions. The adapter MUST resolve only own callable properties of the verified module's public namespaces, reject missing or ambiguous names and directly invoke the corresponding function without reinterpreting arguments or results. Future changes come from the verified authority without a local list. [PENDENTE-CODIGO]

FormulaKit is strictly optional. The core, DSL parser, markup, lifecycle, resolution without a pipeline and independent evaluations MUST load and work without a FormulaKit package, repository, global object, network or artifact. FormulaKit enters only through a provider that verifies provenance and returns an opaque module handle. Raw objects, global manifests, endpoints, installed packages and download origins do not constitute verified handles. The DSLens build MUST NOT bundle FormulaKit, fetch its repository or declare it a mandatory runtime dependency. [PENDENTE-CODIGO]

### 6.2 Absence modes `ignore` and `fail`

`formulaKitPolicy` accepts only `ignore|fail` and defaults to `ignore`. Unavailability includes physical absence, unverified provenance, missing trust anchor, incompatible release, missing name, ambiguity or loading failure. The affected evaluation MUST always end `loading` and remove the loader and `aria-busy` without throwing a global error or interrupting the page, parser, queue or independent evaluations. Failures inside the function after valid invocation remain pipeline errors, distinct from absence. [PENDENTE-CODIGO]

In `fail` the evaluation fails silently. It restores and displays original fallback content in the slot if present. Otherwise it writes `formulaKitFallback`, which defaults to `[error]` and can be customized only as safe text. It emits no `console.error`, propagates no unhandled rejection and changes no other host. Structured codes and state remain available through the API. [PENDENTE-CODIGO]

In `ignore` the complete AST and verified public contracts MUST prove a single result. Conditionals, short circuits, selection, logic equivalent to `IF/ELSE`, `AND`, `XOR` or `OR`, repeated `@` occurrences, literal alternatives, semantically competing arguments or any doubt imply multiple paths and require `fail`. Insufficient semantic metadata also triggers `fail`. Permissive inference by name, regex or category is prohibited. [PENDENTE-CODIGO]

Only when removing the missing call cannot select, discard, combine or fabricate a result does the plugin return the pure value passing through it without coercion, intermediate serialization, formatting or processing. Remaining calls run only if order and input remain unambiguous. A concise `console.warn` reports code, name and unavailability without remote data. Identical warnings are deduplicated by document, name and release or trust-attempt identity. [PENDENTE-CODIGO]

### 6.3 Independent provenance properties

Integration MUST separately distinguish discovery, key history authenticity, historical trust continuity, release authenticity and byte integrity. One property does not imply another. HTTPS, GitHub, npm, a tag, endpoint, name, `keyId`, manifest or global object are channels or partial evidence and alone establish neither authorship nor a trust anchor. [PENDENTE-CODIGO]

Retrieval uses HTTPS, explicit timeout, cancellation, size limits and configured sources. Content remains `discovered-unvalidated` until fully verified. Only previously verified caches MAY be reused subject to monotonic minimums. Unavailability, invalidity and discrepancies have deterministic outcomes without silently selecting a newer, more convenient copy or one hosted by a seemingly trustworthy service. [PENDENTE-CODIGO]

### 6.4 Trust anchor and `FormulaKitKeyHistory/v1`

History is accepted only from a public trust anchor previously known through an independent channel and supplied by versioned configuration with `keyId`, algorithm, key, scope, recorded independent origin and history, policy and release minimums. Until such an origin exists, infrastructure and negative tests MUST exist but discovered keys acquire no trust. Anchor recovery or replacement requires a separate, explicit and auditable human procedure with no silent reduction of minimums. [PENDENTE-CODIGO]

The verifier MUST establish all of the following together. The schema matches `FormulaKitKeyHistory/v1` exactly, canonicalization and signature are valid, the signer belongs to the trusted chain, continuity is append-only, rotation and/or co-signing are verified, revocations and validity for the target release are checked, history is neither truncated nor rewritten and no history, key, release, policy or minimum version is reduced. Authentic signed content below a previously accepted minimum is a downgrade and is rejected. [PENDENTE-CODIGO]

All historical `keyId` values needed for supported releases are preserved. New keys require a signature by a previously trusted key, co-signature under the verified model or explicit recovery. Revocation retains history for supported past releases but blocks uses inconsistent with period, purpose and reason. Merely appearing in the document never justifies accepting an unknown key. [PENDENTE-CODIGO]

### 6.5 Release, artifact and execution

Before executing FormulaKit bytes, integrating a module or accepting an export, the provider identifies the `keyId`, selects the key from verified history, checks validity and revocation, validates the manifest signature or attestation, calculates and compares the hash of the actual bytes and confirms minimums. Only then does it create an opaque handle and run the module. A signature without a matching hash and a hash without a trusted chain are insufficient. [PENDENTE-CODIGO]

Trusted state inseparably binds release and version, hash, manifest or attestation, `keyId`, history revision, trust anchor and policy. Static imports, `<script src>`, prior consumer execution and global objects do not satisfy this check. Environments unable to verify bytes before execution keep FormulaKit unavailable and apply `formulaKitPolicy` without degrading DSLens. [PENDENTE-CODIGO]

### 6.6 Sources, cache, downgrade protection and secrets

A canonical URL, npm subpath, GitHub Release asset, signed tag or repository and verified cache MAY provide the same history as discovery channels only. All undergo schema, canonicalization, signature, continuity, validity and downgrade checks. Compare equivalent copies by schema, canonical content, signature and hash. Material differences invalidate retrieval until a trusted chain resolves them unambiguously. [PENDENTE-CODIGO]

The cache holds only public material and minimal metadata, distinguishing retrieved from cryptographically verified material, the highest trusted history, release and policy and the anchor used. Persistence does not promote unverified content. Invalid, stale, incompatible or below-minimum caches are rejected. Monotonic state updates atomically after verification and resists concurrent replay. [PENDENTE-CODIGO]

Storing, requesting, unnecessarily transmitting, logging, publishing, embedding or persisting private keys, tokens, credentials or secrets in clients, builds or artifacts is prohibited. Implementation, fixtures, logs and demos use only public material. No individual channel becomes the sole source of trust. [PENDENTE-CODIGO]

The following future canonical location is only a discovery channel and alone establishes neither a trusted source nor a trust anchor.

[https://raw.githubusercontent.com/jcempro/FormulaKit/main/provenance/keys/v1.json](https://raw.githubusercontent.com/jcempro/FormulaKit/main/provenance/keys/v1.json)

On 2026-08-10 this location did not yet exist in `main`. This does not authorize inventing a concrete schema beyond `FormulaKitKeyHistory/v1`, an anchor, key, signature or trust. Positive validation remains blocked until compatible material and an independently configured anchor exist. [PENDENTE-CODIGO]

## 7. Distribution and compatibility

The npm package MUST publish typed TypeScript source and plugin ESM JavaScript at `./plugin`, separate CSS at `./plugin.css` and all-in-one at `./all-in-one`, keeping the main library importable without the plugin. The ESM plugin MUST declare DSLens as an internal dependency through a public export without copying the core. FormulaKit remains an optional external provider, never bundled in all-in-one and executed only after provenance checks. All-in-one MAY combine the DSLens core and plugin but sources remain independent modules. [PENDENTE-CODIGO]

Releases MUST provide `dslens.browser.js`, `dslens-plugin.browser.js`, `dslens-plugin.css` and `dslens-all.browser.js`, with minified variants when produced by the current pipeline. The first two JavaScript files MUST be independent files and the standalone plugin requires the loaded library. All-in-one MUST contain both and embed the exact versioned CSS of the separate file. [PENDENTE-CODIGO]

Global builds authorized by this request MUST use IIFE and a single `globalThis.DSLens` namespace. The separate plugin registers `DSLens.browserPlugin` only after verifying compatible core version/API. A missing or incompatible library MUST preserve the document, issue diagnostics and allow manual reinitialization once the dependency exists. [PENDENTE-CODIGO]

All JavaScript MUST comply with the project's current annual ECMAScript formula. CSS and JS MUST have banners, hashes, raw/minified/gzip/Brotli sizes, applicable source maps and explicit manifest entries. The first real baseline of the implementation FT MUST set the plugin and all-in-one budgets, isolating incremental plugin cost with zero core duplication. [PENDENTE-CODIGO]

The all-in-one build MUST demonstrate functional equivalence to the combined independent artifacts. Packages and releases MUST NOT contain React, Preact, frameworks, global polyfills, external HTML parsers or mandatory CSS-in-JS runtimes. [PENDENTE-CODIGO]

## 8. Validation and documentation

Automated tests MUST cross-check fonts, sizes, weights, `line-height`, direction and alignment, short, long and multiline text, DSL at the start, middle and end, multiple hosts, four placeholder/loading combinations and two positions, immediate, slow, concurrent, aborted and failed responses, documents without JavaScript, already loaded DOM, AJAX/SPA insertions, HTML and rendered Markdown, explicit Shadow DOM and React/Preact examples without adding runtime dependencies to the plugin. [PENDENTE-CODIGO]

Visual validation MUST compare the same line before and after, with and without the plugin, using `getBoundingClientRect`, `Range.getClientRects`, a reference baseline, scrolling and screenshots. Line height, baseline, inline advance, spacing, wrapping, alignment and absence of overflow MUST stay within tolerances set before testing. Exceptions apply only when result text naturally changes width or wrapping. [PENDENTE-CODIGO]

Security tests MUST cover text containing tags/scripts, malicious attributes, invalid JSON/pipelines, prototype pollution, excessive depth/size, faulty loaders, CSP without inline styles, removed hosts, stale responses and recursive dynamic content. They MUST also cover FormulaKit present, absence with `ignore|fail`, original, `[error]` and custom fallbacks, single and nested multiple paths, completed `loading`, deduplicated warnings, history/schema/signature/keyId/rotation/revocation/validity, signature plus hash, downgrades, sources/caches/discrepancies, missing trust anchors and absence of secrets. Results MUST always remain text and fallback must survive total failure. [PENDENTE-CODIGO]

The project and package READMEs MUST include a concise, executable **Usage** section for core and plugin covering TS/JS installation and import, HTML/Markdown encapsulation, fallback without JavaScript, placeholder/loading, manual invocation, dynamic content, customization, `$` composition, React/Preact and standalone/all-in-one use. Features MUST be described as available only once corresponding artifacts and tests exist. [PENDENTE-CODIGO]

## 9. Codes and acceptance

Public diagnostics MUST use families `DSLENS_PLUGIN_MARKUP_*`, `DSLENS_PLUGIN_CONFIG_*`, `DSLENS_PLUGIN_LIFECYCLE_*`, `DSLENS_PLUGIN_RESOLVE_*`, `DSLENS_PLUGIN_PIPE_*`, `DSLENS_PLUGIN_RENDER_*` and `DSLENS_PLUGIN_DEPENDENCY_*` with sanitized host/correlationId and omit expressions, secrets, headers and full remote content by default. [PENDENTE-CODIGO]

Compliance requires separate installation of library and plugin with both functional without FormulaKit, fallback without JavaScript, idempotent initial and dynamic scanning, manual API support for roots/descriptors/elements, safe text results, no local `$` functions, execution of FormulaKit only after valid chain, signature and hash, no silent false result on multipath absence, equivalent standalone and all-in-one CSS and passing functional, cryptographic, visual, package and annual build tests. [PENDENTE-CODIGO]

## 10. Versioned external authority

Names, contracts, exports and semantics of `$.<nome>()` MUST be checked against verified FormulaKit documentation and releases. DSLens records only the consumed identity/version/hash/attestation and link to the authoritative API. It copies no list and keeps no alternative contract. The known documentation reference is [jcempro/FormulaKit](https://github.com/jcempro/FormulaKit), whose availability alone proves neither authorship nor integrity. [PENDENTE-CODIGO]
