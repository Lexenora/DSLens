# Sub-RCF — Distribution, builds and manifests

[Português (Brasil)](../../../rcf/distribution.md) · **English (US)** · [Español](../../es/rcf/distribution.md)

## 1. Scope

This file specializes `../../RCF.md` for channels, artifacts, path resolution, manifests and publishing. Channels MUST NOT change semantics.

## 2. Artifact matrix

Each artifact MUST declare `id`, family, consumer, runtime, format, extension, entry point, types, external dependencies, loading, minification, source map, stability, license and budget. The initial planned matrix follows.

| Artifact | Consumer | Documented status |
|---|---|---|
| PowerShell script | import/direct execution | available, unpackaged |
| Python source | import/direct execution | available, convergence required |
| TypeScript source | compatible toolchain, optional subpath | implemented |
| ESM core | compatible browser/bundler/server | implemented |
| ESM client | browser/CDN/bundler | implemented |
| worker | Web Worker | implemented |
| ESM server | Node.js | implemented |
| CommonJS core/browser/worker/server | Node.js, bundler or compatible tool | authorized in this FT |
| minified JavaScript | browser/CDN/local | implemented |
| declarations/maps | TS tooling/debugging | implemented |
| TypeScript/ESM documentation plugin | browser, CDN and bundler | specified, implementation pending |
| separate plugin CSS | browser and CMS | specified, implementation pending |
| IIFE documentation plugin | standalone browser script after core | specified, implementation pending |
| all-in-one IIFE with embedded CSS | single browser script | specified, implementation pending |

CommonJS is authorized for legacy npm compatibility and MUST have a dual-package hazard test for each published entry. IIFE and UMD MUST NOT be produced without a consumer and a recorded decision.

Request `FT-20260809-001` authorizes IIFE only for browser assets `dslens.browser.js`, `dslens-plugin.browser.js` and `dslens-all.browser.js` under the single namespace `globalThis.DSLens`. UMD remains unauthorized. CSS `dslens-plugin.css` MUST be a separate asset semantically equivalent to the CSS embedded in all-in-one. [PENDENTE-CODIGO]

## 3. Git and submodules

Git and submodules MUST allow checkout at arbitrary paths. Code MUST resolve resources relative to the module (`$PSScriptRoot`, `import.meta.url`, `__file__` or equivalent) or explicit configuration. Code MUST NOT assume CWD, the name `DSLens`, depth, consumer root or absence of symlinks.

Diagnostics MUST distinguish nested installs, workspaces, monorepos, symlinks, renamed submodules, missing assets, duplicate modules and invalid relative imports. Fallbacks MUST NOT hide invalid structure.

## 4. Manifests

The canonical JSON manifest MUST use `./schemas/dslens-manifest.schema.json`, lexicographically ordered keys and arrays sorted by `id` when order has no semantic meaning. It MUST NOT contain examples or long prose. Hybrid Markdown MUST be derived or validated and MAY include examples.

All public APIs, hooks, adapters, events, settings, modules, subpaths, commands, builds, bindings and schemas MUST appear in the manifest. Signature mismatch MUST block packaging and release.

The plugin MUST have its own manifest with a compatible core manifest dependency, options, states, events, diagnostics, loaders, FormulaKit integration contract and artifact matrix. It MUST NOT duplicate the FormulaKit function catalog or signatures. It records only provider, policy, verified version/hash/attestation and authoritative reference. All-in-one MUST reference the DSLens manifests and prove it combines compatible versions without redefining contracts or embedding FormulaKit. [PENDENTE-CODIGO]

Each public component MUST have an individual manifest at `./manifests/components/<id>.json`, human-readable documentation at `./docs/components/<id>.md` and a reference in the compact index `./manifests/components/index.json`. The npm package MUST ship these manifests in `./dist/manifests/components/` and expose JSON subpaths only for selective reading. The index MUST NOT repeat full contracts.

## 5. Reproducibility and publishing

Builds MUST start from a clean checkout, approved lockfile and pinned toolchain. Timestamps and local paths MUST NOT affect bytes unless part of normative metadata. Hashes MUST be recorded. Public source maps MUST use portable paths and exclude secrets and sources unintended for distribution.

Publishing MUST validate the assembled package beyond the source tree. For npm, `npm pack --dry-run`, a real tarball, clean installation and imports of all exports MUST precede release. CDNs MUST serve the exact verifiable versioned artifact. A release MUST follow `./.ia.rules/scenarios/release/scenario.md` only after authorization.

A GitHub release in state `published` MUST trigger npm publishing only when the tag exactly matches the package version. CI MUST use OIDC/provenance and secret `NPM_TOKEN` without exposing credentials. Initial local publishing MUST authenticate through a browser with PKI/2FA. A `401`/`403` error MUST explain linking an automation token to the repository and npm scope. An already published version MUST stop without destructive retries.

GitHub Pages MUST use a custom, explicit manual workflow with minimal permissions, reproducible installation, library and distributed plugin builds, manifest validation, site build and official artifact upload. The site MUST be static, work at the configured domain/subpath and never publish on `push`. Pages publishing belongs to `publish`/`publish:*`. `release:*` MUST NOT trigger it and `site:publish` MAY delegate only to `publish:pages`. State `built` without a navigable `index.html`, a workflow missing from the published branch or a public 404 URL invalidates publication. [PENDENTE-CODIGO]

The public home page MUST identify the product and provide clear access to **Demo/Demos**. The section uses multiple pages organized by real features or scenarios, with categories, subcategories and clear navigation. Artificially collecting all cases on one page is prohibited. The taxonomy follows the actual inventory without unnecessary rigid hierarchies. [PENDENTE-CODIGO]

Online and offline demos MUST share visual and documentation infrastructure. Each example runs the distributed plugin and real parser exclusively through the plugin API. Functional mocks, special parsers, parallel implementations, direct parser calls bypassing the plugin and precomputed or hardcoded results are prohibited. `live` makes a real client request. `offline` uses a declared local fixture. `documental` only describes a limitation without simulating a result. [PENDENTE-CODIGO]

Each example shows the working example, corresponding syntax-highlighted code and result produced at runtime together. Whenever possible, highlighted blocks derive directly from the same element, template or executed code. Highlighting, documentation components and navigation MUST NOT interfere with examples or implement parser functionality. [PENDENTE-CODIGO]

For JSON, YAML, XML or any supported format, the page provides a link or button to the exact source used. Build transformations are accepted only if identified, deterministic and traceable. The chain real source → real HTML/configuration → real plugin/parser → displayed result MUST be verifiable by inspecting the page and published artifacts. [PENDENTE-CODIGO]

The section covers multiple real uses and key behaviors alongside automated tests, including representative `$.<nome>()` examples and graceful degradation without FormulaKit. A demo using real FormulaKit applies all provenance checks, never trusts an object, manifest or origin alone and never weakens signature and hash requirements to operate. [PENDENTE-CODIGO]

## 6. Budgets

The baseline MUST measure individual files and the package, separating source, runtime, types and maps. Regressions MUST record previous and new values, delta and cause. The initial budget remains pending until a real artifact exists. A missing baseline does not authorize publishing the optimized build.
