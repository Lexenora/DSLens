# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Qualifica os ativos otimizados e conserva na CI somente o conjunto testado."""

import json
import os
import platform
import posixpath
import re
import shutil
import subprocess
import sys
import sysconfig
import tempfile
import zipfile
from pathlib import Path

ROOT = Path.cwd().resolve()
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "scripts/release"))
from rust_assets import (HEADERS, SOURCES, archive, assemble, digest, distribution_version,
                         layout, verify)
from rust_native import VERSION, inspect_artifact

TESTS = ("rust_native.py", "rust_python.py", "rust_node.mjs", "rust_clients.py", "rust_process.py")


def require_native(host, expected, machine, node_arch, system, python_platform):
    """Recusa um runner, interpretador ou compilador de outro alvo."""
    arch = {"amd64": "x86_64", "arm64": "aarch64"}.get(machine.lower(), machine.lower())
    platforms = {"linux": "unknown-linux-gnu", "darwin": "apple-darwin", "win32": "pc-windows-msvc"}
    if (arch not in ("x86_64", "aarch64") or system not in platforms or
            host != f"{arch}-{platforms[system]}" or host != expected or
            node_arch != {"x86_64": "x64", "aarch64": "arm64"}[arch]):
        raise ValueError("Alvo nativo incompatível")
    if system == "win32" and python_platform != {"x64": "win-amd64", "arm64": "win-arm64"}[node_arch]:
        raise ValueError("Python para arquitetura Windows incompatível")


def identity():
    """Obtém o host da toolchain que a matriz usa e registra o ambiente de build."""
    info = subprocess.check_output(["rustc", "-vV"], text=True, timeout=15)
    fields = dict(line.split(": ", 1) for line in info.splitlines() if ": " in line)
    host = fields["host"]
    assert fields["release"] == "1.100.1"
    assert not os.environ.get("CARGO_BUILD_TARGET") or os.environ["CARGO_BUILD_TARGET"] == host
    node = subprocess.check_output(["node", "-p", "process.arch"], text=True, timeout=15).strip()
    expected = os.environ.get("DSLENS_EXPECTED_TARGET", host)
    machine, python = platform.machine(), sysconfig.get_platform()
    require_native(host, expected, machine, node, sys.platform, python)
    rejection(lambda: require_native(host, "other", machine, node, sys.platform, python))
    rejection(lambda: require_native(host, expected, machine, "ia32", sys.platform, python))
    print(json.dumps(dict(stage="rust-host", target=host, machine=machine, node=node, python=python)),
          flush=True)
    print(info, flush=True)
    subprocess.run(["cargo", "-V"], check=True, timeout=15)
    if sys.platform == "darwin":
        subprocess.run(["xcrun", "--show-sdk-version"], check=True, timeout=15)
    elif sys.platform == "linux":
        subprocess.run(["ld", "--version"], check=True, timeout=15)
    return host, fields["release"]


def rejection(task):
    """Exige recusa explícita dos casos de integridade negativa."""
    try:
        task()
    except ValueError:
        return
    raise AssertionError("Era esperada uma recusa")


def check_languages(bundle):
    """Cada edição instalada do contrato Rust deve apontar para as duas outras no ZIP."""
    pages = {"docs/rcf/rust.md", "docs/i18n/en-US/rcf/rust.md", "docs/i18n/es/rcf/rust.md"}
    if not pages.issubset(bundle.namelist()):
        raise ValueError("Contrato Rust incompleto")
    for name in sorted(pages):
        text = bundle.read(name).decode("utf8")
        menu = text.split("\n\n", 2)[1:2]
        links = re.findall(r"\[[^]]+\]\(([^)]+)\)", menu[0] if menu else "")
        targets = {posixpath.normpath(posixpath.join(posixpath.dirname(name), link)) for link in links}
        if len(links) != 2 or targets != pages - {name}:
            raise ValueError("Seletor de idioma inválido em " + name)


def install(folder, files, host):
    """Reconstitui nomes de carregamento e extrai só as entradas previstas."""
    expected = set(SOURCES) | {"src/rust/include/" + h for h in HEADERS}
    with zipfile.ZipFile(files["bindings"]) as bundle:
        check_languages(bundle)
        assert sorted(bundle.namelist()) == sorted(expected)
        for name in sorted(expected):
            body = bundle.read(name)
            assert body == (ROOT / name).read_bytes().replace(b"\r\n", b"\n")
            dest = folder / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open("xb") as stream:
                stream.write(body)
    assert files["header"].read_bytes().replace(b"\r\n", b"\n") == (
        folder / "src/rust/include/dslens.h").read_bytes()
    binary = folder / "release"
    binary.mkdir()
    for role, (_, name) in layout(VERSION, host)[1].items():
        if role in ("bindings", "header"):
            continue
        dest = binary / name
        shutil.copy(files[role], dest)
        assert digest(dest) == digest(files[role])
    for name in TESTS:
        shutil.copyfile(HERE / name, folder / "tests/conformance" / name)


