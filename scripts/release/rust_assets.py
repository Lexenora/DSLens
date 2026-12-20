# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Montagem local dos ativos nativos. Não cria tag, release ou upload."""

import ast
import hashlib
import io
import json
import os
import re
import shutil
import stat
import tomllib
import zipfile
from pathlib import Path

HEADERS = ("dslens.h", "dslens_client.h", "dslens_client.hpp", "dslens_process.h",
           "dslens_process.hpp")
SOURCES = ("LICENSE", "docs/rcf/rust.md", "docs/rust.md",
           "docs/i18n/en-US/rcf/rust.md", "docs/i18n/es/rcf/rust.md",
           "src/rust/bindings/python/dslens_rust.py",
           "src/rust/bindings/node/index.mjs", "src/rust/bindings/node/ffi.mjs",
           "src/rust/bindings/node/protocol.mjs", "src/rust/bindings/node/package.json",
           "src/rust/bindings/node/package-lock.json", "src/rust/bindings/process/Cargo.toml",
           "src/rust/bindings/process/Cargo.lock", "src/rust/bindings/process/src/lib.rs",
           "src/rust/bindings/process/src/transport.rs",
           "tests/conformance/rust_client.c", "tests/conformance/rust_client.cpp",
           "tests/conformance/rust_process.c", "tests/conformance/rust_process.cpp")
SYSTEMS = {
    "pc-windows-msvc": ("windows", "dslens-cli.exe", "dslens.dll", "dslens_process.lib"),
    "unknown-linux-gnu": ("linux", "dslens-cli", "libdslens.so", "libdslens_process.a"),
    "apple-darwin": ("macos", "dslens-cli", "libdslens.dylib", "libdslens_process.a"),
}


def layout(version, target):
    """Nomes públicos e nomes de instalação locais para a ABI correspondente."""
    arch, _, platform = target.partition("-")
    if arch not in ("x86_64", "aarch64") or platform not in SYSTEMS:
        raise ValueError("Alvo fora do perfil candidato de 64 bits")
    number = r"(?:0|[1-9][0-9]*)"
    if not isinstance(version, str) or not re.fullmatch(rf"{number}\.{number}\.{number}", version):
        raise ValueError("Versão inválida")
    system, cli, lib, static = SYSTEMS[platform]
    prefix = f"dslens-{version}-{arch}-{system}"
    names = {
        "cli": (prefix + Path(cli).suffix, cli),
        "library": (prefix + Path(lib).suffix, lib),
        "process": (prefix + "-process" + Path(static).suffix, static),
        "header": (f"dslens-{version}.h", "dslens.h"),
        "bindings": (f"dslens-{version}-bindings.zip", "bindings.zip"),
    }
    if system == "windows":
        names["import"] = (prefix + ".dll.lib", "dslens.dll.lib")
    return prefix, names


def digest(path):
    """SHA-256 dos bytes reais de um arquivo regular sem redirecionamento."""
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError("Arquivo indireto ou inválido")
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def archive(root, output):
    """Empacota apenas fontes permitidas, em ordem, modo e data estáveis."""
    entries = sorted((*SOURCES, *("src/rust/include/" + name for name in HEADERS)))
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_STORED) as bundle:
        for name in entries:
            source = root / name
            if source.resolve(strict=True) != source or not source.is_file():
                raise ValueError("Origem indireta")
            item = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = (stat.S_IFREG | 0o644) << 16
            bundle.writestr(item, source.read_bytes().replace(b"\r\n", b"\n"))


def lock_digests(root):
    """Identifica as entradas exatas de dependências presentes no checkout."""
    return {name: digest(root / name) for name in
            ("src/rust/Cargo.lock", "src/rust/bindings/process/Cargo.lock",
             "src/rust/bindings/node/package-lock.json")}


