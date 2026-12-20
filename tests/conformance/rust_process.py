# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Compila C e C++ sem a biblioteca dinâmica e testa o processo por loopback."""

import json
import os
import subprocess
import sys
import tempfile
import tomllib
from contextlib import contextmanager
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic_ns

ROOT = Path.cwd().resolve()
HERE = Path(__file__).resolve().parent
INCLUDE = HERE.parents[1] / "src/rust/include"
sys.path.insert(0, str(ROOT / "tests/conformance"))
from rust_clients import msvc
from rust_native import inspect_artifact, VERSION
from rust_python import Server


@contextmanager
def phase(name):
    """Delimita a operação em stderr sem incluir argumentos, saídas ou mensagens de erro."""
    start = monotonic_ns()
    print(f"RUST_PROCESS {name} start", file=sys.stderr, flush=True)
    status = "failed"
    try:
        yield
        status = "passed"
    except subprocess.TimeoutExpired:
        status = "timeout"
        raise
    finally:
        elapsed = (monotonic_ns() - start) // 1_000_000
        print(f"RUST_PROCESS {name} {status} durationMs={elapsed}", file=sys.stderr, flush=True)


def compile_client(folder, destination, ext, standard, env, compiler):
    """Vincula o adaptador estático sem a biblioteca de importação da DLL."""
    source = HERE / ("rust_process." + ext)
    exe = destination / ("process_" + ext + (".exe" if sys.platform == "win32" else ""))
    if sys.platform == "win32":
        libraries = ["bcrypt", "advapi32", "kernel32", "ntdll", "userenv", "ws2_32", "dbghelp",
                     "synchronization"]
        command = [compiler, "/nologo", "/W4", "/WX", "/MD", "/utf-8", "/std:" + standard,
                   "/I" + str(INCLUDE), "/Fe:" + str(exe), source, folder / "dslens_process.lib",
                   *[name + ".lib" for name in libraries]]
        if ext == "cpp":
            command.insert(1, "/EHsc")
    else:
        cc = "cc" if ext == "c" else "c++"
        libraries = (["-framework", "Security", "-framework", "CoreFoundation", "-liconv"]
                     if sys.platform == "darwin" else ["-ldl", "-lm", "-lrt", "-lutil"])
        command = [cc, "-std=" + standard, "-Wall", "-Wextra", "-Werror", "-pthread",
                   "-I", INCLUDE, source, folder / "libdslens_process.a", *libraries, "-o", exe]
    subprocess.run(command, cwd=destination, env=env, timeout=90, check=True)
    inspect_artifact(exe, False)
    return exe


def main():
    """Usa um diretório novo, sem DLL, e confere POST inclusive sob falhas."""
    if not __debug__:
        raise RuntimeError("Requer asserções ativas")
    manifest = INCLUDE.parent / "bindings/process/Cargo.toml"
    assert tomllib.loads(manifest.read_text("utf8"))["package"]["version"] == VERSION
    folder = Path(os.environ["CARGO_TARGET_DIR"]) / ("release" if sys.argv[1:] == ["--release"] else "debug")
    assert folder.is_absolute() and folder.resolve() == folder and folder.is_relative_to(ROOT / ".runtime")
    cli = folder / ("dslens-cli.exe" if sys.platform == "win32" else "dslens-cli")
    with phase("prepare"):
        info = inspect_artifact(cli, False)
        compiler, env = msvc() if sys.platform == "win32" else (None, dict(os.environ))
    with phase("workspace"), tempfile.TemporaryDirectory(dir=folder, prefix="cli-consumer-") as directory:
        destination = Path(directory)
        with phase("compile-c11"):
            c = compile_client(folder, destination, "c", "c11", env, compiler)
        with phase("compile-cpp17"):
            cpp = compile_client(folder, destination, "cpp", "c++17", env, compiler)
        with phase("run-c11"):
            subprocess.run([c, cli, info["sha256"]], cwd=destination, timeout=45, check=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), Server) as server:
            server.seen = []
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                origin = f"http://127.0.0.1:{server.server_port}"
                with phase("run-cpp17"):
                    subprocess.run([cpp, cli, info["sha256"], origin], cwd=destination, timeout=60, check=True)
                    assert server.seen == ["/ok", "/drop", "/slow"], server.seen
            finally:
                with phase("shutdown"):
                    server.shutdown()
                    worker.join()
    with phase("verify-cli"):
        assert inspect_artifact(cli, False) == info
    print(json.dumps(dict(stage="rust-process", consumers=["c11", "cpp17"], cli=info, posts=3)))


if __name__ == "__main__":
    main()