def check_guide(folder, cli):
    """Confere os dois pedidos do guia instalado antes de executar a CLI sem rede."""
    guide = (folder / "docs/rust.md").read_text("utf8")
    blocks = guide.split("```json\n")[1:]
    requests = [[{"name": "DSLens"}, ".name"], [{}, "[x]"]]
    assert len(blocks) == len(requests)
    for status, (block, args) in enumerate(zip(blocks, requests, strict=True)):
        body, end, _ = block.partition("\n```")
        assert end and json.loads(body) == {"operation": "resolveDslData", "args": args}
        result = subprocess.run([cli], input=body.encode(), capture_output=True, timeout=10)
        assert result.returncode == status and not result.stderr
        reply = json.loads(result.stdout)
        assert reply["metadata"]["version"] == VERSION and reply["metadata"]["network"] is False
        assert reply["ok"] is (status == 0)
        if status:
            assert reply["value"] is None and reply["error"]["code"] == "INVALID_PATH"
        else:
            assert reply["value"] == "DSLens" and reply["error"] is None
    print(json.dumps(dict(stage="rust-guide", examples=len(requests))))


def exercise(folder):
    """Os testes resolvem os módulos e cabeçalhos a partir das cópias instaladas."""
    env = dict(os.environ, CARGO_TARGET_DIR=str(folder))
    node = shutil.which("node")
    npm = shutil.which("npm.cmd" if sys.platform == "win32" else "npm")
    assert node and npm
    subprocess.run([npm, "ci", "--offline", "--ignore-scripts", "--no-fund", "--no-audit"],
                   cwd=folder / "src/rust/bindings/node", env=env, timeout=60, check=True)
    for name in TESTS:
        command = [node] if name.endswith(".mjs") else [sys.executable, "-I", "-B"]
        subprocess.run([*command, folder / "tests/conformance" / name, "--release"],
                       env=env, timeout=240, check=True)


def check_versions(folder, host):
    """Altera cópias dos manifestos e locks, preservando a árvore e os binários."""
    for invalid in ("00.0.1", "1.02.3", "1.0.01", "\u0661.2.3", True):
        rejection(lambda: layout(invalid, host))
    assert layout("10.0.12", host)[0].startswith("dslens-10.0.12-")
    paths = ("package.json", "src/rust/Cargo.toml", "src/rust/Cargo.lock",
             "src/rust/bindings/process/Cargo.toml", "src/rust/bindings/process/Cargo.lock",
             "src/rust/bindings/node/package.json", "src/rust/bindings/node/package-lock.json")
    for name in paths:
        dest = folder / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, dest)
    py = folder / "src/rust/bindings/python/dslens_rust.py"
    node = folder / "src/rust/bindings/node/protocol.mjs"
    for dest in (py, node):
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / dest.relative_to(folder), dest)
    for dest, marker, replacement in (
        (py, f'VERSION = "{VERSION}"', f'# VERSION = "{VERSION}"'),
        (py, f'VERSION = "{VERSION}"', 'VERSION = "invalid"'),
        (py, 'ABI = 1', 'ABI = True'),
        (py, 'ABI = 1', 'ABI = 2\nABI = 1'),
        (node, f"export const version = '{VERSION}';", "export const version = 'invalid';"),
        (node, "export const version", "// export const version"),
    ):
        original = dest.read_text("utf8")
        changed = original.replace(marker, replacement)
        assert changed != original
        dest.write_text(changed, encoding="utf8")
        rejection(lambda: distribution_version(folder))
        dest.write_text(original, encoding="utf8")
    assert distribution_version(folder) == VERSION
    for name in paths:
        path = folder / name
        original = path.read_text("utf8")
        changed = original.replace('"' + VERSION + '"', '"invalid"')
        assert changed != original
        path.write_text(changed, encoding="utf8")
        rejection(lambda: distribution_version(folder))
        path.write_text(original, encoding="utf8")
    node = folder / paths[-1]
    data = json.loads(node.read_bytes())
    data["packages"][""]["version"] = False
    node.write_text(json.dumps(data), encoding="utf8")
    rejection(lambda: distribution_version(folder))
    shutil.copyfile(ROOT / paths[-1], node)
    lock = folder / "src/rust/Cargo.lock"
    with lock.open("a", encoding="utf8") as out:
        out.write(f'\n[[package]]\nname = "dslens"\nversion = "{VERSION}"\n')
    rejection(lambda: distribution_version(folder))
    shutil.copyfile(ROOT / "src/rust/Cargo.lock", lock)
    assert distribution_version(folder) == VERSION


