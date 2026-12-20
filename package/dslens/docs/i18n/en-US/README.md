# DSLens

[Português (Brasil)](../../../README.md) · **English (US)** · [Español](../es/README.md)

[![Languages](https://img.shields.io/badge/linguagens-PowerShell%20%7C%20Python%20%7C%20TypeScript%20%7C%20JavaScript%20%7C%20Rust-3178c6)](RCF.md)
[![Runtimes](https://img.shields.io/badge/runtimes-PowerShell%205.1%2B%20%7C%20Python%203.11%2B%20%7C%20Node.js%2020.19%2B-43853d)](RCF.md)
[![Environments](https://img.shields.io/badge/ambientes-Windows%20%7C%20Linux%20%7C%20macOS%20%7C%20Browser%20%7C%20Worker-blue)](rcf/typescript-javascript.md)
[![License](https://img.shields.io/badge/licen%C3%A7a-MPL--2.0-brightgreen)](../../../LICENSE)
[![Tests on dev](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml/badge.svg?branch=dev)](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml?query=branch%3Adev)

> A cross-language library for declaratively resolving dynamic endpoints and values through a navigation DSL over structured remote data.

DSLens is a specification and a family of libraries for finding values in JSON, XML and YAML using a declarative expression. It works like a selector for structured APIs, with explicit input, predictable navigation and equivalent results in every certified language.

```text
${"https://api.example.com/data"}.items[0].download.url
```

The project is under development. PowerShell, Python, TypeScript and JavaScript implement the shared contract. You can import TypeScript directly or use the JavaScript artifacts transpiled from it for clients and servers.

## Usage by language

The examples read `.name` and return `DSLens`. For local files, use the source from the same release and run from the repository root. Check hashes before loading binaries.

### With npm

Install from the registry or save the release tarball as `dslens.tgz` and use `npm install ./dslens.tgz`. Use an ES module.

```sh
npm install @jeancarloem/dslens
```

JavaScript

```js
import { resolveDslData } from "@jeancarloem/dslens";
console.log(resolveDslData({ name: "DSLens" }, ".name"));
```

TypeScript

```ts
import { resolveDslData } from "@jeancarloem/dslens";
const data: { name: string } = { name: "DSLens" };
console.log(resolveDslData(data, ".name"));
```

### Without npm

For browsers, place `dslens.browser.min.js` from the release next to your HTML page. In Node.js you can also import the local ES module directly.

```html
<script src="./dslens.browser.min.js"></script>
<script>
  console.log(DSLens.resolveDslData({ name: "DSLens" }, ".name"));
</script>
```

```js
import { resolveDslData } from "./package/dslens/dist/javascript/browser.js";
console.log(resolveDslData({ name: "DSLens" }, ".name"));
```

PowerShell

```powershell
. ./src/ps/dsl.ps1
resolveDslData @{ name = "DSLens" } ".name"
```

Python

```python
from src.py.dsl import resolveDslData
print(resolveDslData({"name": "DSLens"}, ".name"))
```

Use the `dslens` crate from `src/rust` with `serde_json` 1. For C and C++, use the binding headers and link the dynamic library for the same platform and version.

Rust

```rust
fn main() {
    let data = serde_json::json!({"name": "DSLens"});
    println!("{}", dslens::resolveDslData(&data, ".name", None).unwrap());
}
```

C

```c
#include "dslens_client.h"
#include <stdio.h>
#define VIEW(s) dslens_view((s), sizeof(s) - 1)
int main(void) {
    DslensBuffer out = {NULL, 0};
    DslensObserver quiet = {NULL, NULL};
    int rc = resolveDslData(VIEW("{\"name\":\"DSLens\"}"), VIEW(".name"), quiet, &out);
    if (rc == 0 && out.data) fwrite(out.data, 1, out.len, stdout);
    dslens_free_v1(&out);
    return rc;
}
```

C++

```cpp
#include "dslens_client.hpp"
#include <iostream>
int main() {
    auto name = dslens::resolveDslData(R"({"name":"DSLens"})", ".name");
    if (name) std::cout << *name;
}
```

### Query your URL

Paste the expression in the [URL demo](https://dslens.jcem.pro/demos/url.html) or enter an HTTPS URL and a selector. Replace the sample address with a public source that allows CORS. The browser sends a GET request without credentials and reads up to 1 MiB. The page uses DSLens for JSON and XML and converts simple YAML to JSON data on demand. It does not expand aliases.

```text
${"https://api.example.com/data"}.items[0].download.url
```

## What's available today

- PowerShell 5.1 and 7.4+ support [src/ps/dsl.ps1](../../../src/ps/dsl.ps1), with detection, HTTP(S) GET and POST, HEAD metadata queries, conditional JSON/XML/YAML support, navigation, in-memory caching and fail-safe returns.
- [PowerShell test that requires network access](../../../src/ps/dsl.test.ps1).
- Python's [src/py/dsl.py](../../../src/py/dsl.py) still has differences that will be addressed using the same conformance vectors as the other languages.
- [Conformance vectors](../../../tests/conformance) cover structural, text and transport profiles. [Historical results](../../../tests/expected.json) are partial.

The npm package `@jeancarloem/dslens` is built in `package/dslens` from the root manifest. It includes importable TypeScript, ESM and CommonJS JavaScript for browsers, workers and servers, declarations, source maps, a minified build and a public manifest. Governance files and development dependencies stay out of the consumer package.

The versioned TypeScript configuration keeps `target`, `module` and the base library at `ES2020`. Each build automatically derives `target` and the ECMAScript library as `ES(max(2020, ano UTC atual - 5))` while `module` remains `ES2020`. In 2026 the effective target is `ES2021`. The `@jeancarloem/dslens/build-target` subpath provides the resolved metadata.

## Installation and imports

Download the `.tgz` file from the [latest release](https://github.com/Lexenora/DSLens/releases/latest) to use the GitHub version. Verify its SHA-256 against the release’s `index.json`, save the package as `dslens.tgz` in your application directory and run `npm install ./dslens.tgz`.

For the experimental Rust CLI and library, select the JSON report for your operating system and architecture in the same release. See the [installation and client guide](https://github.com/Lexenora/DSLens/blob/main/docs/rust.md).

The command below installs the version in the npm registry, which may be older than the GitHub version.

```bash
npm install @jeancarloem/dslens
```

Main entry points

```ts
import { resolveDslData } from '@jeancarloem/dslens';
import { resolveParserExpression } from '@jeancarloem/dslens/browser';
```

Individual components

```ts
import { hasParserExpression } from '@jeancarloem/dslens/components/detect';
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';
import { resolveParserExpression } from '@jeancarloem/dslens/components/resolve-source';
```

Browser entry points by component

```html
<script type="module">
  import { resolveParserExpression } from '@jeancarloem/dslens/browser/components/resolve-source';
</script>
```

The package ships compiled ESM and CommonJS JavaScript, `.d.ts` declarations, approved source maps, `browser.min.js`, public manifests and TypeScript source only through the explicit `./typescript` subpath. The local build declares load-time side effects for the plugin, stylesheet and combined entry. Component imports allow unused code to be removed.

<!-- Start of AI-assisted section -->
## Usage

### Query data without loading the plugin

Once the core is installed, the same module works in JavaScript and TypeScript. This query returns the text `Recife` without accessing the network.

```js
import { resolveDslData } from '@jeancarloem/dslens/browser';

const cidade = resolveDslData({ local: { cidade: 'Recife' } }, '.local.cidade');
console.log(cidade);
```

### Display results in HTML or Markdown

The `.tgz` package includes the experimental plugin. Direct queries work without FormulaKit. Optional transformations retain the fallback text until provenance can be verified.

To test local code, run `npm ci --ignore-scripts` and `npm run build:dslens` in the DSLens root. In the test application, run `npm install /caminho/para/DSLens/package/dslens`.

This example expects a server that returns `{"cidade":"Recife"}` at `/dados.json`. Replace the URL with the actual address and enable CORS if the origin differs. The same snippet works in Markdown that preserves HTML and `data-*` attributes.

```html
<span id="cidade" data-dslens-plugin
  data-dslens-expression='${"https://example.org/dados.json"}.cidade'
  data-dslens-options='{"placeholder":true,"loading":true,"loadingPosition":"after"}'><span data-dslens-result>Local indisponível</span></span>
```

Without JavaScript the original text stays visible. During the query, `placeholder` keeps that text and `loading` displays an indicator after it. The result replaces only the contents of `data-dslens-result` as plain text. Errors preserve the original by default.

In a project with a bundler that supports CSS, the two imports below enable the initial scan and tracking of elements added later. The example also registers an indicator and requests a manual refresh.

```js
import '@jeancarloem/dslens/plugin.css';
import * as plugin from '@jeancarloem/dslens/plugin';

plugin.registerLoader('pontos', doc => doc.createTextNode('…'));
const host = document.getElementById('cidade');
if (host) await plugin.process(host, { loader: 'pontos', force: true });
```

To control a region, use `await plugin.scan(raiz)` or `plugin.observe(raiz)` and finish with `plugin.disconnect(raiz)`. Setting `"observe":false` on an element reserves processing for explicit calls. For an open shadow root, pass `elemento.shadowRoot`.

The `pipeline` field accepts compositions such as `$.externa($.interna(@))`. These names illustrate the syntax. DSLens provides no local `$` functions. Without verified FormulaKit provenance, the example preserves the original text even when `formulaKitPolicy` is `ignore`. If there is no text, it uses `formulaKitFallback` (default `[error]`).

### Choose a loading method

- To include styles in the same module, replace both imports in the example with `import * as plugin from '@jeancarloem/dslens/all-in-one';`. The name `plugin` keeps calls to `registerLoader` and `process` valid. The page's style policy must allow insertion.
- Without a bundler, serve the files from `dist/javascript` and `dist/css` in the package. Load `dslens-plugin.css` and then, in order, `dslens.browser.min.js` and `dslens-plugin.browser.min.js` with `defer`. Access the API at `globalThis.DSLens.browserPlugin`.
- For a single script with CSS, use `dslens-all.browser.min.js`. The script accepts `nonce`. If the policy prohibits embedded styles, use the separate stylesheet.

The `@jeancarloem/dslens/manifests/plugin` manifest records signatures, defaults, limits and build hashes.

### React and Preact

The component receives the full expression in `expressao`. The ref points to the mounted element. The effect starts the query and cleanup cancels it when the expression changes or the component unmounts. Load the plugin stylesheet once in the application.

```js
import { createElement as h, useEffect, useRef } from 'react';
import { process as resolver, dispose } from '@jeancarloem/dslens/plugin';

export function Cidade({ expressao }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    void resolver(host);
    return () => dispose(host);
  }, [expressao]);
  return h('span', {
    ref,
    'data-dslens-plugin': '',
    'data-dslens-expression': expressao,
    'data-dslens-options': '{"observe":false}'
  }, h('span', { 'data-dslens-result': '' }, 'Local indisponível'));
}
```

For Preact, replace the first import with the two below. The consuming application supplies the frameworks.

```js
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
```
<!-- End of AI-assisted section -->

## Component manifests

The compact index is at [manifests/components/index.json](../../../manifests/components/index.json). Each component has a machine-readable manifest and a human-readable document.

- [detect](../../../docs/components/detect.md) handles parsing and detection.
- [resolve-data](../../../docs/components/resolve-data.md) selects locally without I/O.
- [resolve-source](../../../docs/components/resolve-source.md) queries JSON and, with `DOMParser`, XML on the client.

Machine and AI usage

```js
const index = await import(
  '@jeancarloem/dslens/manifests/components',
  {
    with: { type: 'json' },
  }
);
const target = index.default.components.find(
  (item) => item.id === 'resolve-data',
);
const manifest = await import(
  `@jeancarloem/dslens/manifests/components/${target.id}`,
  {
    with: { type: 'json' },
  }
);
```

The index omits full contracts. Load only the manifest for the component you need.

## Documented stable syntax

The canonical v1 profile uses exactly one expression with an HTTP(S) source.

```text
${"SOURCE"}.field.items[0].assets[@name="release"].url
```

Documented operators

- `.field` accesses a literal member.
- `[0]` uses a zero-based index.
- `[@name="release"]` selects the first exact text match.

The historical profile accepts single and double quotes. Text without DSL passes through unchanged. Malformed expressions, missing paths, incompatible types, multiple expressions and nested results produce a normalized failure.

The v2 profile accepts an optional `request` by name or as an equivalent second positional argument.

```text
${"https://api.example.com"; request={"method":"POST","headers":{"Authorization":{"env":"TOKEN"}},"body":{"encoding":"json","value":{"id":1}}}}.result
${"https://api.example.com"; {"method":"POST","body":{"encoding":"json","value":{"id":1}}}}.result
```

Without the second argument, the default remains `GET` with no body or custom headers. Future parameters other than `request` will require explicit names.

### Query HTTP metadata

Specify `"method":"HEAD"` to select the status, sanitized final URL or a header. Public query parameters travel with HTTP HEAD. A body, sensitive header or header from `env` selects POST. Use an authorized route for that POST and supply the environment value in the facade options.

```text
${"https://api.example.com/items";{"method":"HEAD"}}.status
${"https://api.example.com/items";{"method":"HEAD","query":{"page":2}}}.headers.["content-type"]
${"https://api.example.com/items";request={"method":"HEAD","headers":{"X-Key":{"env":"KEY"}},"body":{"encoding":"json","value":{"id":7}}}}.status
```

In the first example, a missing resource can return `404` and still expose headers. In the third, an endpoint that finishes with `204 No Content` returns `204` for `.status`. Selecting `.body` yields no value. Browsers only show the application headers exposed by Fetch and CORS. For cross-origin queries the server can expose a custom header with `Access-Control-Expose-Headers`.

**Backend contract.** The metadata route receives the same authentication and payload as the corresponding POST. Check authorization, calculate only the required metadata, send headers and end the response. Use 204 for success without content when appropriate. Preserve the actual error status. Keep credentials in headers and private data in the body. A 405 or 501 from HEAD remains queryable and generates a capability diagnostic.

If the server starts sending a body, the adapter closes the response as soon as it receives the headers. The transport may already have received some bytes. To prevent body transfer at the source, implement HTTP HEAD or a POST that ends after headers. The URL passed to the selector omits credentials, query and fragment.

Historical documentation mentions backticks, inline content, files, `.find()` and partial interpolation. For request parameters, use the `request` object above. The next section covers v3 wildcards.

## Structural selectors

Profile v3 extends paths while preserving earlier valid syntax. The root is implicit. Omit `$` from DSLens paths.

Available operators

- `.name` selects a property or element.
- `.["display.name"]` selects a delimited property.
- `[0]` uses a positive index.
- `[*]` selects all direct items.
- `..email` performs a bounded recursive search.
- `[?(@.active = true)]` applies a safe scalar filter.
- `.@id` selects an XML attribute.
- `.text()` selects XML text.
- `first(...)`, `all(...)`, `count(...)`, `exists(...)` specify cardinality.

JSON example

```json
{
  "users": [
    { "name": "Ana", "active": true },
    { "name": "Bruno", "active": false }
  ]
}
```

```text
.users[?(@.active = true)].name
```

Result

```text
Ana
```

Equivalent YAML example

```yaml
users:
  - name: Ana
    active: true
  - name: Bruno
    active: false
```

```text
.users[?(@.active = true)].name
```

Result

```text
Ana
```

Results use compact JSON when the query yields more than one item or uses `all(...)`.

```text
all(.users[*].name)
```

```json
["Ana", "Bruno"]
```

Absence returns `null`, `None` or `$null` in the binding. Check existence explicitly.

```text
exists(.users[?(@.active = true)].name)
```

```text
true
```

XML example

```xml
<catalog xmlns:x="urn:test">
  <book id="b1"><title>Ana</title></book>
  <x:book id="b2">Bruno</x:book>
</catalog>
```

```text
first(.book.@id)
.book.title.text()
.["{urn:test}book"].text()
```

Results

```text
b1
Ana
Bruno
```

Using a URL or API preserves the source expression.

```text
${"http://127.0.0.1:3000/users"}.users[?(@.active = true)].name
${"http://127.0.0.1:3000/users"; {"query":{"page":1}}}all(.users[*].name)
```

In tests, a deterministic local server simulates the remote API. External endpoints are confined to the `test:real` profile.

Profile v3 limits queries to 2,048 characters, 64 steps, 32 levels of recursion, 10,000 visited nodes, 1,024 results, 32 filters and 512 characters per literal. It rejects negative indices, slices, field unions, sorting, transformational projections, `.find()`, arbitrary XPath, HTML and XML containing `DOCTYPE`.

## Text selectors and projection

Profile v4 keeps the structural operators and adds substring, token, regular expression and member name searches. Use `token` to find a whole class and `literal` to also find a substring within another word.

```js
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';

const data = { items: [{ id: 1, classe: "botao lume" }, { id: 2, classe: "vagalume" }] };
resolveDslData(data, 'all(.items[?(token(@.classe,"lume"))].id)'); // "[1]"
resolveDslData(data, 'all(.items[?(literal(@.classe,"lume"))].id)'); // "[1,2]"
```

The filter selects the item. The `.id` step returns its property. To get the name or value of each positive match, use `->name` or `->value`. See the [guide with queries and results](../../../docs/components/resolve-data.md) and the [v4 grammar](rcf/seletores-textuais.md).

## Current PowerShell usage

Import

```powershell
. ./src/ps/dsl.ps1
$value = resolveParserExpression '${"https://api.github.com"}.current_user_url'
```

Direct execution

```powershell
pwsh -File ./src/ps/dsl.ps1 '${"https://api.github.com"}.current_user_url'
```

The `DSL_INPUT` environment variable can also supply input when no argument is present. Resolution is synchronous and returns text or `$null`. The optional callback receives a message and type.

```powershell
$callback = { param($message, $type) Write-Host "[$type] $message" }
resolveParserExpression '${"https://api.github.com"}.current_user_url' @{} $callback
```

All languages share the canonical names `hasParserExpression(source)`, `resolveDslData(data, path, callback?)` and `resolveParserExpression(source, options?, callback?)`. Historical PowerShell and Python snake_case names remain compatible aliases.

Network examples depend on the remote service. Keep using the [offline conformance vectors](../../../tests/conformance) for verification.

## Planned synchronous and asynchronous modes

The synchronous contract will remain canonical for parsing and navigating available data. Browsers will need no synchronous fetch. An asynchronous facade will retrieve data and reuse the synchronous core. This separation will support direct use, `Promise`, cancellation and workers while keeping synchronous clients synchronous.

## Planned architecture

- Language- and environment-independent core
- Idiomatic bindings for each language
- Separate adapters for browsers, workers, Node.js and servers
- Optional typed hooks
- Public contract in a schema-validated manifest
- Shared vectors for comparing results and failures
- Builds only for verified consumers

Syntax and semantics are canonical. No programming language takes priority. TypeScript will provide an optionally importable implementation and the source for transpiling JavaScript artifacts in this family. Importing the browser core will require no Node.js, DOM, bundler or external service. The package will offer executable JavaScript, types and TypeScript source through an explicit subpath.

## Distribution

Implemented channels include Git, Git submodules, a buildable npm package, ESM imports, explicit TypeScript and a JavaScript file for clients/CDNs. The submodule checkout can use any path. Implementations are independent of the folder name and current directory.

Artifacts include ESM and CommonJS for core, browser, worker and server, declarations, source maps and optimized client-side JavaScript. Development builds also produce browser IIFE scripts. UMD remains excluded.

## Demo, site and examples

To use the [local demo](../../../demo/offline/index.html), run `npm run build:dslens` and then `npm run site:preview -- --offline` from the repository root. Open the address printed in the terminal. The preview listens on `127.0.0.1` and serves only the demo, its data sources and the required library files. Restart the preview after changing those files.

On startup, the ESM plugin queries the local JSON file for active users. The [demo/shared/demo-core.js](../../../demo/shared/demo-core.js) catalog also supplies the site built by `npm run site:build`. On that site, use `demos/json.html` to edit a selector or `demos/github.html` to look up the license.

In `demos/head.html`, press Enter with `.status` to check the HTTP status of `users.json`. Use `.headers.["content-type"]` to read the content type. The plugin sends HEAD. If the server returns 405, the plugin displays that status without retrying with GET. In the local demo, select **Status HTTP com HEAD**.

- `live` queries `https://api.github.com/repos/Lexenora/DSLens` only after a visitor takes action. Opening the old license link does not start a request.
- `offline` uses versioned data in [demo/offline/fixtures](../../../demo/offline/fixtures). The plugin reads `users.json` and `catalog.xml` over local HTTP. Use `.book.title.text()` to read the title and `.book.@id` to look up the attribute.
- `documental` explains the browser's YAML limitation without simulating a response.

Plugin queries display the source, the actual HTML and the result or diagnostic. Select another example in the local demo to cancel a pending query.

On the site, open **Diagnóstico e HTML enviado ao plugin** to inspect the state or code returned by the plugin and the query markup. Close the panel to see only the result. Opening or closing the panel does not repeat the query.

Before running `npm test` or building the site, install the SCSS compiler with `npm ci --prefix site --ignore-scripts --no-audit --no-fund` from the repository root. Repeat after changes to `site/package-lock.json`.

Generate the public site in `site/dist` with these commands.

```bash
npm run site:build
npm run site:preview
```

Content and Pages publishing uses the `publish` namespace. The `release` namespace is reserved for releases.

```bash
npm run publish:check
npm run publish:build
npm run publish:dry-run
npm run publish:verify
npm run publish:pages
```

`npm run publish` runs the complete Pages workflow. `npm run site:publish` remains a temporary alias for `publish:pages` without triggering a release. The custom [Pages](../../../.github/workflows/pages.yml) workflow runs manually via `workflow_dispatch`. A `push` does not publish the site. Local publishing checks `GH_TOKEN`/`GITHUB_TOKEN` first, then the HTTPS token in the local Git credential helper, then an authenticated GitHub CLI (`gh auth login`). Git SSH authentication does not expose an API token for `workflow_dispatch`.

## Releases, packages and publishing

Safe local commands

```bash
npm run release:check
npm run release:prepare
npm run release:build
npm run release:pack
npm run release:test
npm run release:dry-run
npm run release:verify
npm run npm:verify
```

`release:dry-run` validates the branch, manifests, build, site, distribution map, tarball and tests without creating a tag, release, npm package or Pages deployment. Software releases use `release` and content/Pages publishing uses `publish`. Everyday commands such as `build`, `test`, `prepare`, `site:build` and opening the demo publish nothing.

## Contracts and manifests

- [Global RCF](RCF.md) covers semantics, invariants, compatibility and decisions.
- [PowerShell](rcf/powershell.md) documents the historical binding and known differences.
- [Python](rcf/python.md) covers runtime, distribution and convergence with the shared contract.
- [TypeScript/JavaScript](rcf/typescript-javascript.md) covers browsers, workers, Node.js and npm.
- See the [browser plugin](rcf/browser-plugin.md) and [plugin manifest](../../../manifests/plugin.json) to check the experimental contract.
- [Distribution](rcf/distribution.md) covers artifacts, paths and publishing.
- The [manifest schema](../../../schemas/dslens-manifest.schema.json) describes the public machine-readable format.
- [Work in progress](../../../handoff.md) is a generated view of the canonical operational record.

The [public manifest](../../../manifests/dslens.json) identifies environment profiles and query limits. Validation checks the profiles and the copy shipped in the package. For raw YAML, Python uses PyYAML and PowerShell uses `ConvertFrom-Yaml`. Both are optional. JavaScript accepts preloaded maps and sequences.

## Compatibility and security

The core prohibits HTML, scraping, `eval`, arbitrary execution, heuristics and remote mutations. The source facade supports GET, POST and HEAD metadata queries depending on the environment. Expected failures return absence and safe telemetry. Diagnostics must never expose secrets.

Parity is required for results, errors, normalization, ordering, defaults, synchronous behavior and side effects. The RCF defines the authoritative syntax and semantics. No single implementation is sufficient evidence.

## Development and contributions

Before changing behavior, read [AGENTS.md](../../../AGENTS.md), [RCF.md](RCF.md) and the relevant sub-RCF. Public changes must keep the contract, implementation, manifest, documentation and tests in sync. New features require shared vectors and must avoid heuristics and silent differences between languages.

The canonical operational record maintains the convergence and implementation tasks (FTs) that govern incremental work.

When adding, changing or removing README or RCF content, update PT-BR, EN-US and ES together, including the modules in `docs/rcf`. Translations live in `docs/i18n`. Check meaning, requirements and exceptions across all editions before recording review with `npm run docs:check -- --reviewed`. Run `npm run build:dslens` to refresh the package READMEs and `npm run docs:check` to verify the set. The portal opens these documents in English by default.

## Testing and continuous integration

`npm test` is the single entry point for type checking, builds, unit tests, cross-language conformance, schemas, budgets and end-to-end tests. The deterministic profile uses mocks and generated local fixtures. `npm run test:real` adds a live public API without making it a CI requirement.

To check the minimal browser example, run `npm run build:dslens` and `node scripts/test/serve-browser.mjs` at the repository root. Open `http://127.0.0.1:4173/` and check for `PASS`. The server loads the page and its two modules at startup. Stop it with Ctrl+C and restart it after rebuilding. This example checks one local query. Run `npm test` for the test suite.

To run the React and Preact examples in Chrome, run `npm ci --ignore-scripts --no-audit --no-fund` in `tests/conformance/frameworks`. In the root directory, set `DSLENS_BROWSER_EXECUTABLE` to the Chrome path and set `DSLENS_FRAMEWORKS=1` before running `npm test`. Example dependencies stay outside the DSLens package.

To measure JSON, XML and HEAD queries, run `npm run site:build`, set `DSLENS_BROWSER_EXECUTABLE` to the Chrome path and run `node tests/conformance/query-performance.mjs` from the root directory. The test uses local data without caching. At 320 and 390 pixels, it simulates 2G with 800 ms latency, 150 kbit/s down, 50 kbit/s up and a 4× CPU slowdown. At 1280 pixels, it applies no throttling. Each measurement reports bytes transferred, time to first result and query duration in milliseconds, JavaScript heap usage in bytes and estimated CPU time for Chrome processes still running. Compare samples with the same data, hardware and profile. The test also checks focus, keyboard navigation, page width and recovery after a network failure.

On the `pipeline` page, `firstState` indicates that the transformation is unavailable. The initial timing ends when the plugin preserves the original text and reports the diagnostic. After simulating a network failure, the test selects “Sem transformação” (no transformation) with the keyboard and records the direct query duration in `directMs`.

Before the first stage, the `RUN` line records the ID, UTC time, Git revision, initial working tree state and requested browser and API profiles. `tree=dirty` indicates local changes and `tree=unknown` means the revision or state could not be confirmed. To associate a run with a commit, check `tree=clean`, the revision and the `RESULT` from that run. The header does not establish success or include the Rust CI matrix.

On the site, choose **Ler um registro de testes** to open `suite.html`. Paste the uncolored output of `npm test` from `RUN` through `RESULT`. If the end is missing, the viewer lists available stages and marks the record as incomplete. The browser processes the text locally. This page does not start the suite, authenticate the record or verify Rust profiles.

In the matrix, select **Comparar a revisão** to open the viewer with the selected SHA. Paste the block from `RUN` through `RESULT`, either without prefixes or with the UTC timestamp from the raw GitHub Actions log on every line. The viewer compares the SHA and flags local changes. A match does not identify the attempt or authenticate the record.

On `ci.html`, choose **Consultar GitHub** to see the latest Tests run on `dev`. Each request uses the public GitHub API without credentials. Check the revision and attempt. A rerun may include only some profiles. The page shows workflow steps and does not start tests.

To follow a specific run, enter the number after `/runs/` in the GitHub URL and the attempt (initially 1). Leaving both fields empty selects the latest run. The page keeps the attempt and revision until you change the selection. Optional tracking refreshes every 75 seconds, up to 20 times, and stops on completion or error. Cancelling a query leaves the tests running. To start a run with write access, open Tests on GitHub, check for existing manual runs and use **Run workflow** on `dev`. Manual runs and pushes use separate queues per ref. A new push can cancel tests for the previous push. A new manual run can replace a pending manual run.

**Local Tests operator.** From the repository root, with dependencies installed and GitHub CLI authenticated with write access, run `npm run test:operator`. Open the private address from the terminal within five minutes. Keep the link private. Check the remote SHA of `dev` and select **Executar suíte no GitHub**. Each session allows one dispatch. If the queue is busy, the revision changes or confirmation is missing, check the run history on GitHub before starting another session.

Once confirmed, open the operator’s public link to follow the same attempt in `ci.html`. The panel receives only the run number, attempt and expected revision. Select **Consultar GitHub** to verify the revision and load the results. Use **Limpar seleção** to follow another run.

Select **Atualizar progresso** to check the first attempt. Once all four Node profiles finish, select **Consultar etapas** to see durations, exit codes and failure causes for `npm test`. You can make up to three requests through GitHub CLI. For completed Rust profiles, check the Cargo test cases and the status of each integration step. An interrupted run may show partial results. SKIP means the step did not run. Open the profile on GitHub for the full log. The local server stops listening after 35 minutes. Stopping it with Ctrl+C leaves the tests running.

The panel shows package installation separately. Check the Node, browser and worker results and the package identifier. When refreshing, check whether the panel still shows logs from the previous request.

The **Tests on dev** badge tracks the development branch workflow. The runner shows `START` at the start of each stage and `PASS` or `FAIL` at the end. The `profile` field identifies the test environment and `durationMs` measures elapsed milliseconds. On failure, `cause` identifies the cause without reproducing raw subprocess output. `RESULT` reports the number of stages passed and the exit code. The first failure takes precedence in nested stages.

Local terminal output is compact, readable and colored when supported. CI disables colors and keeps a stable structure for automation and agents. The test workflow runs on runtime or configuration changes, accepts manual triggers and skips documentation-only commits.

## License and authorship

[Mozilla Public License 2.0](../../../LICENSE). The primary author is [JeanCarloEM](https://jeancarloem.com). See the [Lexenora/DSLens](https://github.com/Lexenora/DSLens) repository.
