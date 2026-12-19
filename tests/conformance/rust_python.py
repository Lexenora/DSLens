# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Contrato do consumidor Python nos dois modos e isolamento dos efeitos."""

import hashlib
import json
import os
import subprocess
import sys
import time
import tomllib
from dataclasses import replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch

ROOT = Path.cwd().resolve()
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src/rust/bindings/python"))
import dslens_rust as rust


def artifact(name):
    """Usa o build local do teste como fonte dos hashes desta execução."""
    folder = Path(os.environ["CARGO_TARGET_DIR"]) / ("release" if sys.argv[1:] == ["--release"] else "debug")
    assert folder.is_absolute() and folder.resolve() == folder and folder.is_relative_to(ROOT / ".runtime")
    path = folder / name
    with path.open("rb") as stream:
        return rust.Artifact(path, hashlib.file_digest(stream, "sha256").hexdigest())


def broken_callback(*args):
    """Simula um observador defeituoso."""
    raise RuntimeError("privado")


def vectors(client):
    """Reutiliza os resultados de detecção, JSON e XML."""
    data = ROOT / "tests/conformance"
    vectors = json.loads((data / "v1.json").read_bytes())
    for case in vectors["detection"]:
        assert client.hasParserExpression(case["input"]) is case["expected"]
    for case in vectors["cases"]:
        assert client.resolveDslData(vectors["data"], case["path"]) == case["expected"], case["id"]
    xml = json.loads((data / "selectors-v4-xml.json").read_bytes())
    case = xml["cases"][0]
    assert client.resolveDslData(xml["xml"], case["path"], format="xml") == case["expected"]
    assert client.resolveDslData({"name": "DSLens"}, ".name") == "DSLens"
    assert client.execute("resolveDslData", [{}, "[x]"])["error"]["code"] == "INVALID_PATH"
    assert client.resolveParserExpression("ação \U0001f30d") == "ação \U0001f30d"
    assert client.resolveDslData({"a": "x\u0000y"}, ".a") == "x\u0000y"
    observed = []
    assert client.resolveDslData({}, "[x]", lambda *a: observed.append(a)) is None
    assert observed == [("INVALID_PATH", "error")]
    assert client.resolveDslData({}, "[x]", broken_callback) is None
    assert client.resolveParserExpression("texto", [], None) is None
    for bad in (float("nan"), object(), "a" * (1 << 20), "\ud800"):
        result = client.execute("resolveDslData", [bad, ".a"])
        assert result["error"]["code"] == "INVALID_EXPRESSION" and not result["metadata"]["attempts"]


def failures(lib, cli):
    """Distingue falhas recuperáveis de falhas após iniciar uma operação."""
    query = ["resolveDslData", [{"a": "valor"}, ".a"]]
    invalid = replace(lib, sha256="0" * 64)
    for bad in [invalid, replace(lib, path=Path("relative")), cli]:
        reply = rust.DSLens(bad, cli).execute(*query)
        assert reply["value"] == "valor"
        assert reply["metadata"]["attempts"] == [dict(mode="library", stage="artifact"),
                                                 dict(mode="cli", stage="execute")]
    reply = rust.DSLens(invalid, replace(cli, sha256="0" * 64)).execute(*query)
    assert reply["error"]["code"] == "UNSUPPORTED_CAPABILITY"
    assert len(reply["metadata"]["attempts"]) == 2 and "valor" not in json.dumps(reply)
    client = rust.DSLens(lib, cli)
    for outcome in [(0, b"{}"), (73, b""), (1, b"private"), (-1, b""),
                    subprocess.TimeoutExpired(["private"], 1), OSError("private")]:
        with patch.object(rust, "_run", side_effect=[outcome]) as call:
            result = client.execute(*query)
            assert not result["ok"] and call.call_count == 1 and "private" not in json.dumps(result)
    with patch.object(rust, "_open_library", side_effect=OSError("private")):
        with patch.object(rust.sys, "stdout") as out:
            assert rust._helper(lib) == 73
            out.buffer.write.assert_called_once_with(b"preflight-unavailable")
    run = rust._run
    with patch.object(rust, "_run", side_effect=lambda cmd, data, end:
                      (73, b"preflight-unavailable") if "--abi" in cmd else run(cmd, data, end)):
        reply = client.execute(*query)
        assert reply["value"] == "valor" and reply["metadata"]["attempts"][0]["stage"] == "probe"


class Server(BaseHTTPRequestHandler):
    """Conta cada POST antes de responder, interromper a conexão ou atrasar."""

    def log_message(self, *args):
        """Evita registrar conteúdo da requisição."""

    def do_POST(self):
        """Consome o corpo antes da falha simulada."""
        self.rfile.read(int(self.headers.get("Content-Length", "0")))
        self.server.seen.append(self.path)
        if self.path == "/drop":
            return
        if self.path == "/slow":
            time.sleep(4)
            return
        body = b'{"key":"ok"}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def loopback(client):
    """Verifica prazo total do consumidor e ausência de repetição de POST."""
    with ThreadingHTTPServer(("127.0.0.1", 0), Server) as server:
        server.seen = []
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            origin = f"http://127.0.0.1:{server.server_port}"
            opts = dict(allowedOrigin=origin, allowPost=True, timeoutMs=10000)
            for route in ["/ok", "/drop", "/slow"]:
                text = "$" + '{"' + origin + route + '";request={"method":"POST"}}.key'
                current = replace(client, timeout_ms=2000) if route == "/slow" else client
                reply = current.execute("resolveParserExpression", [text, opts])
                if route == "/ok":
                    assert reply["value"] == "ok", reply
                else:
                    code = "TIMEOUT" if route == "/slow" else "FETCH_FAILED"
                    assert reply["error"]["code"] == code, reply
                    if route == "/slow":
                        assert reply["error"]["stage"] == "binding"
                assert len(reply["metadata"]["attempts"]) == 1
            assert server.seen == ["/ok", "/drop", "/slow"], server.seen
        finally:
            server.shutdown()
            thread.join()


def main():
    """Executa no target nativo da matriz."""
    if not __debug__:
        raise RuntimeError("Requer asserções ativas")
    manifest = tomllib.loads((ROOT / "src/rust/Cargo.toml").read_text("utf8"))
    assert rust.VERSION == manifest["package"]["version"] and rust.ABI == 1
    lib = artifact({"win32": "dslens.dll", "linux": "libdslens.so", "darwin": "libdslens.dylib"}[sys.platform])
    cli = artifact("dslens-cli.exe" if sys.platform == "win32" else "dslens-cli")
    vectors(rust.DSLens(library=lib))
    vectors(rust.DSLens(cli=cli))
    failures(lib, cli)
    loopback(rust.DSLens(lib, cli))
    loopback(rust.DSLens(cli=cli))
    print(json.dumps(dict(stage="rust-python", version=rust.VERSION, abi=rust.ABI,
                          modes=["library", "cli"], posts=6, timeouts=2)))


if __name__ == "__main__":
    main()
