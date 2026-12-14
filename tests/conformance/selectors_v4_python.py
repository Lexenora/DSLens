# Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Verifica os seletores estruturais e textuais na API pública do binding Python."""

import json
from pathlib import Path


def verify_selectors(resolve):
    folder = Path(__file__).resolve().parent
    invalid = []
    for filename in ('selectors-v3.json', 'selectors-v4.json', 'selectors-v4-text.json',
                     'selectors-v4-occurrences.json'):
        vectors = json.loads((folder / filename).read_text(encoding='utf-8'))
        for case in vectors['cases']:
            actual = resolve(vectors['data'], case['path'])
            assert actual == case['expected'], (case['id'], actual, case['expected'])
        for path in vectors['invalid']:
            assert resolve(vectors['data'], path) is None, path
        invalid.extend(vectors['invalid'])

    class Observed(dict):
        reads = 0

        def __contains__(self, name):
            self.reads += 1
            return super().__contains__(name)

    observed = Observed(items=[{'id': n} for n in range(3)])
    for depth in (64, 65):
        query = 'count(.items[?(' + '!' * depth + '@.id)])'
        expected = '3' if depth == 64 else None
        assert resolve(observed, query) == expected, (depth, expected)
        if depth == 64:
            assert observed.reads > 0
            observed.reads = 0
    for path in invalid:
        assert resolve(observed, path) is None, path
    assert observed.reads == 0, 'consulta inválida percorreu os dados'

    query = 'count(.items[?(token(@.v,"lume"))])'
    repeated = 'a ' * 100 + 'lume'
    assert resolve({'items': [{'v': repeated} for _ in range(120)]}, query) == '120'
    assert resolve({'items': [{'v': ['x'] * 10001}]}, query) is None

    class ObservedMembers(dict):
        def __getitem__(self, key):
            reads.append(key)
            return super().__getitem__(key)

    reads = []
    owner = {'props': ObservedMembers(tag='sol', cor='azul')}
    maps = {'items': [owner]}
    by_name = '.items[?(token(name(@.props[*]),"tag"))]'
    assert resolve(maps, 'all(' + by_name + '->name)') == '["tag"]'
    assert reads == []
    assert resolve(maps, 'all(' + by_name + '->value)') == '["sol"]'
    assert reads == ['tag']
    reads.clear()
    assert resolve(maps, 'all(.items[?(@.props[*]="sol")]->value)') == '["sol"]'
    assert reads == ['tag', 'cor']
    props = {f'x{i}': i for i in range(513)}
    assert resolve({'items': [{'props': props}, {'props': props}]},
                   'count(.items[?(@.props[*])]->name)') is None


if __name__ == '__main__':
    import runpy

    source = Path(__file__).resolve().parents[2] / 'src/py/dsl.py'
    verify_selectors(runpy.run_path(str(source))['resolveDslData'])
    print('SELECTORS_V4_PYTHON_OK')
