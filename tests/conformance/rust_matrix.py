# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Matriz local com bytes sintéticos, sem compilação, rede ou execução de binários."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path.cwd().resolve()
sys.path.insert(0, str(ROOT / "scripts/release"))
from rust_assets import assemble, distribution_version, layout, verify_matrix

TARGETS = sorted(f"{arch}-{system}" for arch in ("x86_64", "aarch64")
                 for system in ("apple-darwin", "pc-windows-msvc", "unknown-linux-gnu"))
COMPILER = "1.100.1"


class MatrixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        runtime = ROOT / ".runtime"
        runtime.mkdir(exist_ok=True)
        if runtime.resolve(strict=True) != runtime:
            raise ValueError("Diretório de teste indireto")
        temp = tempfile.TemporaryDirectory(dir=runtime, prefix="rust-matrix-")
        cls.addClassCleanup(temp.cleanup)
        cls.folder = Path(temp.name) / "matrix"
        cls.folder.mkdir()
        cls.version = distribution_version(ROOT)
        build = Path(temp.name) / "release"
        build.mkdir()
        cls.reports = []
        for target in reversed(TARGETS):
            _, names = layout(cls.version, target)
            for role, (_, install) in names.items():
                if role not in ("header", "bindings"):
                    (build / install).write_bytes(f"{target}/{role}".encode())
            cls.reports.append(assemble(ROOT, build, cls.folder / target, target, COMPILER))

    def check(self):
        return verify_matrix(self.folder, self.version, COMPILER)

    def test_complete(self):
        files = self.check()
        self.assertEqual(len(files), 28)
        self.assertEqual(set(files), {p.name for p in self.folder.glob("*/*")})
        # Os caminhos declarados precisam selecionar exatamente a matriz qualificada.
        package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        declared = package["agentsGovernance"]["release"]["ciAssets"]
        self.assertEqual(len(declared), len(files))
        self.assertEqual(
            {item["name"].replace("{version}", self.version):
             item["source"].replace("{version}", self.version) for item in declared},
            {name: ".runtime/qualified/" + path.relative_to(self.folder).as_posix()
             for name, path in files.items()})
        self.assertEqual([p.parent.name for p in files.values() if p.suffix == ".json"], TARGETS)
        for suffix in (".h", "-bindings.zip"):
            name = f"dslens-{self.version}{suffix}"
            self.assertEqual(files[name], self.folder / TARGETS[0] / name)

    def test_missing_target(self):
        path = self.folder / TARGETS[0]
        saved = path.rename(self.folder.parent / "saved")
        self.addCleanup(saved.rename, path)
        with self.assertRaisesRegex(ValueError, "alvos"):
            self.check()

    def test_extra_target(self):
        extra = self.folder / "extra"
        extra.mkdir()
        self.addCleanup(extra.rmdir)
        with self.assertRaisesRegex(ValueError, "alvos"):
            self.check()

    def test_tampered_binary_and_shared_files(self):
        report = self.reports[-1]
        _, names = layout(self.version, report.parent.name)
        for role in ("cli", "header", "bindings"):
            with self.subTest(role=role):
                path = report.parent / names[role][0]
                original = path.read_bytes()
                try:
                    path.write_bytes(bytes([original[0] ^ 1]) + original[1:])
                    with self.assertRaisesRegex(ValueError, "Integridade"):
                        self.check()
                finally:
                    path.write_bytes(original)

    def test_wrong_report(self):
        report = self.reports[-1]
        original = report.read_bytes()
        self.addCleanup(report.write_bytes, original)
        data = json.loads(original)
        data["target"] = TARGETS[1]
        report.write_text(json.dumps(data), encoding="utf8")
        with self.assertRaisesRegex(ValueError, "Metadados"):
            self.check()

    def test_boundary(self):
        for path in (ROOT, self.folder.relative_to(ROOT), self.folder / ".." / "matrix"):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "Diretório"):
                verify_matrix(path, self.version, COMPILER)

    def test_linked_target(self):
        other = self.folder.parent / "linked"
        other.mkdir()
        for target in TARGETS[1:]:
            (other / target).mkdir()
        path = other / TARGETS[0]
        saved = self.folder / TARGETS[0]
        try:
            path.symlink_to(saved, target_is_directory=True)
        except OSError as error:
            if getattr(error, "winerror", None) != 1314:
                raise
            # O Windows permite junções locais mesmo sem privilégio de symlink.
            import _winapi
            try:
                _winapi.CreateJunction(str(saved), str(path))
            except PermissionError:
                self.skipTest("A criação de symlink e junção foi negada")
            self.addCleanup(path.rmdir)
        else:
            self.addCleanup(path.unlink)
        with self.assertRaisesRegex(ValueError, "Diretório de alvo"):
            verify_matrix(other, self.version, COMPILER)

    def test_hard_link(self):
        alias = self.folder.parent / "alias"
        try:
            alias.hardlink_to(self.reports[-1])
        except PermissionError:
            self.skipTest("A criação de hard link foi negada")
        self.addCleanup(alias.unlink)
        with self.assertRaisesRegex(ValueError, "hard link"):
            self.check()


if __name__ == "__main__":
    unittest.main()
