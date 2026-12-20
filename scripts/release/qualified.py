# Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Confere os downloads de uma única tentativa de Tests antes do upload de release."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rust_assets import verify_matrix

if __name__ == "__main__":
    root = Path.cwd().resolve()
    assets = verify_matrix(root / ".runtime/qualified", sys.argv[1], "1.100.1")
    print(json.dumps([item.relative_to(root).as_posix() for item in assets.values()]))
