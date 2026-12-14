# Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Verifica a negação e seus limites na API pública do binding Python."""

import json
from pathlib import Path


def verify_negation(resolve):
    folder = Path(__file__).resolve().parent
    for filename in ('selectors-v3.json', 'selectors-v4.json'):
        vectors = json.loads((folder / filename).read_text(encoding='utf-8'))
        for case in vectors['cases']:
            actual = resolve(vectors['data'], case['path'])
            assert actual == case['expected'], (case['id'], actual, case['expected'])
        for path in vectors['invalid']:
            assert resolve(vectors['data'], path) is None, path

    class Observed(dict):
        reads = 0

        def __contains__(self, name):
            self.reads += 1
            return super().__contains__(name)

    observed = Observed(vectors['data'])
    for depth in (64, 65):
        query = 'count(.items[?(' + '!' * depth + '@.id)])'
        expected = '3' if depth == 64 else None
        assert resolve(observed, query) == expected, (depth, expected)
        if depth == 64:
            assert observed.reads > 0
            observed.reads = 0
    for path in vectors['invalid']:
        assert resolve(observed, path) is None, path
    assert observed.reads == 0, 'consulta inválida percorreu os dados'


if __name__ == '__main__':
    import runpy

    source = Path(__file__).resolve().parents[2] / 'src/py/dsl.py'
    verify_negation(runpy.run_path(str(source))['resolveDslData'])
    print('SELECTORS_V4_PYTHON_OK')
