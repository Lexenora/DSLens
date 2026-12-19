# Sub-RCF — TypeScript, JavaScript and npm

[Português (Brasil)](../../../rcf/typescript-javascript.md) · **English (US)** · [Español](../../es/rcf/typescript-javascript.md)

## 1. Scope and status

This file specializes `../../RCF.md` for TypeScript, JavaScript, browsers, workers, Node.js and npm. An artifact MUST be presented as complete only when listed in the manifest with corresponding validation.

## 2. TypeScript baseline

TypeScript MUST provide an equivalent implementation and the source for transpiling JavaScript artifacts in this family without taking priority over other languages. The normative minimum is TypeScript 5.8. `strict`, `noImplicitOverride`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `useUnknownInCatchVariables`, `isolatedModules` and declaration emission MUST remain enabled unless an objective incompatibility is recorded.

Configuration MUST use a shared base and referenced projects per profile when this reduces repeated builds. The versioned base MUST declare `target: ES2020`, `module: ES2020` and ECMAScript library `ES2020`. At the start of every build, `target` and the ECMAScript library MUST be derived as `ES(max(2020, ano UTC atual - 5))`, yielding `ES2021` for both in 2026. `module` MUST remain `ES2020` because it represents the published format independently of the annual language feature window. DOM and WebWorker MUST be included only in applicable projects. Resolution MUST use `Bundler` for bundler/browser sources and `NodeNext` only for Node.js adapters.

The effective target MUST match in TypeScript and esbuild, be published in deterministic artifact metadata and be tested for boundary and future years independently of the real clock. An annual value unsupported by the toolchain MUST stop the build with explicit diagnostics. Automatic downgrades are prohibited.

Internal aliases MUST be removed or resolved in artifacts. `declaration`, `declarationMap` and `sourceMap` MUST be generated for published unminified builds. `.d.ts` MUST match each exported JavaScript module exactly and MUST NOT expose internal types, private paths or development dependencies.

## 3. Core and API

The core MUST be functional, synchronous and free of I/O, handling detection, expression compilation/validation, interpretation of supplied data and navigation. Classes SHOULD encapsulate compiled parsers, caching or lifecycle. Pure functions MAY tokenize and navigate.

The public API MUST include `hasParserExpression(source: string)`, `resolveDslData(data: unknown, path: string, callback?: DslCallback)` and `resolveParserExpression(source: string, options?: ResolveSourceOptions, callback?: DslCallback)` in that order plus structured results. TypeScript MUST be importable through an explicit subpath and remain OPTIONAL. Transpiled JavaScript MUST be the default executable entry. Fetch MUST reside in an async adapter. The async facade MUST accept `AbortSignal`, a timeout and an injectable fetch provider.

Profile v3 MUST replace regex tokenization with a deterministic parser whose AST is exportable only when declared in the manifest. The core MUST enforce global RCF §5.1.3 limits, block access to `__proto__`, `prototype`, `constructor`, getters, methods and prototype chains and materialize multiple results without nondeterministic ordering. `?()` filters MUST compare only materialized scalars without arbitrary functions.

## 4. Browsers and workers

The `browser` entry MUST NOT import `node:*`, `fs`, `path`, `process`, CommonJS, binaries, server services or bundlers in the consumer. It MUST work through native ESM, CDN, local files and bundlers. A `<script>` build MAY use IIFE after the decision under `../../RCF.md` §16. If present, it MUST expose a single stable, configurable namespace without leaking internals.

Synchronous networking on the main thread MUST NOT be required. Synchronous resolution MUST operate on supplied data. Browser retrieval MUST be asynchronous. Workers and Service Workers MUST use their own entry points without assuming DOM access. SSR MUST NOT run browser effects on import.

The highly optimized client artifact MUST be JavaScript without TypeScript, load and execute in real browsers, preserve the applicable API and banner, exclude Node.js code, support CDN/local use and record raw, minified, gzip and Brotli sizes. External dependencies MUST be resolved or declared.

The documentation plugin MUST use entry `./plugin`, import only the core public browser API and keep DOM initialization outside every main entry. `./plugin.css` MUST expose separate CSS without automatic injection. `./all-in-one` MUST combine the DSLens core, plugin and idempotent injection of that same CSS without embedding FormulaKit under `./browser-plugin.md`. The optional FormulaKit provider MAY create/import the module only after validating history, release, signature and hash. Static imports and acceptance of global objects are prohibited. [PENDENTE-CODIGO]

