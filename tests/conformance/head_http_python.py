# Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0
"""Conformidade de HEAD na fachada Python, mantendo os handlers reais de urllib."""

import importlib.util
import io
import json
from email.message import Message
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError
from urllib.request import HTTPHandler
from urllib.response import addinfourl


def verify_head(module):
    responses = []
    calls = []
    reads = []
    origin = 'http://fixture.invalid'

    class Body(io.BytesIO):
        def read(self, *args):
            reads.append(args)
            raise AssertionError('leitura indevida de payload')

    def handle(_handler, req):
        calls.append(req)
        headers = Message()
        headers['X-Visible'] = 'linha'
        headers['Set-Cookie'] = 'fixture=private'
        code = {'/missing': 404, '/redirect': 302}.get(req.selector.split('?')[0], 204)
        if code == 302:
            headers['Location'] = origin + '/outro'
        body = Body(b'conteudo inesperado')
        response = addinfourl(body, headers, req.full_url, code)
        response.msg = 'fixture'
        responses.append(body)
        return response

    def run(route, request, path, env=None):
        source = '${"' + origin + route + '";request=' + json.dumps(request) + '}' + path
        return module.resolveParserExpression(source, {'env': env or {}})

    with patch.object(HTTPHandler, 'http_open', handle), patch.dict('os.environ', {'no_proxy': '*'}):
        head = {'method': 'HEAD', 'query': {'page': 2}}
        assert run('/missing', head, '.status') == '404', 'status em erro HTTP'
        assert calls[-1].get_method() == 'HEAD' and calls[-1].selector == '/missing?page=2'
        assert run('/missing', head, '.headers.["x-visible"]') == 'linha'
        assert run('/missing', head, '.headers.["set-cookie"]') is None
        assert run('/missing', head, '.body') is None
        private = {'method': 'HEAD', 'headers': {'X-Key': {'env': 'KEY'}}}
        assert run('/private', private, '.status', {'KEY': 'one'}) == '204'
        assert calls[-1].get_method() == 'POST' and calls[-1].get_header('X-key') == 'one'
        assert run('/private', private, '.status', {'KEY': 'two'}) == '204'
        assert calls[-1].get_header('X-key') == 'two', 'isolamento entre credenciais'
        with_body = {'method': 'HEAD', 'body': {'encoding': 'json', 'value': {'id': 7}}}
        assert run('/body', with_body, '.status') == '204'
        assert calls[-1].get_method() == 'POST' and calls[-1].data == b'{"id":7}'
        assert calls[-1].full_url == origin + '/body'
        before = len(calls)
        run('/redirect', private, '.status', {'KEY': 'fixture'})
        assert len(calls) == before + 1 and calls[-1].selector == '/redirect'
        before = len(calls)
        assert run('/missing-env', private, '.status') is None and len(calls) == before
        assert all(body.closed for body in responses), 'a resposta precisa ser encerrada'
        assert not reads, 'HEAD deve encerrar a resposta antes de qualquer leitura'

    for error, expected in [(TimeoutError(), 'metadata request timed out'),
                            (OSError('fixture'), 'metadata request failed')]:
        messages = []
        with patch.object(HTTPHandler, 'http_open', side_effect=URLError(error)) as opening:
            source = '${"' + origin + '/fault";{"method":"HEAD"}}.status'
            assert module.resolveParserExpression(source, {}, lambda msg, level: messages.append((msg, level))) is None
            opening.assert_called_once()
        assert (expected, 'e') in messages


if __name__ == '__main__':
    source = Path(__file__).resolve().parents[2] / 'src/py/dsl.py'
    spec = importlib.util.spec_from_file_location('dslens_python', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    verify_head(module)
    print('PYTHON_HEAD_OK')
