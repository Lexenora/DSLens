# Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
"""Verifica os seletores estruturais e textuais na API pública do binding Python."""

import json
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch


def verify_formats(module):
    """Separa indisponibilidade do parser, falha de sintaxe e seleção de dados."""
    folder = Path(__file__).resolve().parent
    raw = (folder / 'selectors-v4-formats.yaml').read_text(encoding='utf-8')
    messages = []

    def report(message, level):
        messages.append((message, level))
        raise RuntimeError('observador indisponível')

    with patch.object(module, '_YAML_AVAILABLE', False):
        assert module._parse_content('{"v":false}', report) == {'v': False}
        assert module._parse_content('<item/>', report).tag == 'item'
        assert module._parse_content(raw, report) is None
        assert messages == [('parse failed (YAML_UNAVAILABLE)', 'w')], messages
    if module._YAML_AVAILABLE:
        messages.clear()
        data = module._parse_content(raw, report)
        catalog = json.loads((folder / 'selectors-v4-formats.json').read_text(encoding='utf-8'))
        assert data == catalog['data'] and not messages
        for case in catalog['cases']:
            assert module.resolveDslData(data, case['path']) == case['expected'], case['id']
        assert module._parse_content('items: [', report) is None
        assert messages == [('parse failed', 'w')], messages


def verify_selectors(resolve):
    """Exercita a API com vetores comuns, limites e dados próprios."""
    folder = Path(__file__).resolve().parent
    diagnostics = json.loads((folder / 'selectors-v4-diagnostics.json').read_text(encoding='utf-8'))
    messages = []

    def report(message, level):
        messages.append((message, level))
        raise RuntimeError('observador')

    boundary = 'count(.items)'.rjust(2048)
    assert resolve({'items': [1]}, boundary, report) == '1'
    assert resolve({}, 'count(.absent)', report) == '0' and not messages
    for path in (boundary + ' ', 'count(.items)'.ljust(2049), 'count(.items[?(' + ' ' * 2030 + '@.id)])'):
        diagnostics.append({'path': path, 'position': 0})
    for case in diagnostics:
        messages.clear()
        assert resolve({}, case['path'], report) is None
        assert messages == [(f"INVALID_PATH select {case['position']}", 'e')], messages

    invalid = []
    for filename in ('selectors-v3.json', 'selectors-v4.json', 'selectors-v4-text.json',
                     'selectors-v4-occurrences.json', 'selectors-v4-formats.json'):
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
        assert observed.reads == 0, 'a seleção chamou __contains__'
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
    assert reads == []
    assert resolve(maps, 'all(.items[?(@.props[*]="sol")]->value)') == '["sol"]'
    assert reads == []
    verify_own_data(resolve)
    verify_xml(resolve)
    verify_regex(resolve)
    props = {f'x{i}': i for i in range(513)}
    assert resolve({'items': [{'props': props}, {'props': props}]},
                   'count(.items[?(@.props[*])]->name)') is None


def verify_own_data(resolve):
    """Exige dados próprios sem executar métodos, descritores ou conversores."""
    calls = []

    def trap(*args):
        """Registra acessos mesmo se a fachada capturar a exceção."""
        calls.append('acesso')
        raise AssertionError('método do dado executado')

    class MappingData(dict):
        __getitem__ = __missing__ = __contains__ = __iter__ = trap
        __len__ = __str__ = __repr__ = keys = items = values = get = trap
        inherited = property(trap)

    class SequenceData(list):
        __iter__ = __len__ = __getitem__ = __str__ = __repr__ = trap

    class Opaque:
        __class__ = property(trap)
        __hash__ = __eq__ = __str__ = __repr__ = trap
        field = property(trap)

    class ForeignKey(str):
        __hash__ = str.__hash__
        __eq__ = trap

    props = MappingData(tag='sol', missing=None, method=trap, opaque=Opaque(),
                        constructor='bloqueado', __proto__='bloqueado', prototype='bloqueado')
    props[ForeignKey('other')] = 'bloqueado'
    data = MappingData(items=SequenceData([MappingData(props=props)]))
    for field in ['constructor', 'prototype', '__proto__', 'inherited', 'other', 'method', 'opaque']:
        assert resolve(props, 'exists(.' + field + ')') == 'false', field
    assert resolve(Opaque(), 'exists(.field)') == 'false'
    assert resolve(data, '.items[0].props.tag') == 'sol'
    assert resolve(data, 'all(..tag)') == '["sol"]'
    assert resolve(data, 'all(.items[*].props[*])') == '["sol",null]'
    assert resolve(data, 'all(.items[?(@.props[*])]->name)') == '["tag","missing"]'
    assert resolve(data, 'all(.items[?(token(name(@.props[*]),"tag"))]->value)') == '["sol"]'
    assert resolve(data, 'all(.items[?(@.props="sol")])') == '[]'
    assert resolve(data, 'all(.items[0].props)') == '[{"missing":null,"tag":"sol"}]'
    assert resolve(data, 'first(.items[0].props)') == "{'tag': 'sol', 'missing': None}"
    seq = SequenceData(['lua', 'sol', None])
    assert resolve([{'v': seq}], 'count([?(token(@.v,"sol"))])') == '1'
    assert resolve({'v': seq}, 'all(.v)') == '[["lua","sol",null]]'
    assert resolve({'v': seq}, 'first(.v)') == "['lua', 'sol', None]"
    assert resolve([{'v': True}], 'count([?(@.v=1)])') == '0'
    assert resolve([{'v': 1}], 'count([?(@.v=true)])') == '0'
    assert resolve([{'v': True}], 'count([?(@.v>0)])') == '0'
    cycle = {}
    cycle['self'] = cycle
    assert resolve({'v': cycle}, 'count(.v)') == '1'
    assert resolve({'v': cycle}, 'first(.v)') is None
    assert resolve({'v': [1] * 10001}, 'all(.v)') is None
    assert not calls, calls