def check_sources(report, files, host, compiler):
    """Mesmo um inventário recalculado não deve validar conteúdo distinto da fonte."""
    original = report.read_bytes()
    for role in ("header", "bindings"):
        path = files[role]
        body = path.read_bytes()
        try:
            path.write_bytes(body + b"\n")
            data = json.loads(original)
            item = next(a for a in data["artifacts"] if a["role"] == role)
            item.update(size=path.stat().st_size, sha256=digest(path))
            report.write_text(json.dumps(data), encoding="utf8")
            rejection(lambda: verify(report, VERSION, host, compiler))
        finally:
            path.write_bytes(body)
            report.write_bytes(original)
    verify(report, VERSION, host, compiler)


def check_metadata(report, version, host, compiler):
    """Recusar valores ambíguos mesmo quando o leitor padrão do JSON os considera iguais."""
    original = report.read_bytes()
    data = json.loads(original)
    compact = json.dumps(dict(reversed(data.items())))
    first, *others = data["artifacts"]

    def altered(**changes):
        return json.dumps({**data, **changes})

    def artifact(**changes):
        return altered(artifacts=[{**first, **changes}, *others])

    try:
        report.write_text(compact, encoding="utf8")
        verify(report, version, host, compiler)
        for invalid in (
            "null", "[]", altered(abi=True), altered(abi=1.0), altered(extra=0),
            altered(locks={}), altered(artifacts=None), altered(artifacts=[None, *others]),
            json.dumps({key: value for key, value in data.items() if key != "version"}),
            altered(artifacts=[{k: v for k, v in first.items() if k != "role"}, *others]),
            altered(artifacts=others), altered(artifacts=list(reversed(data["artifacts"]))),
            artifact(sha256="0" * 64), artifact(size=float(first["size"])), artifact(extra=0),
            compact.replace('"abi":', '"abi": 2, "abi":', 1),
            compact.replace('"locks":', '"locks": null, "locks":', 1),
            compact.replace('"locks": {', '"locks": {"src/rust/Cargo.lock": "other", ', 1),
            compact.replace('"role":', '"role": "library", "role":', 1),
        ):
            assert invalid != compact
            report.write_text(invalid, encoding="utf8")
            rejection(lambda: verify(report, version, host, compiler))
    finally:
        report.write_bytes(original)
    verify(report, version, host, compiler)


def retain(report, target, host, compiler, expected):
    """Conserva os mesmos bytes, sem misturar arquivos de outra tentativa."""
    destination = target / "qualified"
    if os.path.lexists(destination):
        raise ValueError("Destino da distribuição já existe")
    report.parent.rename(destination)
    saved = destination / report.name
    if digest(saved) != expected:
        raise ValueError("Relatório divergente após retenção")
    verify(saved, VERSION, host, compiler)


def main():
    """Confere montagem reproduzível, integridade e execução antes de emitir evidências."""
    if not __debug__:
        raise RuntimeError("Requer asserções ativas")
    target = Path(os.environ["CARGO_TARGET_DIR"])
    assert target.is_absolute() and target.resolve() == target and target.is_relative_to(ROOT / ".runtime")
    host, compiler = identity()
    rejection(lambda: layout(VERSION, "x86_64-unknown-linux-musl"))
    rejection(lambda: layout("../v", host))
    with tempfile.TemporaryDirectory(dir=target, prefix="qualification-") as directory:
        temp = Path(directory)
        check_versions(temp / "versions", host)
        report = assemble(ROOT, target / "release", temp / "assets", host, compiler)
        files = verify(report, VERSION, host, compiler)
        archive(ROOT, temp / "second.zip")
        assert digest(temp / "second.zip") == digest(files["bindings"])
        for role in ("cli", "library"):
            inspect_artifact(files[role], role == "library")
        original = report.read_bytes()
        check_metadata(report, VERSION, host, compiler)
        check_sources(report, files, host, compiler)
        rejection(lambda: verify(report, VERSION, host, "0.0.0"))
        rejection(lambda: verify(report, "0.0.0", host, compiler))
        installed = temp / "installed"
        install(installed, verify(report, VERSION, host, compiler), host)
        check_guide(installed, installed / "release" / layout(VERSION, host)[1]["cli"][1])
        exercise(installed)
        verify(report, VERSION, host, compiler)
        checksum = digest(report)
        (temp / "qualified").mkdir()
        rejection(lambda: retain(report, temp, host, compiler, checksum))
        assert digest(report) == checksum
        if os.environ.get("DSLENS_KEEP_NATIVE") == "1":
            retain(report, target, host, compiler, checksum)
        print(json.dumps(dict(stage="rust-distribution", runner=sys.platform,
                              metadata=json.loads(original), sha256=checksum)))


if __name__ == "__main__":
    main()