After request profile v2 the minified baseline was 4,510 bytes against a previous budget of 5,120 bytes. Structural selectors v3 measured 11,180 bytes on 2026-07-22. The new budget is 12,288 bytes. The increase covers a dedicated parser, AST, safe filters, wildcards, bounded recursion, explicit cardinality, deterministic materialization and prototype blocking without external dependencies. Dynamic loading remains excluded because it breaks direct and offline use.

## 5. Node.js

Server-side JavaScript MUST be published under its own subpath and condition. The minimum is Node.js 20.19.0. Server code MUST NOT enter core/browser. CommonJS MUST ship for npm consumers using `require` in a separate `.cjs` file tested for dual-package hazards. ESM MUST remain the default.

## 6. npm and exports

The root manifest MUST identify the product and retain operational scripts required by `../../AGENTS.md`. Publishable staging at `../../package/dslens/` MUST be derived, contain only consumer files and metadata and exclude governance, development dependencies and internal automation.

The `package.json` MUST declare name `@jeancarloem/dslens`, version `0.0.1`, MPL-2.0 license, approved authorship and URLs, concise description, `main: README.md`, `types`, `exports`, `files`, `engines`, `sideEffects` and applicable scripts. `module`, `browser`, `imports`, `bin` and `workspaces` MUST exist only for a verified consumer or purpose.

`exports` MUST block internal paths, declare `types` before runtime conditions and route `browser`, `worker`, `node`, `import`, `require` and `default` without heuristics. Minimum subpaths include `.`, `./browser`, `./worker`, `./server`, `./plugin`, `./plugin.css`, `./all-in-one`, `./components/detect`, `./components/resolve-data`, `./components/resolve-source`, `./browser/components/detect`, `./browser/components/resolve-data`, `./browser/components/resolve-source`, `./typescript`, `./typescript/plugin`, `./manifest`, `./manifests/components` and `./build-target`. Only generated ones MUST be published. TypeScript source MAY be exposed through an explicit experimental subpath and MUST NOT be the default entry. [PENDENTE-CODIGO]

Compiled JavaScript MUST be the default entry. Consumers MUST be able to install the tarball and import every entry point without TypeScript, bundlers or development dependencies. `files` MUST include only runtime, types, approved maps, license, README and public manifests.

Individual components represent stable public functions and exclude promotional aliases. `detect` covers `hasParserExpression`/`parseDslExpression`. `resolve-data` covers `resolveDslData`/`toDslResult`. `resolve-source` covers asynchronous `resolveParserExpression` with `fetch`. Each component MUST have ESM, CommonJS, a `.d.ts` declaration, equivalent browser subpath, machine-readable manifest and human-readable document.

## 7. Scripts and dependencies

Future npm scripts MUST compose applicable `agent:*` commands without renaming them. Type checking, linting, testing, builds, export validation, schema, size, simulated packaging and release MUST have deterministic commands. Long commands SHOULD reside in reusable files.

The core runtime SHOULD have zero dependencies. YAML or XML parsers or a fetch helper MAY be adopted only after verifying licensing, maintenance, size and browser support. Optional dependency absence MUST have defined behavior. The JavaScript core MUST NOT add a mandatory XML or YAML parser to the browser for v3. Selection on loaded v3 data should work for objects, arrays, scalars and explicitly adapted XML objects.

React and Preact MUST NOT be mandatory dependencies or peer dependencies of the plugin. FormulaKit MUST NOT be a required runtime dependency, a parser loading condition or embedded content. Any npm integration metadata MUST mark it optional and cannot authorize execution without provenance. DOM types, manual descriptor, `data-*` markup and examples using `ref`/effect MUST form the shared integration. [PENDENTE-CODIGO]

## 8. Future validation

Validation MUST cover TypeScript, emitted JavaScript, declarations, maps, ESM, real browsers, workers, Node.js, async/cancellation, tree shaking, side effects, isolated imports, CDN/local use, size, headers, `npm pack`, tarball contents and installation in a clean project. Builds MUST NOT be published before achieving parity with canonical vectors.

The npm test runner MUST compose unit, integration, conformance and end-to-end levels. Mocks and generated fixtures MUST be reproducible. Live API tests MUST be opt-in. Local output MAY use ANSI without semantic changes. CI MUST emit stable text without ANSI. Visual dependencies MAY be adopted only when proportionate and isolated to development.
