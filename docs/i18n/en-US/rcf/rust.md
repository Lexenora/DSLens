# Rust family, CLI and ABI

[Português (Brasil)](../../../rcf/rust.md) · **English (US)** · [Español](../../es/rcf/rust.md)

## Public contract

The Rust family MUST implement the same profiles, three operations, logical types, argument positions, callbacks, text results, absence and normalized codes defined in RCF §§5–7. The core must accept structured data without networking. Source resolution, callbacks and asynchrony adapt to declared environment capabilities. Documentation demonstrates the same query, result and failure in Rust, C, C++, Python and Node. Existing implementations retain their signatures and deprecation rules. [PENDENTE-CODIGO]

The CLI MUST expose the canonical operations by name and accept one UTF-8 JSON request via stdin with operation and arguments in canonical order. Each run processes one request and returns a single §6 envelope via stdout containing ok, value, error and metadata. Detection uses boolean text in the envelope, mapped to a boolean by the public binding. Local callbacks stay in the consumer. Optional process diagnostics use stderr and are sanitized. Invalid input must yield a safe error before effects. Process exit distinguishes success (0), usage error (2) and resolution failure (1). Test and preserve actual legacy aliases and options from interpreted CLIs where applicable. [PENDENTE-CODIGO]

The library MUST use a versioned C boundary declared in a dedicated header. Requests and responses use UTF-8 bytes with explicit lengths. Callers keep the input buffer alive throughout the call and release the response buffer exactly once through the same allocator's exported function. Declare sizes, limits, validity, nullability, alignment, return codes and release behavior for empty results. No unstable Rust type, temporary memory reference or panic unwinding crosses the ABI. Document reentrancy, concurrent calls with independent buffers and caller responsibility for valid pointers. Protocol and business failures receive the same envelope in every binding when a response can be serialized. [PENDENTE-CODIGO]

Each C, C++, Python and Node consumer MUST get an independent interface, installation/loading instructions and runnable examples in library and process modes where applicable. Declare expected ABI, architecture, version and format before loading. Prefer explicitly configured, validated artifacts, followed by the distributed artifact for a compatible target. Avoid implicit searches in the current directory or untrusted PATH. Library-to-process fallback requires an eligible mode and observable equivalence and is allowed only before execution starts. Timeouts and cancellation have a finite total deadline and clean up processes and buffers. Never retry POST or an operation with uncertain effects. Exhausted failures retain cause and eligible attempts without revealing environment or data. [PENDENTE-CODIGO]

## Qualification matrix

Each candidate row MUST be tested before announcing support, recording Rust compiler, Cargo.lock, target, linker/SDK, ABI, native dependencies and runner. Acceptance includes running the CLI and consuming the library in a compatible environment, comparing success, failure and timeout against interpreted vectors, inducing a controlled binding/FFI failure and confirming version, format, architecture and integrity of both artifacts. Cross-compilation alone does not certify use. [PENDENTE-CODIGO]

| System and toolchain | Targets to qualify | Release outputs |
|---|---|---|
| Windows, MSVC and corresponding SDK | i686-pc-windows-msvc, x86_64-pc-windows-msvc, aarch64-pc-windows-msvc | .exe CLI and .dll library |
| Linux GNU, compatible linker and sysroot | i686-unknown-linux-gnu, x86_64-unknown-linux-gnu, armv7-unknown-linux-gnueabihf, aarch64-unknown-linux-gnu | extensionless CLI and .so library |
| macOS, Apple toolchain and compatible SDK | x86_64-apple-darwin, aarch64-apple-darwin | extensionless CLI and .dylib library |
| Android | evaluation conditional on verifiable consumer, NDK, minimum API, packaging method and runtime | experimental until usefulness and qualification are demonstrated |

The published matrix MUST distinguish candidate, verified, unavailable and incompatible, recording reasons and dates. x64 and amd64 identify x86_64. The architecture segment uses x86, x86_64, armv7 or aarch64 followed by a hyphen and normalized system. Never invent amd32 or infer a modern 32-bit macOS or Windows ARM32 target. Tools for each target follow the pinned toolchain catalog. [PENDENTE-CODIGO]

The release MUST distribute `dslens-<versão>-<arquitetura>-<sistema>[.<extensão>]` with the extension defined by its matrix row. An extensionless name distinguishes the Unix CLI from the library. Publish the header, bindings and metadata separately with version, full target, size and digest for each artifact. Disambiguate ABI variants for the same OS and architecture before admitting them to the same release. Use family modules under src, native conditional configuration, outputs outside source and only inherited release hooks. Final acceptance requires an authorized test release with verified downloads and consumers. [PENDENTE-CODIGO]

Candidate platforms follow the [official Rust target catalog](https://doc.rust-lang.org/rustc/platform-support.html).
