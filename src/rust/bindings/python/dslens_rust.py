# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Cliente síncrono Python 3.11+ para a CLI Rust e a biblioteca C ABI 1.

Instale copiando este arquivo para o diretório de módulos do aplicativo.
Use artefatos da versão indicada por VERSION de um diretório confiável sem links, em x86_64
ou aarch64. Formatos candidatos: PE64 no Windows, ELF64 no Linux (biblioteca
.so) e Mach-O 64 no macOS. Informe caminhos absolutos e os hashes SHA-256
hexadecimais minúsculos da origem verificada, nunca os derive do download
a validar. Nenhuma busca automática no PATH. Exemplo com artefatos locais:

    from dslens_rust import Artifact, DSLens
    from pathlib import Path

    def exemplo(caminho_lib, hash_lib, caminho_cli, hash_cli):
        lib = Artifact(Path(caminho_lib), hash_lib)
        exe = Artifact(Path(caminho_cli), hash_cli)
        for cliente in (DSLens(library=lib), DSLens(cli=exe)):
            assert cliente.resolveDslData({"name": "DSLens"}, ".name") == "DSLens"
            assert cliente.execute("resolveDslData", [{}, "[x]"])["error"]["code"] == "INVALID_PATH"

Com DSLens(library=lib, cli=exe), forneça somente builds de capacidades
equivalentes. O módulo testa a versão com uma expressão sem rede. A chamada
ctypes ocorre em um processo Python isolado para conter falhas nativas e
permitir encerramento no prazo total de até 30 s. Um timeout pode ocorrer
após o servidor receber o pedido. Não repita a operação automaticamente.
As tentativas aparecem em metadata.attempts. Entrada até 1 MiB e envelope
aceito até 16 MiB. O perfil HTTP requer allowedOrigin e, para POST, allowPost.
"""

import ctypes as c
import hashlib
import json
import platform
import struct
import subprocess
import sys
import time
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

__all__ = ["Artifact", "DSLens"]
VERSION = "0.0.5"
ABI = 1
_LIMIT = 1 << 20
_OUTPUT = 16 << 20
_PROBE = b'{"operation":"hasParserExpression","args":["plain"]}'
_UNAVAILABLE = 73


@dataclass(frozen=True)
class Artifact:
    """Caminho absoluto e digest confiável de um artefato da versão deste módulo."""

    path: Path
    sha256: str

    def checked(self, library):
        """Valida integridade, plataforma, arquitetura e tipo antes de abrir o binário."""
        path = Path(self.path)
        if not path.is_absolute() or path.resolve(strict=True) != path or not path.is_file():
            raise ValueError("path")
        cpu = platform.machine().lower()
        cpu = {"amd64": "x86_64", "arm64": "aarch64"}.get(cpu, cpu)
        if c.sizeof(c.c_void_p) != 8 or cpu not in ("x86_64", "aarch64"):
            raise ValueError("architecture")
        arm = cpu == "aarch64"
        with path.open("rb") as source:
            head = source.read(4096)
            source.seek(0)
            if hashlib.file_digest(source, "sha256").hexdigest() != self.sha256:
                raise ValueError("digest")
        if sys.platform == "win32":
            offset, = struct.unpack_from("<I", head, 60)
            machine, = struct.unpack_from("<H", head, offset + 4)
            flags, magic = struct.unpack_from("<HH", head, offset + 22)
            valid = (head[:2] == b"MZ" and head[offset:offset + 4] == b"PE\0\0"
                     and machine == (0xAA64 if arm else 0x8664) and magic == 0x20B
                     and bool(flags & 0x2000) == library)
        elif sys.platform == "linux":
            kind, machine = struct.unpack_from("<HH", head, 16)
            valid = (head[:6] == b"\x7fELF\x02\x01" and machine == (183 if arm else 62)
                     and kind in ((3,) if library else (2, 3))
                     and path.name.endswith(".so") == library)
        elif sys.platform == "darwin":
            magic, machine, _, kind = struct.unpack_from("<IIII", head)
            valid = (magic == 0xFEEDFACF and machine == (0x100000C if arm else 0x1000007)
                     and kind == (6 if library else 2))
        else:
            valid = False
        if not valid:
            raise ValueError("format")
        return str(path)


class _Buffer(c.Structure):
    """Descritor C com comprimento em bytes."""

    _fields_ = [("data", c.c_void_p), ("length", c.c_size_t)]


def _decode(status, raw):
    """Exige um único envelope compatível com o status e a versão fixada."""
    if status not in (0, 1, 2) or len(raw) > _OUTPUT:
        raise ValueError("status")
    result = json.loads(raw.decode("utf8"))
    meta = result["metadata"]
    error, value = result["error"], result["value"]
    if (meta["implementation"] != "rust" or meta["version"] != VERSION
            or type(meta["network"]) is not bool or result["ok"] is not (status == 0)
            or (value is not None and not isinstance(value, str))
            or (status == 0 and error is not None)
            or (status != 0 and (value is not None or not isinstance(error, dict)
                or not all(isinstance(error[k], str) for k in ("code", "stage", "message"))))):
        raise ValueError("envelope")
    return result


def _open_library(path):
    """Carrega os símbolos da ABI 1 e mantém a biblioteca viva durante a chamada."""
    lib = c.CDLL(path)
    lib.dslens_abi_version.argtypes = []
    lib.dslens_abi_version.restype = c.c_uint32
    if lib.dslens_abi_version() != ABI:
        raise ValueError("abi")
    lib.dslens_execute_v1.argtypes = [c.c_char_p, c.c_size_t, c.POINTER(_Buffer)]
    lib.dslens_execute_v1.restype = c.c_int32
    lib.dslens_free_v1.argtypes = [c.POINTER(_Buffer)]
    lib.dslens_free_v1.restype = None
    return lib


def _call(lib, data):
    """Copia a resposta com tamanho explícito e libera uma vez no mesmo alocador."""
    buf = _Buffer()
    status = lib.dslens_execute_v1(data, len(data), c.byref(buf))
    try:
        if not buf.data or not 0 < buf.length <= _OUTPUT:
            raise ValueError("buffer")
        return status, c.string_at(buf.data, buf.length)
    finally:
        lib.dslens_free_v1(c.byref(buf))


def _helper(artifact):
    """Somente a fase sem efeitos pode sinalizar indisponibilidade ao processo pai."""
    try:
        lib = _open_library(artifact.checked(True))
        if _decode(*_call(lib, _PROBE))["value"] != "false":
            raise ValueError("probe")
    except Exception:
        sys.stdout.buffer.write(b"preflight-unavailable")
        return _UNAVAILABLE
    data = sys.stdin.buffer.read(_LIMIT + 1)
    if len(data) > _LIMIT:
        return 1
    status, body = _call(lib, data)
    sys.stdout.buffer.write(body)
    return status if status in (0, 1, 2) else 1


def _run(command, data, deadline):
    """Compartilha o prazo entre sondagem e operação e recolhe o filho ao expirar."""
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError
    child = subprocess.run(command, input=data, stdout=subprocess.PIPE,
                           stderr=subprocess.DEVNULL, timeout=remaining)
    return child.returncode, child.stdout


def _failure(code, attempts):
    """Produz falha local sem incluir caminhos, dados de entrada ou stderr."""
    return dict(ok=False, value=None, metadata=dict(attempts=attempts),
                error=dict(code=code, stage="binding", message="Falha no adaptador Rust."))


def _notify(callback, message, severity):
    """Isola erros do observador."""
    if callback is not None:
        try:
            callback(message, severity)
        except Exception:
            pass


@dataclass(frozen=True)
class DSLens:
    """A presença dos dois artefatos habilita fallback antes do início do pedido."""

    library: Artifact | None = None
    cli: Artifact | None = None
    timeout_ms: int = 30000

    def execute(self, operation, args, *, format="json"):
        """Devolve o envelope com a sequência de tentativas, sem repetir a operação."""
        attempts = []
        if type(self.timeout_ms) is not int or not 1 <= self.timeout_ms <= 30000:
            return _failure("INVALID_EXPRESSION", attempts)
        deadline = time.monotonic() + self.timeout_ms / 1000
        try:
            data = json.dumps(dict(operation=operation, args=args, format=format),
                              ensure_ascii=False, allow_nan=False).encode("utf8")
            if len(data) > _LIMIT:
                return _failure("INVALID_EXPRESSION", attempts)
        except (TypeError, ValueError, RecursionError):
            return _failure("INVALID_EXPRESSION", attempts)
        for mode, artifact in (("library", self.library), ("cli", self.cli)):
            if artifact is None:
                continue
            attempt = dict(mode=mode, stage="artifact")
            attempts.append(attempt)
            try:
                path = artifact.checked(mode == "library")
                attempt["stage"] = "probe"
                if mode == "library":
                    command = [sys.executable, "-I", "-B", str(Path(__file__).resolve()),
                               "--abi", path, artifact.sha256]
                else:
                    command = [path]
                    if _decode(*_run(command, _PROBE, deadline))["value"] != "false":
                        continue
            except (TimeoutError, subprocess.TimeoutExpired):
                return _failure("TIMEOUT", attempts)
            except (OSError, ValueError, TypeError, KeyError, AttributeError, struct.error, RuntimeError):
                continue
            try:
                attempt["stage"] = "execute"
                status, body = _run(command, data, deadline)
                if mode == "library" and status == _UNAVAILABLE and body == b"preflight-unavailable":
                    attempt["stage"] = "probe"
                    continue
                result = _decode(status, body)
                result["metadata"]["attempts"] = attempts
                return result
            except (TimeoutError, subprocess.TimeoutExpired):
                return _failure("TIMEOUT", attempts)
            except (OSError, ValueError, TypeError, KeyError, RuntimeError):
                return _failure("INTERNAL_FAILURE", attempts)
        return _failure("UNSUPPORTED_CAPABILITY", attempts)

    def hasParserExpression(self, source):
        """Detecta expressões sem obter a fonte."""
        return self.execute("hasParserExpression", [source])["value"] == "true"

    def _resolve(self, operation, args, callback, format="json"):
        """Mantém o callback no processo chamador."""
        if callback is not None and not callable(callback):
            return None
        result = self.execute(operation, args, format=format)
        if "warning" in result["metadata"]:
            _notify(callback, result["metadata"]["warning"], "warning")
        if not result["ok"]:
            _notify(callback, result["error"]["code"], "error")
        return result["value"]

    def resolveDslData(self, data, path, callback=None, *, format="json"):
        """Seleciona sobre dados locais ou XML explícito."""
        return self._resolve("resolveDslData", [data, path], callback, format)

    def resolveParserExpression(self, source, options=None, callback=None):
        """Resolve a fonte com permissões de rede explícitas do perfil HTTP."""
        if options is not None and not isinstance(options, Mapping):
            return None
        return self._resolve("resolveParserExpression",
                             [source, dict(options) if options is not None else {}], callback)


if __name__ == "__main__" and len(sys.argv) == 4 and sys.argv[1] == "--abi":
    raise SystemExit(_helper(Artifact(Path(sys.argv[2]), sys.argv[3])))