def check_clients(root, version):
    """Conferir as declarações dos dois clientes sem importar código da distribuição."""
    def source(name):
        path = root / "src/rust/bindings" / name
        if path.resolve(strict=True) != path or not path.is_file():
            raise ValueError("Cliente indireto")
        return path.read_text("utf8")

    try:
        module = ast.parse(source("python/dslens_rust.py"))
    except SyntaxError as error:
        raise ValueError("Cliente Python inválido") from error
    for name, expected in (("VERSION", version), ("ABI", 1)):
        values = [stmt.value for stmt in module.body if isinstance(stmt, ast.Assign)
                  and any(isinstance(t, ast.Name) and t.id == name for t in stmt.targets)]
        if (len(values) != 1 or not isinstance(values[0], ast.Constant)
                or type(values[0].value) is not type(expected) or values[0].value != expected):
            raise ValueError(f"Declaração incompatível no cliente Python: {name}")

    # O protocolo usa uma constante exportada após os imports, antes de qualquer função.
    node = source("node/protocol.mjs")
    lines = (line.strip() for line in node.splitlines())
    first = next((line for line in lines if line and not line.startswith(("import ", "//"))
                  and not (line.startswith("/*") and line.endswith("*/"))), None)
    declarations = re.findall(r"^[ \t]*export\s+const\s+version\b[^\n]*", node, re.MULTILINE)
    expected = f"export const version = '{version}';"
    if declarations != [expected] or first != expected:
        raise ValueError("Versão incompatível no cliente Node")


def distribution_version(root):
    """Confere as versões locais da CLI, do adaptador de processo e do pacote Node."""
    def manifest(name):
        path = root / name
        if path.resolve(strict=True) != path or not path.is_file():
            raise ValueError("Manifesto indireto")
        text = path.read_text("utf8")
        if path.suffix == ".json":
            return json.loads(text, object_pairs_hook=_unique_fields)
        return tomllib.loads(text)

    def require(package, name, version):
        if (not isinstance(package, dict) or package.get("name") != name
                or package.get("version") != version):
            raise ValueError(f"Pacote incompatível com a distribuição: {name}")

    package = manifest("package.json")
    version = package.get("version") if isinstance(package, dict) else None
    if not isinstance(version, str):
        raise ValueError("Versão npm inválida")
    require(package, "@jeancarloem/dslens", version)
    for folder, name in (("src/rust", "dslens"), ("src/rust/bindings/process", "dslens-process")):
        require(manifest(folder + "/Cargo.toml").get("package"), name, version)
        packages = manifest(folder + "/Cargo.lock").get("package")
        if not isinstance(packages, list) or not all(isinstance(p, dict) for p in packages):
            raise ValueError("Cargo.lock inválido")
        local = [p for p in packages if p.get("name") == name and "source" not in p]
        if len(local) != 1:
            raise ValueError(f"Pacote local ausente ou ambíguo: {name}")
        require(local[0], name, version)

    require(manifest("src/rust/bindings/node/package.json"), "dslens-rust-node", version)
    lock = manifest("src/rust/bindings/node/package-lock.json")
    require(lock, "dslens-rust-node", version)
    packages = lock.get("packages")
    require(packages.get("") if isinstance(packages, dict) else None, "dslens-rust-node", version)
    check_clients(root, version)
    return version


