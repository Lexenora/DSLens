# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Compila e executa dois consumidores da biblioteca Rust previamente inspecionada."""

import json
import os
import subprocess
import sys
import sysconfig
from pathlib import Path

ROOT = Path.cwd().resolve()
HERE = Path(__file__).resolve().parent
INCLUDE = HERE.parents[1] / "src/rust/include"
sys.path.insert(0, str(ROOT / "tests/conformance"))
from rust_native import inspect_artifact


def compiler_probe(command, *, capture=False):
    """Repetir uma vez só a consulta de metadados se o processo expirar."""
    output = subprocess.PIPE if capture else None
    try:
        return subprocess.run(command, stdout=output, check=True, timeout=15).stdout
    except subprocess.TimeoutExpired:
        print("Compiler metadata probe timed out after 15s, retrying once for up to 45s.",
              file=sys.stderr, flush=True)
        return subprocess.run(command, stdout=output, check=True, timeout=45).stdout


def msvc():
    """Localiza o SDK nativo instalado sem persistir alterações de ambiente."""
    arch = {"win-amd64": "x64", "win-arm64": "arm64"}[sysconfig.get_platform()]
    arm = arch == "arm64"
    component = "ARM64" if arm else "x86.x64"
    finder = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft Visual Studio/Installer/vswhere.exe"
    location = compiler_probe([finder, "-latest", "-products", "*", "-requires",
                               "Microsoft.VisualStudio.Component.VC.Tools." + component,
                               "-property", "installationPath", "-utf8"], capture=True)
    base = Path(location.decode("utf8").strip())
    setup = base / ("Common7/Tools/VsDevCmd.bat" if arm else "VC/Auxiliary/Build/vcvars64.bat")
    init = ("call VsDevCmd.bat -no_logo -arch=arm64 -host_arch=arm64" if arm
            else "call vcvars64.bat")
    assert setup.is_absolute() and setup.is_file() and not any(c in str(setup) for c in '&|%!"')
    raw = subprocess.check_output([os.environ["ComSpec"], "/d", "/u", "/c",
                                   init + " >nul && set"], cwd=setup.parent, timeout=40)
    env = dict(os.environ)
    for line in raw.decode("utf-16-le").splitlines():
        key, sep, value = line.partition("=")
        if sep and key:
            env[key.upper()] = value
    assert env["VSCMD_ARG_TGT_ARCH"].lower() == arch
    compiler = Path(env["VCTOOLSINSTALLDIR"]) / "bin" / ("Host" + arch) / arch / "cl.exe"
    assert compiler.is_absolute() and compiler.is_file()
    print("MSVC", env["VCTOOLSVERSION"], "SDK", env["WINDOWSSDKVERSION"])
    return compiler, env


def main():
    """Trata avisos como erros e confere a identidade da biblioteca após os ensaios."""
    if not __debug__:
        raise RuntimeError("Requer asserções ativas")
    folder = Path(os.environ["CARGO_TARGET_DIR"]) / ("release" if sys.argv[1:] == ["--release"] else "debug")
    assert folder.is_absolute() and folder.resolve() == folder and folder.is_relative_to(ROOT / ".runtime")
    library = folder / {"win32": "dslens.dll", "linux": "libdslens.so", "darwin": "libdslens.dylib"}[sys.platform]
    identity = inspect_artifact(library, True)
    env = dict(os.environ)
    if sys.platform == "win32":
        compiler, env = msvc()
    for ext, standard in [("c", "c11"), ("cpp", "c++17")]:
        source = HERE / ("rust_client." + ext)
        exe = folder / ("consumer_" + ext + (".exe" if sys.platform == "win32" else ""))
        assert exe.resolve() == exe and (not exe.exists() or exe.stat().st_nlink == 1)
        if sys.platform == "win32":
            command = [compiler, "/nologo", "/W4", "/WX", "/utf-8", "/std:" + standard,
                       "/I" + str(INCLUDE), "/Fe:" + str(exe), source, folder / "dslens.dll.lib"]
            if ext == "cpp":
                command.insert(1, "/EHsc")
        else:
            cc = "cc" if ext == "c" else "c++"
            compiler_probe([cc, "--version"])
            command = [cc, "-std=" + standard, "-Wall", "-Wextra", "-Werror", "-pthread",
                       "-I", INCLUDE, source, library, "-Wl,-rpath," + str(folder), "-o", exe]
        subprocess.run(command, cwd=folder, env=env, timeout=90, check=True)
        inspect_artifact(exe, False)
        subprocess.run([exe], cwd=folder, timeout=30, check=True)
    assert inspect_artifact(library, True) == identity
    print(json.dumps(dict(stage="rust-clients", library=identity, abi=1, c11=100, cpp17=400)))


if __name__ == "__main__":
    main()