def verify_xml(resolve):
    """Compara o elemento filtrado e as ocorrências XML com o catálogo compartilhado."""
    fixture = Path(__file__).with_name('selectors-v4-xml.json')
    vectors = json.loads(fixture.read_text(encoding='utf-8'))
    root = ET.fromstring(vectors['xml'])
    for case in vectors['cases']:
        actual = resolve(root, case['path'])
        assert actual == case['expected'], (case['id'], actual, case['expected'])
    for path in vectors['invalid']:
        assert resolve(root, path) is None, path
    dense = ET.fromstring('<r><row>' + '<k>x</k>' * 1025 + '</row></r>')
    assert resolve(dense, 'count(.row[?(@.k)]->value)') is None
    dense[0].remove(dense[0][-1])
    assert resolve(dense, 'count(.row[?(@.k)]->value)') == '1024'
    assert resolve(dense, 'count(.row[?(@.k)]->item)') == '1'


def verify_regex(resolve):
    """Verifica nomes, valores, recusas prévias e o orçamento cumulativo de regex."""
    vectors = json.loads(Path(__file__).with_name('selectors-v4-regex.json').read_text(encoding='utf-8'))
    for case in vectors['cases']:
        actual = resolve(vectors['data'], case['path'])
        assert actual == case['expected'], (case['id'], actual)
    for path in vectors['invalid']:
        messages = []
        assert resolve({}, path, lambda msg, level: messages.append((msg, level))) is None
        assert messages == [(f"INVALID_PATH regex {path.index('regex(')}", 'e')], (path, messages)

    root = ET.fromstring('<r><i id="a"><k>Sol</k><k>sol</k></i><i id="b"/></r>')
    assert resolve(root, 'all(.i[?(regex(@.k.text(),"^sol$","i"))].@id)') == '["a"]'
    assert resolve(root, 'all(.i[?(!regex(@.k.text(),"sol",""))].@id)') == '["b"]'
    assert resolve(root, 'all(.i[?(regex(name(@.k),"^K$","i"))]->value)') == '["Sol","sol"]'
    assert resolve(root, 'all(.i[?(regex(@.@id,"^[ab]$",""))]->value)') == '["a","b"]'
    assert resolve(['a', 'aaa', 'x'], 'all([?(regex(@,"^a+$",""))])') == '["a","aaa"]'

    for term in ['(a+)+$', 'x*y*', 'a{10000}', 'a?' * 7, '(?i)x', 'segredo[']:
        messages = []
        path = f'  count([?(regex(@,"{term}",""))])'
        assert resolve([], path, lambda msg, level: messages.append(msg)) is None
        assert messages == [f"INVALID_PATH regex {path.index('regex(')}"], messages
    path = 'all([?(regex(@,"^a+$",""))])'
    for data in [['a', 'a' * 10000], ['a' * 600] * 10]:
        messages = []
        assert resolve(data, path, lambda msg, level: messages.append(msg)) is None
        assert messages == [f"REGEX_LIMIT regex {path.index('regex(')}"], messages


if __name__ == '__main__':
    import importlib.util

    source = Path(__file__).resolve().parents[2] / 'src/py/dsl.py'
    spec = importlib.util.spec_from_file_location('dslens_python', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    verify_selectors(module.resolveDslData)
    verify_formats(module)
    print('SELECTORS_V4_PYTHON_OK')