def assemble(root, folder, output, target, compiler):
    """Copia um build release já pronto para uma pasta nova e inventaria cada arquivo."""
    runtime = root / ".runtime"
    if (root != Path.cwd().resolve() or folder.name != "release" or
            any(p.resolve() != p or not p.is_relative_to(runtime) for p in (folder, output))):
        raise ValueError("Raiz ou saída incompatível")
    version = distribution_version(root)
    prefix, names = layout(version, target)
    output.mkdir(exist_ok=False)
    records = []
    for role, (name, install) in names.items():
        dest = output / name
        if role == "bindings":
            archive(root, dest)
        else:
            source = (root / "src/rust/include" if role == "header" else folder) / install
            original = digest(source)
            with source.open("rb") as src, dest.open("xb") as dst:
                shutil.copyfileobj(src, dst)
            if role == "cli":
                os.chmod(dest, 0o755)
            if digest(dest) != original:
                raise ValueError("Cópia divergente")
        records.append(dict(role=role, name=name, install=install, size=dest.stat().st_size,
                            sha256=digest(dest)))
    locks = lock_digests(root)
    report = dict(version=version, abi=1, target=target, profile="release", features=["http"],
                  rustc=compiler, locks=locks, artifacts=records)
    path = output / (prefix + ".json")
    with path.open("x", encoding="utf8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, sort_keys=True, indent=2)
        stream.write("\n")
    return path


def _unique_fields(pairs):
    """Não permitir que a última chave esconda um valor anterior no relatório."""
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Campo duplicado nos metadados")
    return fields


def verify(path, version, target, compiler):
    """Verifica o conjunto inteiro contra o relatório local antes de executar qualquer arquivo."""
    prefix, names = layout(version, target)
    if version != distribution_version(Path.cwd().resolve()):
        raise ValueError("Versão divergente dos manifestos locais")
    digest(path)
    report = json.loads(path.read_text("utf8"), object_pairs_hook=_unique_fields)
    fields = {"version", "abi", "target", "profile", "features", "rustc", "locks", "artifacts"}
    if (not isinstance(report, dict) or report.keys() != fields or type(report["abi"]) is not int
            or not isinstance(report["artifacts"], list)):
        raise ValueError("Estrutura de metadados inválida")
    if (path.name != prefix + ".json" or report["version"] != version or report["target"] != target
            or report["rustc"] != compiler or report["locks"] != lock_digests(Path.cwd().resolve())
            or report["abi"] != 1 or report["features"] != ["http"] or report["profile"] != "release"):
        raise ValueError("Metadados incompatíveis")
    records = report["artifacts"]
    required = {"role", "name", "install", "size", "sha256"}
    if (len(records) != len(names) or
            any(not isinstance(item, dict) or item.keys() != required or
                type(item["size"]) is not int or item["size"] <= 0 for item in records) or
            [item["role"] for item in records] != list(names)):
        raise ValueError("Conjunto de artefatos divergente")
    allowed = {path.name} | {name for name, _ in names.values()}
    if {p.name for p in path.parent.iterdir()} != allowed:
        raise ValueError("Conteúdo inesperado")
    result = {}
    for record in records:
        role = record["role"]
        name, install = names[role]
        item = path.parent / name
        if (record["name"] != name or record["install"] != install or
                record["sha256"] != digest(item) or item.stat().st_size != record["size"]):
            raise ValueError("Integridade inválida")
        result[role] = item
    # Comparar com o checkout sem extrair o ZIP recebido nem executar os clientes.
    root = Path.cwd().resolve()
    if digest(root / "src/rust/include/dslens.h") != digest(result["header"]):
        raise ValueError("Cabeçalho divergente da fonte")
    with io.BytesIO() as expected:
        archive(root, expected)
        if hashlib.sha256(expected.getbuffer()).hexdigest() != digest(result["bindings"]):
            raise ValueError("Bindings divergentes da fonte")
    return result


def verify_matrix(folder, version, compiler):
    """Confere os seis conjuntos locais sem executar bytes nem atestar a origem do download."""
    runtime = Path.cwd().resolve() / ".runtime"
    if (not folder.is_absolute() or not folder.is_relative_to(runtime) or folder == runtime
            or folder.resolve(strict=True) != folder or not folder.is_dir()):
        raise ValueError("Diretório da matriz inválido")
    if not isinstance(compiler, str) or not compiler.strip():
        raise ValueError("Compilador ausente")
    targets = {f"{arch}-{system}" for arch in ("aarch64", "x86_64") for system in SYSTEMS}
    if {entry.name for entry in folder.iterdir()} != targets:
        raise ValueError("Conjunto de alvos divergente")

    files = {}
    shared = {}
    for target in sorted(targets):
        directory = folder / target
        if directory.resolve(strict=True) != directory or not directory.is_dir():
            raise ValueError("Diretório de alvo inválido")
        prefix, _ = layout(version, target)
        report = directory / (prefix + ".json")
        artifacts = verify(report, version, target, compiler)
        for role, path in (("report", report), *artifacts.items()):
            if path.stat().st_nlink != 1:
                raise ValueError("Arquivo compartilhado por hard link")
            if path.name in files:
                if shared.get(path.name) != role or digest(files[path.name]) != digest(path):
                    raise ValueError("Colisão de ativos na matriz")
                continue
            if role in ("header", "bindings"):
                shared[path.name] = role
            files[path.name] = path
    return files
