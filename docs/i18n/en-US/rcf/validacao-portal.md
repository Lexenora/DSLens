# Integrated validation, site and portal for DSLens

[Português (Brasil)](../../../rcf/validacao-portal.md) · **English (US)** · [Español](../../es/rcf/validacao-portal.md)

## Test suite and data

The test catalog MUST map public inputs, formats and profiles to stable cases with expected output or error. Implementations share vectors for equivalent contracts while retaining environment-specific cases. The npm test command and workflow run the deterministic suite and propagate its exit code. Live networking is opt-in with identifiable diagnostics for external failures. Every functional fix gets a regression case. The README badge links to a verifiable workflow run and identifies the branch represented. [PENDENTE-CODIGO]

The repository MUST version verifiable samples of real public data with permission to use, origin, URL, retrieval date, license, purpose, transformation and version or digest. Select varied sources, structures, volumes and relevant edge cases for JSON, XML and YAML where supported. Remove sensitive information and keep offline fixtures immutable during execution. Simulated transport test data must be separately identifiable. [PENDENTE-CODIGO]

The local simulator MUST provide controlled responses for success, format and HTTP errors, empty/partial content, unavailability, inconsistency, duplication and reordering. Test delays, deadlines, cancellation, rate limits, responses with and without bodies and recovery policies with a controlled clock or synchronization. Distinguish product failure, missing environmental prerequisites and source unavailability. Record case ID, profile, result, duration and sanitized cause locally and in CI. Measure CPU, memory, bytes and time before and after optimization on the same data revision and execution profile. [PENDENTE-CODIGO]

## Site and portal

The site MUST integrate TypeScript, TSX, SCSS and HTML within the site root, with static artifacts for GitHub Pages and a dedicated demo component. Use the distributed product, subpath-compatible relative links, keyboard navigation, visible focus, responsive layout and on-demand loading of heavy resources. Identify authorship, repository, demo access and the unversioned portal entry. A single download link points to releases when a real download destination exists. [PENDENTE-CODIGO]

The portal MUST combine the inherited documentation generator with actual usage Markdown, technical documentation, RCF index and modules and relevant native reference. Each page identifies its source revision. The unversioned entry opens latest. An accessible selector offers the ten most recent distinct states or all if fewer. RCF-only changes count. Releases with identical content share a state without duplicate options. Each release has its own ZIP containing only corresponding documentation and RCF. Without releases, use verified main or master. Never offer that branch as an extra version when releases exist. Check history with real revisions, repeated states, ten or more states, links and ZIP. [PENDENTE-CODIGO]

## Demo, publishing and acceptance

The demo MUST use the real library on the same domain, the demo contract in distribution.md and, on relevant documentation pages, the plugin and provenance defined in browser-plugin.md. Provide a prompt with real execution, output limited to results or diagnostics, identifiable sources and clear loading, error and cancellation states. Follow the site's visual identity. Never execute host language, shell commands or page input as code. [PENDENTE-CODIGO]

Running the suite MUST launch a revision-identified run on the official isolated runner and display actual progress, output, failures and terminal status per case. Cases specific to PowerShell, Python, Rust or an OS require those environments. A static page without a connected runner reports execution unavailable and may show prior evidence with date and revision. This does not meet full execution acceptance. The protocol accepts only the fixed suite command with validated input, minimal permissions, time and concurrency limits. No service credentials may appear in bundles or output. Visitors must have no access to arbitrary workflow execution or publishing powers. [PENDENTE-CODIGO]

Official publish and release hooks MUST validate dependencies appropriate to the revision and event, generate portal and artifacts from pinned sources and reject incomplete, inconsistent or mixed-version sets. Pages remains manual. Reruns reuse identifiers and avoid duplicating states or assets. Exercise zero releases, repeats, partial failures, recovery and verification of the served site. Public acceptance requires checking URLs and assets after authorized publication. [PENDENTE-CODIGO]

Performance validation MUST record environment, hardware or reproducible CPU throttling, network profile with declared bandwidth and latency including a 2G equivalent, transferred volume, first use and query time. Confirm responsiveness, focus, navigation and failure recovery under constraints, compare metrics with baseline and prevent optimization from reducing coverage, correctness or accessibility. [PENDENTE-CODIGO]
