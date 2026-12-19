# Origem: https://github.com/jcempro/DSLens
# Autor: JeanCarloEM - https://jeancarloem.com
# Licença: MPL-2.0 - https://mozilla.org/MPL/2.0/
# Resumo: uso, cópia, modificação e distribuição conforme a MPL-2.0.

"""Executa os vetores canônicos offline contra a implementação Python."""

import importlib.util
import inspect
import json
import threading
from head_http_python import verify_head
from selectors_v4_python import verify_formats, verify_selectors
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('dslens_python', ROOT / 'src/py/dsl.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
vectors = json.loads((ROOT / 'tests/conformance/v1.json').read_text(encoding='utf-8'))
request_vectors = json.loads(
    (ROOT / 'tests/conformance/request-v2.json').read_text(encoding='utf-8')
)
selector_vectors = json.loads(
    (ROOT / 'tests/conformance/selectors-v3.json').read_text(encoding='utf-8')
)

failures = []
for case in vectors['cases']:
    actual = module.resolve_dsl_data(vectors['data'], case['path'])
    if actual != case['expected']:
        failures.append(f"{case['id']}: esperado={case['expected']!r} obtido={actual!r}")
    canonical = module.resolveDslData(vectors['data'], case['path'])
    if canonical != actual:
        failures.append(f"alias resolveDslData divergente: {case['id']}")

for case in vectors['detection']:
    actual = module.has_parser_expression(case['input'])
    if actual != case['expected']:
        failures.append(f"detect: esperado={case['expected']!r} obtido={actual!r}")
    if module.hasParserExpression(case['input']) != actual:
        failures.append('alias hasParserExpression divergente')

expected_parameters = {
    'hasParserExpression': ['source'],
    'resolveDslData': ['data', 'path', 'callback'],
    'resolveParserExpression': ['source', 'options', 'callback'],
}
for name, expected in expected_parameters.items():
    actual = list(inspect.signature(getattr(module, name)).parameters)
    if actual != expected:
        failures.append(f"assinatura {name}: {actual}")

for case in request_vectors['cases']:
    actual = module._extract_dsl(case['input'])
    method = actual['request']['method'] if actual and actual['request'] else 'GET'
    if not actual or method != case['expected']['method'] or actual['path'] != case['expected']['path']:
        failures.append(f"request: {case['id']}")

for value in request_vectors['invalid']:
    if module._extract_dsl(value) is not None:
        failures.append(f"request inválido aceito: {value}")

for case in selector_vectors['cases']:
    actual = module.resolve_dsl_data(selector_vectors['data'], case['path'])
    if actual != case['expected']:
        failures.append(f"selector {case['id']}: esperado={case['expected']!r} obtido={actual!r}")

for value in selector_vectors['invalid']:
    if module.resolve_dsl_data(selector_vectors['data'], value) is not None:
        failures.append(f"selector inválido aceito: {value}")

xml = module._parse_content(
    '<catalog xmlns:x="urn:test"><book id="b1"><title>Ana</title></book><x:book id="b2">Bruno</x:book></catalog>',
    None,
)
xml_cases = [
    ('first(.book.@id)', 'b1'),
    ('.book.@id', '["b1","b2"]'),
    ('all(.book.@id)', '["b1","b2"]'),
    ('.book.title.text()', 'Ana'),
    ('.["{urn:test}book"].text()', 'Bruno'),
]
for path, expected in xml_cases:
    actual = module.resolve_dsl_data(xml, path)
    if actual != expected:
        failures.append(f"xml {path}: esperado={expected!r} obtido={actual!r}")

if module._parse_content('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x/>', None) is not None:
    failures.append('xml doctype aceito')


class RequestHandler(BaseHTTPRequestHandler):
    received = None

    def do_POST(self):
        length = int(self.headers.get('content-length', '0'))
        RequestHandler.received = {
            'path': self.path,
            'token': self.headers.get('x-token'),
            'body': self.rfile.read(length).decode(),
        }
        payload = b'{"value":"ok"}'
        self.send_response(200)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format, *_args):
        return


server = HTTPServer(('127.0.0.1', 0), RequestHandler)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    expression = (
        '${"http://127.0.0.1:%d/fixture"; request={"method":"POST",'
        '"query":{"page":1},"headers":{"X-Token":{"env":"TOKEN"}},'
        '"body":{"encoding":"json","value":{"id":7}}}}.value'
    ) % server.server_port
    actual = module.resolveParserExpression(
        expression, {'env': {'TOKEN': 'safe-test-token'}}
    )
    if actual != 'ok' or RequestHandler.received != {
        'path': '/fixture?page=1',
        'token': 'safe-test-token',
        'body': '{"id":7}',
    }:
        failures.append('request Python E2E divergente')
finally:
    server.shutdown()
    server.server_close()

if failures:
    raise SystemExit('\n'.join(failures))

verify_head(module)
verify_selectors(module.resolveDslData)
verify_formats(module)

# Os mesmos casos do navegador usam aqui os parsers do binding.
public_data = json.loads((ROOT / 'tests/conformance/public-data.json').read_text(encoding='utf-8'))
for sample, filename in zip(public_data['samples'], (
    'tests/real-data-sample-json/usgs.json',
    'tests/real-data-sample-xml/mars.xml',
    'tests/real-data-sample-yaml/mars.yaml',
), strict=True):
    assert sample['file'] == filename
    if sample['format'] == 'yaml' and not module._YAML_AVAILABLE:
        continue
    data = module._parse_content((ROOT / filename).read_text(encoding='utf-8'), None)
    assert data is not None, filename
    for case in sample['cases']:
        assert module.resolveDslData(data, case['path']) == case['expected'], case['id']

# O padrão é compilado uma vez por consulta, mesmo após o transporte.
for method, transport in [('GET', '_fetch_raw'), ('HEAD', '_fetch_metadata')]:
    source = '${"https://example.invalid/preflight";request={"method":"' + method + '"}}'
    data = {'items': [{'n': 'lume'}]}
    payload = data if method == 'HEAD' else json.dumps(data)
    with patch.object(module, transport, return_value=payload) as fetch:
        messages = []
        assert module.resolveParserExpression(
            source + 'count(.items[?(regex(@.n,"segredo[",""))])', {},
            lambda msg, level: messages.append((msg, level)),
        ) is None
        assert messages == [('INVALID_PATH regex 15', 'e')]
        fetch.assert_not_called()
        query = 'count(.items[?(regex(@.n,"lume","im"))][?(regex(@.n,"lume","mi"))])'
        with patch.object(module.re, 'compile', wraps=module.re.compile) as compile_pattern:
            assert module.resolveParserExpression(source + query) == '1'
            assert sum(call.args[0] == 'lume' for call in compile_pattern.call_args_list) == 1
        fetch.assert_called_once()
print(f"PASS python conformance ({len(vectors['cases']) + len(vectors['detection'])} casos)")
