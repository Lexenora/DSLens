# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Simular a descoberta dos compiladores sem requisito de SDK nativo."""
import io
import os
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rust_process as process
import rust_clients as clients


class ProcessTests(unittest.TestCase):
    def test_markers(self):
        errors = io.StringIO()
        with redirect_stderr(errors), redirect_stdout(io.StringIO()) as out, \
                patch.object(process, "monotonic_ns", side_effect=[1_000_000, 4_999_999]):
            with process.phase("verify-cli"):
                self.assertEqual(errors.getvalue(), "RUST_PROCESS verify-cli start\n")
        self.assertEqual(errors.getvalue(), "RUST_PROCESS verify-cli start\n"
                         "RUST_PROCESS verify-cli passed durationMs=3\n")
        self.assertEqual(out.getvalue(), "")

    def test_no_retry_or_success_on_failure(self):
        folder = clients.ROOT / ".runtime" / "mock-rust-process"
        for index, phase in enumerate(("compile-c11", "compile-cpp17", "run-c11", "run-cpp17")):
            for status, error in (("timeout", subprocess.TimeoutExpired(["private"], 15, output=b"data")),
                                  ("failed", subprocess.CalledProcessError(17, ["private"], stderr=b"data"))):
                with self.subTest(phase=phase, status=status), \
                        patch.dict(os.environ, {"CARGO_TARGET_DIR": str(folder)}), \
                        patch.object(process.sys, "platform", "darwin"), \
                        patch.object(process, "inspect_artifact", return_value={"sha256": "secret"}), \
                        patch.object(process.tempfile, "TemporaryDirectory") as directory, \
                        patch.object(process, "ThreadingHTTPServer") as server, \
                        patch.object(process, "Thread") as thread, \
                        patch.object(subprocess, "run", side_effect=[None] * index + [error]) as run, \
                        redirect_stderr(io.StringIO()) as errors, redirect_stdout(io.StringIO()) as out:
                    directory.return_value.__enter__.return_value = str(folder)
                    with self.assertRaises(type(error)) as raised:
                        process.main()
                    self.assertIs(raised.exception, error)
                    self.assertEqual([call.kwargs["timeout"] for call in run.call_args_list],
                                     [90, 90, 45, 60][:index + 1])
                    self.assertTrue(all(call.kwargs["check"] for call in run.call_args_list))
                    self.assertEqual(out.getvalue(), "")
                    log = errors.getvalue()
                    self.assertEqual(log.count(f"RUST_PROCESS {phase} start"), 1)
                    self.assertRegex(log, rf"RUST_PROCESS {phase} {status} durationMs=\d+\n")
                    self.assertNotIn(f"RUST_PROCESS {phase} passed", log)
                    self.assertNotRegex(log, "private|data|secret")
                    directory.return_value.__exit__.assert_called_once()
                    if index == 3:
                        server.return_value.__enter__.return_value.shutdown.assert_called_once()
                        thread.return_value.join.assert_called_once()


class CompilerTests(unittest.TestCase):
    def setUp(self):
        self.errors = io.StringIO()
        self.enterContext(redirect_stderr(self.errors))
        self.enterContext(redirect_stdout(io.StringIO()))
        self.run_tool = self.enterContext(patch.object(subprocess, "run"))
        self.done = subprocess.CompletedProcess(["tool"], 0, stdout=b"complete")
        self.slow = subprocess.TimeoutExpired(["tool"], 15, output=b"partial")

    def timeouts(self):
        return [call.kwargs["timeout"] for call in self.run_tool.call_args_list]

    def test_fast(self):
        self.run_tool.return_value = self.done
        self.assertEqual(clients.compiler_probe(["tool"], capture=True), b"complete")
        self.run_tool.assert_called_once_with(["tool"], stdout=subprocess.PIPE, check=True, timeout=15)
        self.assertEqual(self.errors.getvalue(), "")

    def test_timeout_then_success(self):
        self.run_tool.side_effect = [self.slow, self.done]
        self.assertEqual(clients.compiler_probe(["tool"], capture=True), b"complete")
        self.assertEqual(self.timeouts(), [15, 45])
        self.assertNotIn("partial", self.errors.getvalue())
        self.assertEqual(self.errors.getvalue().count("retrying"), 1)

    def test_vswhere_still_unavailable(self):
        self.run_tool.side_effect = [self.slow, subprocess.TimeoutExpired(["tool"], 45)]
        with patch.dict(os.environ, {"ProgramFiles(x86)": str(clients.ROOT)}), \
                patch.object(clients.sysconfig, "get_platform", return_value="win-amd64"):
            with self.assertRaises(subprocess.TimeoutExpired) as error:
                clients.msvc()
        self.assertEqual(error.exception.timeout, 45)
        self.assertEqual(self.timeouts(), [15, 45])
        one, two = self.run_tool.call_args_list
        self.assertEqual(one.args, two.args)
        self.assertEqual(one.args[0][0].name, "vswhere.exe")
        for call in (one, two):
            self.assertTrue(call.kwargs["check"])
            self.assertEqual(call.kwargs["stdout"], subprocess.PIPE)

    def test_errors_propagate(self):
        for error in (FileNotFoundError(), PermissionError(), subprocess.CalledProcessError(17, ["tool"])):
            for prior in ([], [self.slow]):
                self.run_tool.reset_mock()
                self.run_tool.side_effect = prior + [error]
                with self.assertRaises(type(error)) as result:
                    clients.compiler_probe(["cc", "--version"])
                self.assertIs(result.exception, error)
                self.assertEqual(self.run_tool.call_count, len(prior) + 1)

    def exercise(self):
        folder = clients.ROOT / ".runtime" / "mock-rust-clients"
        with patch.dict(os.environ, {"CARGO_TARGET_DIR": str(folder)}), \
                patch.object(clients.sys, "platform", "darwin"), \
                patch.object(clients, "inspect_artifact", return_value={}):
            clients.main()

    def test_cpp_version(self):
        self.run_tool.side_effect = [self.done] * 3 + [self.slow] + [self.done] * 3
        self.exercise()
        self.assertEqual(self.timeouts(), [15, 90, 30, 15, 45, 90, 30])
        for call in self.run_tool.call_args_list[3:5]:
            self.assertEqual(call.args[0], ["c++", "--version"])
            self.assertIsNone(call.kwargs["stdout"])
            self.assertTrue(call.kwargs["check"])

    def test_no_retry_on_build_or_execution(self):
        for index in (1, 2, 4, 5):
            self.run_tool.reset_mock()
            self.run_tool.side_effect = [self.done] * index + [self.slow]
            with self.assertRaises(subprocess.TimeoutExpired):
                self.exercise()
            self.assertEqual(self.run_tool.call_count, index + 1)


if __name__ == "__main__":
    unittest.main()
