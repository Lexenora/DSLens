# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Exercita os binários locais recém-compilados, sem procurar bibliotecas no PATH."""

import ctypes as c
import hashlib
import json
import os
import platform
import struct
import subprocess
import sys
import time
import tomllib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path.cwd().resolve()
VECTORS = ROOT / "tests/conformance"
VERSION = tomllib.loads((ROOT / "src/rust/Cargo.toml").read_text("utf8"))["package"]["version"]


class Buffer(c.Structure):
    """Descritor da ABI 1, liberado pela própria biblioteca."""

    _fields_ = [("data", c.c_void_p), ("length", c.c_size_t)]


def inspect_artifact(path, library):
    """Confere arquitetura, formato e tipo antes de iniciar qualquer consumidor."""
    assert path.resolve() == path and path.is_file()
    arch = {"amd64": "x86_64", "arm64": "aarch64"}.get(
        platform.machine().lower(), platform.machine().lower()
    )
    assert c.sizeof(c.c_void_p) == 8
    with path.open("rb") as stream:
        head = stream.read(4096)
        if sys.platform == "win32":
            assert head[:2] == b"MZ"
            offset = struct.unpack_from("<I", head, 60)[0]
            assert head[offset:offset + 4] == b"PE\0\0"
            cpu = struct.unpack_from("<H", head, offset + 4)[0]
            assert cpu == {"x86_64": 0x8664, "aarch64": 0xAA64}[arch]
            assert bool(head[offset + 23] & 0x20) == library
            assert struct.unpack_from("<H", head, offset + 24)[0] == 0x20B
        elif sys.platform == "linux":
            assert head[:6] == b"\x7fELF\x02\x01"
            kind, cpu = struct.unpack_from("<HH", head, 16)
            assert cpu == {"x86_64": 62, "aarch64": 183}[arch]
            assert kind == 3 if library else kind in (2, 3)
        elif sys.platform == "darwin":
            magic, cpu, _, kind = struct.unpack_from("<IIII", head)
            assert magic == 0xFEEDFACF
            assert cpu == {"x86_64": 0x1000007, "aarch64": 0x100000C}[arch]
            assert kind == (6 if library else 2)
        else:
            raise RuntimeError("Sistema fora da matriz candidata")
        stream.seek(0)
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return dict(name=path.name, arch=arch, size=path.stat().st_size, sha256=digest)


def bind(path):
    """Valida a versão da ABI e conserva a biblioteca durante as chamadas concorrentes."""
    lib = c.CDLL(str(path))
    lib.dslens_abi_version.argtypes = []
    lib.dslens_abi_version.restype = c.c_uint32
    assert lib.dslens_abi_version() == 1
    call = lib.dslens_execute_v1
    call.argtypes = [c.c_char_p, c.c_size_t, c.POINTER(Buffer)]
    call.restype = c.c_int32
    free = lib.dslens_free_v1
    free.argtypes = [c.POINTER(Buffer)]
    free.restype = None
    assert call(None, 1, c.byref(Buffer())) == -1
    assert call(None, 0, None) == -1

    def invoke(raw):
        """Copia a resposta antes da liberação e verifica o estado final do descritor."""
        buf = Buffer()
        status = call(raw, len(raw), c.byref(buf))
        try:
            assert buf.data and buf.length
            return status, c.string_at(buf.data, buf.length)
        finally:
            free(c.byref(buf))
            assert not buf.data and not buf.length

    return invoke


def cases():
    """Compartilha as respostas esperadas com os runtimes interpretados."""
    names = ["v1", "selectors-v3", "selectors-v4"]
    names.extend("selectors-v4-" + p for p in ("text", "regex", "formats", "occurrences", "xml"))
    for name in names:
        vectors = json.loads((VECTORS / (name + ".json")).read_bytes())
        fmt = "xml" if "xml" in vectors else "json"
        data = vectors["xml" if fmt == "xml" else "data"]
        for case in vectors["cases"]:
            yield name + "/" + case["id"], fmt, data, case["path"], 0, case["expected"]
        for index, path in enumerate(vectors.get("invalid", [])):
            yield f"{name}/invalid-{index}", fmt, data, path, 1, None


def main():
    """Executa a mesma entrada na CLI e na biblioteca e registra evidências locais."""
    if not __debug__:
        raise RuntimeError("A verificação exige asserções habilitadas")
    started = time.monotonic()
    target = Path(os.environ["CARGO_TARGET_DIR"])
    assert target.is_absolute() and target.resolve() == target
    assert target.is_relative_to(ROOT / ".runtime")
    folder = target / ("release" if sys.argv[1:] == ["--release"] else "debug")
    exe = folder / ("dslens-cli.exe" if sys.platform == "win32" else "dslens-cli")
    dll = folder / {"win32": "dslens.dll", "linux": "libdslens.so", "darwin": "libdslens.dylib"}[sys.platform]
    artifacts = [inspect_artifact(exe, False), inspect_artifact(dll, True)]
    invoke = bind(dll)
    expected = []
    for case, fmt, data, path, status, value in cases():
        raw = json.dumps(dict(operation="resolveDslData", format=fmt, args=[data, path])).encode()
        result = subprocess.run([exe], input=raw, capture_output=True, timeout=10)
        assert result.returncode == status and not result.stderr, case
        body = result.stdout.strip()
        reply = json.loads(body)
        assert reply["metadata"]["version"] == VERSION, case
        assert reply["metadata"]["network"] is False, case
        assert reply["ok"] == (status == 0) and reply["value"] == value, case
        if status:
            assert reply["error"]["code"] == "INVALID_PATH", case
        else:
            assert reply["error"] is None, case
        expected.append((raw, (status, body)))
    assert len(expected) >= 170
    with ThreadPoolExecutor(8) as pool:
        batch = expected * 4
        assert list(pool.map(invoke, (v[0] for v in batch))) == [v[1] for v in batch]
    assert invoke(b"\xff")[0] == 2
    assert [inspect_artifact(exe, False), inspect_artifact(dll, True)] == artifacts
    print(json.dumps(dict(stage="rust-native", version=VERSION, abi=1, os=sys.platform,
                          processes=len(expected), calls=len(batch), artifacts=artifacts,
                          durationMs=round(1000 * (time.monotonic() - started)))))


if __name__ == "__main__":
    main()
