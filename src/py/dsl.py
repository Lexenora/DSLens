#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
.SYNOPSIS
    BIBLIOTECA PARSER DSL (PowerShell 5.1 + 7.4+).
    Abstração universal de origens via resolução declarativa de URLs dinâmicas.

.DESCRIPTION
    Componente especializado em resolver endpoints dinâmicos a partir de APIs remotas
    (JSON, YAML, XML) sem a necessidade de parsing heurístico ou scraping.
    Permite que manifestos definam URLs que se auto-atualizam via navegação de objetos.

    Pense num Document.querySelector para APIs: que funcione em JSON/YAML/XML, com suporte a filtros
    e índices, e que retorne strings (URLs ou metadados) - é isso que esta biblioteca pretende ser.

    SINTAXE DSL (ESTRUTURA NAVEGACIONAL):
    - Padrão Base: ${"URL_API"}.path.subcampo[index].valor
    - Delimitadores: URL de origem obrigatoriamente entre ${"..."} ou ${'...'}.
    - Deep Nesting: Suporta acesso a membros (.campo) e índices de arrays ([0]).
    - Hibridismo: Compatível com strings de metadados (ex: ".exe,x64 | ${DSL}").
    - Deve resolver também indices semânticos, ex.: [@attr="img"] e [@attr='img']
      onde "attr" indica o nome de qualquer atributo (ex. src, name, href...) que deve
      casar com o valor de exemplo 'img', DSL retorna a primeira ocorrência de casar.

    PIPELINE DE RESOLUÇÃO:
    1. DETECÇÃO: Identificação de expressões DSL via 'has_parser_expression'.
    2. FETCH: Requisição remota com identificação automática de tipo (JSON/YAML/XML).
    3. NAVEGAÇÃO: Resolução determinística do path sobre o objeto retornado.
    4. CONVERSÃO: Retorno obrigatório do valor final como [string] de URL.
    5. Encadeamento/Aninhamento/Profundidade: Suporte a até MAX_DSL_DEPTH e MAX_DSL_CHAINING níveis de aninhamento
       de expressões DSL limitado a um timeout por demanda inicial (conjunto total de resoluções aninhadas+encadeadas) de MAX_DSL_RESOLUTION_TIMEOUT e
       timeout global (todas as resoluções do runtime) de MAX_GLOBAL_TIMEOUT.

    GESTÃO DE CACHE & PERFORMANCE:
    - Escopo: Cache em memória persistente na sessão (__PARSER_CACHE).
    - TTL (Time-To-Live): CACHE_TTL_SECONDS segundos por entrada (URL + Path).
    - Objetivo: Minimização de tráfego e latência em execuções repetitivas.

    RESTRIÇÕES ESPECÍFICAS (HARD RULES):
    - ❌ VEDAÇÃO: Proibido parsing de HTML ou técnicas de Scraping.
    - ❌ VEDAÇÃO: Proibida execução de código arbitrário (Bloqueio de Invoke-Expression).
    - ❌ VEDAÇÃO: Proibido encadeamento de múltiplas expressões DSL (limitar depth em MAX_DSL_DEPTH).
    - ❌ VEDAÇÃO: Operação estritamente de leitura (Idempotência HTTP GET).

    FAIL-SAFE & TRATAMENTO DE ERROS:
    - Falhas (ERROR_HTTP, ERROR_TIMEOUT, ERROR_INVALID_PATH) retornam obrigatoriamente $null.
    - Isolamento: Erros de parsing não devem interromper o fluxo do Orquestrador.
    - Log: Erros registrados via 'show_message' ou callback de telemetria.

.NOTES
    ================================================================================
    REGRAS DE NEGÓCIO GLOBAIS DO PROJETO
    POWERSHELL MISSION-CRITICAL FRAMEWORK - ESPECIFICAÇÃO DE EXECUÇÃO
    ================================================================================

    [CAPACIDADES GERAIS]
    Orquestração determinística, resiliente e idempotente para Windows.
    Compatibilidade Dual-Engine (5.1 + 7.4+) em contextos SYSTEM, WINPE e USER.

    [ESTILO, DESIGN & RASTREABILIDADE]
    - Design: Imutabilidade, Baixo Acoplamento e suporte a camelCase/snake_case.
    - Rastreabilidade Diff-Friendly: Alterações de código minimalistas otimizados
                                     para desempenho aliado a análise visual
                                     de mudanças.

    [CAPACIDADES TÉCNICAS (REAPROVEITÁVEIS)]
    - COMPATIBILIDADE: Identificação de versão/subversão para comandos adequados.
    - RESILIÊNCIA: Retry com backoff progressivo e múltiplas formas de tentativa.
                   Controlado por RETRY_MAX_ATTEMPTS, RETRY_BACKOFF_BASE_MS e RETRY_BACKOFF_MAX_MS.
    - OFFLINE-FIRST: Lógica global de priorização de recursos locais vs rede.
                     configurável para Online-FIRST.
    - DETERMINISMO: Validação de estado real pós-operação (não apenas ExitCode).

    [EVENTOS & TELEMETRIA (CALLBACK)]
    - DESACOPLAMENTO: Script não gerencia arquivos de log ou console diretamente,
                      salvo se explicitamente definido.
    - OBRIGATORIEDADE: Telemetria via ScriptBlock [callback($msg, $type)]
                       salvo se explicitamente definido.
    - TIPAGEM DE MENSAGEM (Parâmetro 2):
        - [t] Title: Título de etapa ou seções principais.
        - [l] Log: Registro padrão de fluxo e operações.
        - [i] Info: Detalhes informativos ou diagnósticos.
        - [w] Warn: Alertas de falhas não críticas ou retentativas.
        - [e] Error: Falhas críticas que exigem atenção ou interrupção.

    [REGRAS DE ARQUITETURA]
    - ISOLAMENTO: Mutex Global obrigatório para prevenir paralelismo.
    - MODULARIDADE: Baseado em micro-funções especialistas e reutilizáveis.
    - SINCRO: Execução 100% síncrona, bloqueante e sequencial:
      * Garantia de execução totalmente síncrona ou assíncrona predeterminada
        >> Atomicidade com Flexibilidade Controlada
          - Por padrão, o processo é tratado como um bloco síncrono e indivisível para
            eliminar lacunas de etapa e garantir a integridade lógica do sistema.
          - A assincronia interna é permitida apenas em caráter excepcional e sob
            rigorosa validação de segurança (thread-safety), devendo ser aplicada
            exclusivamente onde não houver dependência de estado entre tarefas.
          - A estratégia preferencial de performance reside no Orquestrador, que pode
            paralelizar múltiplos DSLs em instâncias distintas, preservando o
            determinismo e o isolamento de cada script individual.

    - ESTADO: Barreira de consistência (DISM/CBS) para operações de sistema.
    - NATIVO: Uso estrito de comandos nativos do OS, salvo exceção declarada.

    [DIRETRIZES DE IMPLEMENTAÇÃO]
    - IDEMPOTÊNCIA: Seguro para múltiplas execuções no mesmo ambiente.
    - HEADLESS: Operação plena sem interface gráfica ou interação de usuário.
    - TIMEOUT: Limites controlados:
        * Execução: MAX_EXECUTION_TIMEOUT
        * Rede: MAX_NETWORK_TIMEOUT
        * DSL: MAX_DSL_RESOLUTION_TIMEOUT
        * Global: MAX_GLOBAL_TIMEOUT

    [RESTRIÇÕES / VEDAÇÕES]
    - Não prosseguir com sistema em estado inconsistente ou pendente.
    - Não assumir conectividade de rede (Offline-First por padrão)
      configurável para Online-FIRST.
    - Não depender de módulos externos ou bibliotecas não nativas.
    - Não executar etapas sem validação de sucesso posterior.

    [ESTRUTURA DE EXECUÇÃO]
    1. Inicialização segura (ExecutionPolicy, TLS, Context Check).
    2. Garantia de instância única (Global Mutex).
    3. Validação de pré-requisitos e pilha de manutenção do SO.
    4. Orquestração modular com validação individual de cada micro-função.
    5. Finalização auditável com log rastreável e saída determinística.

    [INVOCAÇÃO]
    O script sempre auto identifica se foi importado ou executado:
    1. Se executado diretamente executa função main repassando parâmetros
       recebidos por linha de comando ou variáveis de ambiente.
    2. Se importado expõe as funções públicas para serem chamadas por outros
       scripts sem executar nada.

.COMPONENT
    Abstração de APIs, Resolutor de URLs e Parser de Dados Estruturados.
    Foco: Abstração Universal de Origens e Determinismo de Endpoints.
"""

# =========================
# CONSTANTS
# =========================

MAX_DSL_DEPTH = 5
MAX_DSL_CHAINING = 3

MAX_EXECUTION_TIMEOUT = 90
MAX_NETWORK_TIMEOUT = 30
MAX_DSL_RESOLUTION_TIMEOUT = 45
MAX_GLOBAL_TIMEOUT = 300

CACHE_TTL_SECONDS = 60
CACHE_MAX_ENTRIES = 512

RETRY_MAX_ATTEMPTS = 3
RETRY_BACKOFF_BASE_MS = 200
RETRY_BACKOFF_MAX_MS = 2000

QUERY_MAX_LENGTH = 2048
QUERY_MAX_STEPS = 64
QUERY_MAX_RECURSIVE_DEPTH = 32
QUERY_MAX_VISITED_NODES = 10000
QUERY_MAX_RESULTS = 1024
QUERY_MAX_FILTERS = 32
QUERY_MAX_LITERAL_LENGTH = 512
QUERY_REGEX_WORK = 8_000_000

ERROR_HTTP = 'HTTP_ERROR'
ERROR_TIMEOUT = 'TIMEOUT_EXCEEDED'
ERROR_INVALID_PATH = 'INVALID_PATH'
ERROR_PARSE_FAILURE = 'PARSE_FAILURE'

# =========================
# IMPORTS (NATIVOS)
# =========================

import base64
import json
import re
import threading
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from typing import Any, Callable, Mapping
from urllib.parse import urlencode, urlparse
from urllib.error import URLError
from urllib.request import HTTPErrorProcessor, HTTPRedirectHandler, Request, build_opener, urlopen

try:
    import yaml

    _YAML_AVAILABLE = True
except Exception:
    _YAML_AVAILABLE = False

# =========================
# ESTADO GLOBAL
# =========================

__DSL_RUNTIME_START = datetime.utcnow()
__PARSER_CACHE = {}
__CACHE_LOCK = threading.Lock()
__MUTEX = threading.Lock()

# =========================
# UTIL
# =========================


def _now():
    return datetime.utcnow()


def _emit(msg, typ, callback):
    if callable(callback):
        try:
            callback(msg, typ)
        except Exception:
            pass  # PROTECAO: callback não deve quebrar fluxo


# =========================
# DETECÇÃO DSL
# =========================

_DSL_REGEX = re.compile(r'\$\{\s*(["\']).+?\1\s*\}')


def has_parser_expression(source):
    if not source:
        return False
    return bool(_DSL_REGEX.search(source)) or _extract_dsl(source) is not None


# =========================
# EXTRAÇÃO DSL
# =========================


def _extract_dsl(source):
    m = re.match(r'^\$\{\s*(["\'])(?P<url>.*?)\1', source)
    if not m:
        return None
    url = m.group('url')
    cursor = m.end()
    while cursor < len(source) and source[cursor].isspace():
        cursor += 1
    request = None
    if cursor < len(source) and source[cursor] == ';':
        close = _find_expression_close(source, cursor + 1)
        if close < 0:
            return None
        parameter = source[cursor + 1 : close].strip()
        if parameter.startswith('request='):
            parameter = parameter[len('request=') :].strip()
        elif not parameter.startswith('{'):
            return None
        try:
            request = _validate_request(json.loads(parameter))
        except Exception:
            return None
        cursor = close
    if cursor >= len(source) or source[cursor] != '}':
        return None
    path = source[cursor + 1 :]
    if not _is_selector_start(path):
        return None
    return {'url': url, 'path': path, 'request': request}


def _find_expression_close(source, start):
    depth, quote, escaped = 1, '', False
    for index in range(start, len(source)):
        character = source[index]
        if quote:
            if escaped:
                escaped = False
            elif character == '\\':
                escaped = True
            elif character == quote:
                quote = ''
        elif character == '"':
            quote = character
        elif character == '{':
            depth += 1
        elif character == '}':
            depth -= 1
            if depth == 0:
                return index
    return -1


def _validate_request(value):
    if not isinstance(value, dict) or set(value) - {
        'method', 'query', 'headers', 'body'
    }:
        raise ValueError('invalid request')
    method = value.get('method', 'GET')
    if method not in ('GET', 'POST', 'HEAD'):
        raise ValueError('invalid method')
    query = value.get('query', {})
    headers = value.get('headers', {})
    if not isinstance(query, dict) or not all(
        isinstance(item, (str, int, float, bool))
        for item in query.values()
    ):
        raise ValueError('invalid query')
    if not isinstance(headers, dict):
        raise ValueError('invalid headers')
    for name, item in headers.items():
        if name.lower() in {
            'host', 'content-length', 'connection', 'transfer-encoding'
        }:
            raise ValueError('blocked header')
        if not isinstance(item, str) and not (
            isinstance(item, dict)
            and set(item) == {'env'}
            and isinstance(item['env'], str)
        ):
            raise ValueError('invalid header')
    body = value.get('body')
    if body is not None:
        if method == 'GET' or not isinstance(body, dict):
            raise ValueError('invalid body')
        if body.get('encoding') not in ('json', 'form', 'text') or 'value' not in body:
            raise ValueError('invalid body')
    return {'method': method, 'query': query, 'headers': headers, 'body': body}


# =========================
# CACHE
# =========================


def _cache_get(key):
    with __CACHE_LOCK:
        entry = __PARSER_CACHE.get(key)
        if not entry:
            return None, False

        if _now() > entry['expire']:
            __PARSER_CACHE.pop(key, None)
            return None, False

        return entry[
            'value'
        ], True  # PRESERVADO: comportamento externo


def _cache_set(key, value):
    with __CACHE_LOCK:
        if len(__PARSER_CACHE) >= CACHE_MAX_ENTRIES:
            __PARSER_CACHE.clear()  # PROTECAO: evita crescimento descontrolado

        __PARSER_CACHE[key] = {
            'value': value,
            'expire': _now() + timedelta(seconds=CACHE_TTL_SECONDS),
            'is_null': value
            is None,  # PROTECAO: diferencia cache negativo
        }


# =========================
# FETCH
# =========================


def _sanitize_url(url, callback):
    try:
        clean = str(url).strip().strip('"\' ')
        parsed = urlparse(clean)

        if parsed.scheme not in ('http', 'https'):
            _emit('invalid url scheme', 'e', callback)
            return None

        return parsed.geturl()
    except Exception:
        _emit('invalid url', 'e', callback)
        return None


_PRIVATE_HEADERS = {'authorization', 'cookie', 'proxy-authorization', 'set-cookie', 'set-cookie2'}


def _build_request(url, options, env):
    parsed = urlparse(url)
    query = urlencode(options['query'])
    if query:
        url = parsed._replace(query='&'.join(filter(None, (parsed.query, query)))).geturl()
    headers = {'user-agent': 'Mozilla/5.0', 'accept': 'application/json'}
    private = set()
    for name, value in options['headers'].items():
        key = name.lower()
        if isinstance(value, dict):
            private.add(key)
            value = (env or {}).get(value['env'])
            if not isinstance(value, str):
                raise ValueError('missing environment value')
        if key in _PRIVATE_HEADERS:
            private.add(key)
        headers[key] = value
    data = None
    body = options.get('body')
    if body:
        if body['encoding'] == 'json':
            data = json.dumps(body['value'], separators=(',', ':')).encode()
            headers.setdefault('content-type', 'application/json')
        elif body['encoding'] == 'form':
            data = urlencode(body['value']).encode()
            headers.setdefault('content-type', 'application/x-www-form-urlencoded')
        else:
            data = str(body['value']).encode()
    method = options['method']
    if method == 'HEAD' and (private or body is not None):
        method = 'POST'
    return Request(url, data=data, headers=headers, method=method), private


class _MetadataStatus(HTTPErrorProcessor):
    """Disponibiliza inclusive 3xx/4xx/5xx sem seguir redirect ou consumir payload."""

    def http_response(self, request, response):
        return response

    https_response = http_response


def _fetch_metadata(url, options, env, callback):
    started = time.monotonic()
    try:
        clean = _sanitize_url(url, callback)
        if clean is None or urlparse(clean).username is not None:
            return None
        request, private = _build_request(clean, options, env)
        response = build_opener(_MetadataStatus()).open(request, timeout=MAX_NETWORK_TIMEOUT)
        try:
            final_url = urlparse(response.geturl())
            headers = {}
            for name, value in response.headers.items():
                key = name.lower()
                if key in _PRIVATE_HEADERS or key in private:
                    continue
                if not re.fullmatch(r"[!#$%&'*+.^_`|~0-9a-z-]+", key) or '\r' in value or '\n' in value:
                    continue
                headers[key] = f'{headers[key]}, {value}' if key in headers else value
            metadata = {
                'status': response.status,
                'url': final_url._replace(netloc=final_url.netloc.rsplit('@', 1)[-1],
                                          query='', fragment='').geturl(),
                'headers': headers,
                'redirected': False,
            }
            reason = getattr(response, 'reason', None)
            if isinstance(reason, str):
                metadata['statusText'] = reason
            if request.get_method() == 'HEAD' and response.status in (405, 501):
                _emit('HEAD unsupported by endpoint', 'w', callback)
        finally:
            try:
                response.close()
            except OSError:
                _emit('response close failed after headers', 'w', callback)
        elapsed = int((time.monotonic() - started) * 1000)
        _emit(f'metadata received, body skipped ({elapsed} ms)', 'i', callback)
        return metadata
    except TimeoutError:
        _emit('metadata request timed out', 'e', callback)
    except URLError as error:
        reason = 'metadata request timed out' if isinstance(error.reason, TimeoutError) else 'metadata request failed'
        _emit(reason, 'e', callback)
    except Exception:
        _emit('metadata request failed', 'e', callback)
    return None


def _fetch_raw(url, callback, request_options=None, env=None):
    url = _sanitize_url(url, callback)
    if not url:
        return None

    start = _now()

    request_options = request_options or {
        'method': 'GET', 'query': {}, 'headers': {}, 'body': None
    }

    def _method_urllib():
        req, sensitive = _build_request(url, request_options, env)
        if sensitive:
            class _NoRedirect(HTTPRedirectHandler):
                def redirect_request(self, *_args, **_kwargs):
                    return None

            response = build_opener(_NoRedirect()).open(
                req, timeout=MAX_NETWORK_TIMEOUT
            )
        else:
            response = urlopen(req, timeout=MAX_NETWORK_TIMEOUT)
        with response as resp:
            return resp.read().decode('utf-8', errors='replace')

    methods = [_method_urllib]

    for method in methods:
        for i in range(RETRY_MAX_ATTEMPTS):
            if (
                _now() - start
            ).total_seconds() > MAX_DSL_RESOLUTION_TIMEOUT:
                _emit('fetch timeout per demand', 'w', callback)
                break

            try:
                result = method()
                if result and str(result).strip():
                    return result
            except Exception:
                _emit(f'fetch retry [{i}] {url}', 'w', callback)
                delay = min(
                    RETRY_BACKOFF_BASE_MS * (i + 1),
                    RETRY_BACKOFF_MAX_MS,
                )
                time.sleep(delay / 1000.0)

    _emit(f'fetch failed {url}', 'e', callback)
    return None


# =========================
# PARSE
# =========================


def _parse_content(raw, callback):
    if raw is None:
        return None

    if not isinstance(raw, str):
        return raw

    if '<!DOCTYPE' in raw.upper():
        _emit('xml doctype forbidden', 'e', callback)
        return None

    # JSON
    try:
        return json.loads(raw)
    except Exception:
        pass

    # XML
    try:
        return ET.fromstring(raw)
    except Exception:
        pass

    # YAML
    if _YAML_AVAILABLE:
        try:
            return yaml.safe_load(raw)
        except Exception:
            pass

    message = 'parse failed' if _YAML_AVAILABLE else 'parse failed (YAML_UNAVAILABLE)'
    _emit(message, 'w', callback)
    return None


# =========================
# NAVEGAÇÃO
# =========================


def _is_selector_start(path):
    return bool(re.match(r'^(?:[.\[]|(?:first|all|count|exists)\()', path or ''))


class _SelectorError(ValueError):
    """Diagnóstico seguro sem caminho, valor ou mensagem interna do motor."""


def _compile_query_regex(pattern, flags, cache):
    """Compila com re somente o subconjunto cujo percurso admite limite prévio."""
    if flags not in ('', 'i', 'm', 'im', 'mi'):
        raise ValueError('invalid flags')
    options = (re.I if 'i' in flags else 0) | (re.M if 'm' in flags else 0)
    key = (pattern, options)
    if key in cache:
        return cache[key]

    # Excluir referências, modos locais e repetições contadas. Contar até
    # operadores escapados e em classes é conservador, sem reescrever o padrão.
    branches = pattern.count('?') + pattern.count('|')
    repeats = pattern.count('*') + pattern.count('+')
    if ('(?' in pattern or '{' in pattern or '}' in pattern or branches > 6
            or repeats > 1 or (repeats and ('(' in pattern or '?' in pattern))
            or re.search(r'\\[^nrtf.\\^$|?*+(){}\[\]-]', pattern)):
        raise ValueError('unsupported pattern')

    # Cada alternância ou opcional no máximo duplica caminhos. Uma única
    # repetição simples acrescenta no máximo n+1 comprimentos por posição.
    weight = (1 + len(pattern)) * (1 << branches)
    cache[key] = re.compile(pattern, options), weight, bool(repeats)
    return cache[key]


def _regex_matches(value, predicate, state):
    """Debita posições e caminhos da consulta antes de entrar no motor síncrono."""
    if type(value) is not str:
        return False
    engine, weight, repeated = predicate['term']
    positions = len(value) + 1
    state['work'] -= weight * positions * (positions if repeated else 1)
    if state['work'] < 0 or time.monotonic() >= state['deadline']:
        raise _SelectorError(f"REGEX_LIMIT regex {predicate['position']}")
    return engine.search(value) is not None


class _SelectorParser:
    def __init__(self, source):
        if len(source) > QUERY_MAX_LENGTH:
            raise _SelectorError('INVALID_PATH select 0')
        self.source = source.strip()
        self.offset = len(source) - len(source.lstrip())
        self.patterns = {}
        self.deadline = time.monotonic() + MAX_DSL_RESOLUTION_TIMEOUT
        self.cursor = 0
        self.filters = 0

    def parse(self):
        """Informa a posição no caminho original sem propagar o texto de entrada."""
        try:
            return self._parse_selector()
        except _SelectorError:
            raise
        except (ValueError, RecursionError):
            raise _SelectorError(f'INVALID_PATH select {self.offset + self.cursor}') from None

    def _parse_selector(self):
        mode = 'default'
        match = re.match(r'^(first|all|count|exists)\(', self.source)
        if match:
            mode = match.group(1)
            close = self._find_close(match.end() - 1)
            if close != len(self.source) - 1:
                raise ValueError('invalid function')
            self.offset += match.end()
            self.source = self.source[match.end():close]
            self.cursor = 0
        steps = self._parse_path()
        return {'mode': mode, 'steps': steps, 'deadline': self.deadline if self.patterns else None}

    def _parse_path(self):
        steps = []
        while self.cursor < len(self.source):
            if len(steps) >= QUERY_MAX_STEPS:
                raise ValueError('step limit')
            steps.append(self._parse_step())
        return steps

    def _parse_step(self):
        if self._consume('..'):
            return {'kind': 'recursive', 'target': self._parse_recursive_target()}
        if self._consume('.text()'):
            return {'kind': 'text'}
        if self._consume('.@'):
            return {'kind': 'attribute', 'name': self._parse_attribute_name()}
        if self._consume('.['):
            return {'kind': 'property', 'name': self._parse_quoted(']')}
        if self._consume('.'):
            return {'kind': 'property', 'name': self._parse_name()}
        if self._consume('[*]'):
            return {'kind': 'wildcard'}
        if self._peek() != '[':
            raise ValueError('unexpected token')
        step = self._parse_filter() if self._consume('[?(') else self._parse_index_or_legacy_filter()
        if step['kind'] != 'filter' or not self._consume('->') or self._consume('item'):
            return step
        if self._consume('name'):
            direction = 'name'
        else:
            self._expect('value')
            direction = 'value'
        predicate = step['predicate']
        if predicate['kind'] == 'not':
            raise ValueError('projection requires a positive predicate')
        self._require_member_path(predicate['path'], direction, predicate.get('direction') == 'name')
        return {'kind': 'project', 'predicate': predicate, 'direction': direction}

    @staticmethod
    def _require_member_path(path, direction='name', allow_self=True):
        """Aceita origem identificável. Texto não tem nome e @ pode nomear o elemento atual."""
        if not path and allow_self:
            return
        if path and (path[-1]['kind'] in ('property', 'wildcard', 'attribute', 'legacy')
                     or (direction == 'value' and path[-1]['kind'] == 'text')):
            return
        raise ValueError('expected named member')

    def _parse_recursive_target(self):
        if self._consume('@'):
            return {'kind': 'attribute', 'name': self._parse_attribute_name()}
        if self._consume('['):
            return {'kind': 'property', 'name': self._parse_quoted(']')}
        return {'kind': 'property', 'name': self._parse_name()}

    def _count_filter(self):
        """Compartilha o limite entre filtros legados, estruturais e aninhados."""
        self.filters += 1
        if self.filters > QUERY_MAX_FILTERS:
            raise ValueError('filter limit')

    def _parse_filter(self):
        """Valida o predicado completo antes de avaliar os dados."""
        self._count_filter()
        predicate = self._parse_predicate(0)
        self._skip_spaces()
        self._expect(')]')
        return {'kind': 'filter', 'predicate': predicate}

    def _parse_predicate(self, depth):
        if depth > QUERY_MAX_STEPS:
            raise ValueError('predicate depth limit')
        self._skip_spaces()
        if self._consume('!'):
            return {'kind': 'not', 'inner': self._parse_predicate(depth + 1)}
        if self._consume('('):
            inner = self._parse_predicate(depth + 1)
            self._skip_spaces()
            self._expect(')')
            return inner

        if self._consume('regex('):
            position = self.offset + self.cursor - len('regex(')
            try:
                predicate = self._parse_text_predicate('regex')
            except (ValueError, re.error, RecursionError, OverflowError):
                raise _SelectorError(f'INVALID_PATH regex {position}') from None
            predicate['position'] = position
            return predicate
        if self._consume('literal('):
            return self._parse_text_predicate('literal')
        if self._consume('token('):
            return self._parse_text_predicate('token')

        path = self._parse_relative_operand()
        operator = self._parse_operator()
        if not operator:
            return {'kind': 'exists', 'path': path}
        return {
            'kind': 'compare',
            'path': path,
            'operator': operator,
            'value': self._parse_scalar(),
        }

    def _parse_text_predicate(self, kind):
        self._skip_spaces()
        direction = 'name' if self._consume('name(') else 'value'
        wrapped = direction == 'name' or self._consume('value(')
        self._skip_spaces()
        path = self._parse_relative_operand()
        if wrapped:
            self._expect(')')
            self._skip_spaces()
        self._expect(',')
        self._skip_spaces()
        quote = self._peek()
        if quote not in ('"', "'"):
            raise ValueError('expected quoted term')
        term = self._parse_string(quote)
        if kind == 'token' and (not term or re.search(r'[ \t\f\r\n]', term)):
            raise ValueError('invalid token term')
        self._skip_spaces()
        if kind == 'regex':
            self._expect(',')
            self._skip_spaces()
            quote = self._peek()
            if quote not in ('"', "'"):
                raise ValueError('expected quoted flags')
            flags = self._parse_string(quote)
            self._skip_spaces()
            term = _compile_query_regex(term, flags, self.patterns)
        self._expect(')')
        if direction == 'name':
            self._require_member_path(path)
        return {'kind': kind, 'path': path, 'term': term, 'direction': direction}

    def _parse_relative_operand(self):
        self._expect('@')
        path = []
        self._skip_spaces()
        while self._peek() in ('.', '['):
            path.append(self._parse_step())
            if len(path) > QUERY_MAX_STEPS:
                raise ValueError('step limit')
            self._skip_spaces()
        return path

    def _parse_index_or_legacy_filter(self):
        """Conta apenas filtros v1, sem consumir o limite para índices."""
        self._expect('[')
        if self._consume('@'):
            self._count_filter()
            name = self._parse_name()
            self._expect('=')
            value = self._parse_scalar()
            self._expect(']')
            return {
                'kind': 'filter',
                'legacy': True,
                'predicate': {
                    'kind': 'compare',
                    'path': [{'kind': 'legacy', 'name': name}],
                    'operator': '=',
                    'value': value,
                },
            }
        digits = self._read_while(r'[0-9]')
        if not digits:
            raise ValueError('invalid index')
        self._expect(']')
        return {'kind': 'index', 'index': int(digits)}

    def _parse_scalar(self):
        self._skip_spaces()
        char = self._peek()
        if char in ('"', "'"):
            return self._parse_string(char)
        token = self._read_while(r'[^\]\)\s]')
        if len(token) > QUERY_MAX_LITERAL_LENGTH:
            raise ValueError('literal limit')
        if token == 'true':
            return True
        if token == 'false':
            return False
        if token == 'null':
            return None
        if re.match(r'^-?(?:0|[1-9]\d*)(?:\.\d+)?$', token):
            return float(token) if '.' in token else int(token)
        raise ValueError('invalid scalar')

    def _parse_operator(self):
        for operator in ('>=', '<=', '!=', '=', '>', '<'):
            if self._consume(operator):
                return operator
        return ''

    def _parse_attribute_name(self):
        """Lê o nome expandido de atributo sem tratar a URI como caminho."""
        if not self._consume('{'):
            name = self._parse_name()
            if '{' in name or '}' in name:
                raise ValueError('invalid attribute')
            return name
        start = self.cursor - 1
        close = self.source.find('}', self.cursor)
        if close <= self.cursor or '{' in self.source[self.cursor:close]:
            raise ValueError('invalid namespace')
        self.cursor = close + 1
        local = self._read_while(r'[A-Za-z0-9_\-]')
        if not local or self.cursor - start > QUERY_MAX_LITERAL_LENGTH:
            raise ValueError('invalid attribute')
        return self.source[start:self.cursor]

    def _parse_name(self):
        name = self._read_while(r'[A-Za-z0-9_:\-${}]')
        if not name or len(name) > QUERY_MAX_LITERAL_LENGTH:
            raise ValueError('invalid name')
        return name

    def _parse_quoted(self, close):
        quote = self._peek()
        if quote not in ('"', "'"):
            raise ValueError('invalid quote')
        value = self._parse_string(quote)
        self._expect(close)
        return value

    def _parse_string(self, quote):
        self._expect(quote)
        value = ''
        while self.cursor < len(self.source):
            char = self.source[self.cursor]
            self.cursor += 1
            if char == quote:
                if len(value) > QUERY_MAX_LITERAL_LENGTH:
                    raise ValueError('literal limit')
                return value
            if char == '\\':
                if self.cursor >= len(self.source):
                    raise ValueError('invalid escape')
                nxt = self.source[self.cursor]
                self.cursor += 1
                if nxt not in (quote, '\\'):
                    raise ValueError('invalid escape')
                value += nxt
            else:
                value += char
        raise ValueError('unclosed string')

    def _find_close(self, open_index):
        depth, quote, escaped = 0, '', False
        for index in range(open_index, len(self.source)):
            char = self.source[index]
            if quote:
                if escaped:
                    escaped = False
                elif char == '\\':
                    escaped = True
                elif char == quote:
                    quote = ''
            elif char in ('"', "'"):
                quote = char
            elif char == '(':
                depth += 1
            elif char == ')':
                depth -= 1
                if depth == 0:
                    return index
        return -1

    def _read_while(self, pattern):
        start = self.cursor
        while self.cursor < len(self.source) and re.match(pattern, self.source[self.cursor]):
            self.cursor += 1
        return self.source[start:self.cursor]

    def _skip_spaces(self):
        self._read_while(r'\s')

    def _consume(self, token):
        if not self.source.startswith(token, self.cursor):
            return False
        self.cursor += len(token)
        return True

    def _expect(self, token):
        if not self._consume(token):
            raise ValueError(f'expected {token}')

    def _peek(self):
        return self.source[self.cursor] if self.cursor < len(self.source) else ''


def _is_scalar(value):
    """Reconhece apenas escalares nativos sem consultar __class__ do dado."""
    kind = type(value)
    return value is None or kind is str or kind is int or kind is float or kind is bool


def _is_data(value):
    """Aceita coleções com armazenamento nativo, sem atributos de instância."""
    return (_is_scalar(value) or issubclass(type(value), (dict, list))
            or type(value) is ET.Element)


def _own_items(node, state, name=None):
    """Lê os pares nativos sem índices, igualdade de chaves externas ou métodos virtuais."""
    for key, value in dict.items(node):
        _visit(state)
        if type(key) is not str or key in ('__proto__', 'prototype', 'constructor'):
            continue
        if (name is None or key == name) and _is_data(value):
            yield key, value
            if name is not None:
                return


def _evaluate_selector(data, compiled):
    """Usa o seletor pré-validado sem recompilar após o transporte."""
    state = {'visited': 0, 'tokens_by_text': {}, 'work': QUERY_REGEX_WORK,
             'deadline': compiled['deadline']}
    current = [data] if _is_data(data) else []
    for step in compiled['steps']:
        current = _apply_step(current, step, state)
    if not any(step['kind'] == 'project' for step in compiled['steps']):
        current = _dedupe(current)
    result = _materialize(current, compiled['mode'])
    if state['deadline'] is not None and time.monotonic() >= state['deadline']:
        raise _SelectorError('TIMEOUT_EXCEEDED select')
    return result


def _apply_step(nodes, step, state):
    """Aplica um passo à sequência ordenada, limitando o resultado antes de deduplicar."""
    result = []
    for node in nodes:
        _visit(state)
        kind = step['kind']
        if kind == 'legacy':
            kind = 'attribute' if type(node) is ET.Element else 'property'
        if kind == 'property':
            result.extend(_select_property(node, step['name'], state))
        elif kind == 'attribute':
            value = _select_attribute(node, step['name'], state)
            if value is not None:
                result.append(value)
        elif kind == 'text':
            value = _select_text(node, state)
            if value is not None:
                result.append(value)
        elif kind == 'index':
            if issubclass(type(node), list) and step['index'] < list.__len__(node):
                value = list.__getitem__(node, step['index'])
                if _is_data(value):
                    result.append(value)
        elif kind == 'wildcard':
            result.extend(_select_children(node, state))
        elif kind in ('filter', 'project'):
            # O elemento XML já é o candidato. Somente uma sequência requer expansão.
            candidates = _select_children(node, state) if issubclass(type(node), list) else [node]
            for candidate in candidates:
                if kind == 'project':
                    _project_members(candidate, step, state, result)
                elif _matches_predicate(candidate, step['predicate'], state):
                    result.append(candidate)
                    # Em v1, interromper a lista atual. Irmãos XML já chegam expandidos.
                    if step.get('legacy'):
                        if type(candidate) is ET.Element:
                            return result
                        break
        elif kind == 'recursive':
            result.extend(_select_recursive(node, step['target'], state, 0))
        if len(result) > QUERY_MAX_RESULTS:
            raise ValueError('result limit')
    return result


def _matches_predicate(node, predicate, state):
    """Avalia o predicado no escopo de um candidato."""
    if predicate['kind'] == 'not':
        return not _matches_predicate(node, predicate['inner'], state)
    if predicate.get('direction') == 'name':
        members = _select_members(node, predicate['path'], state)
        return any(_matches_member_value(key, predicate, state) for key, _ in members)
    values = [node]
    for step in predicate['path']:
        values = _apply_step(values, step, state)
    if predicate['kind'] == 'exists':
        return bool(values)
    return any(_matches_member_value(value, predicate, state) for value in values)


def _matches_member_value(value, predicate, state):
    """Compara nome ou dado sem converter objetos."""
    if type(value) is ET.Element:
        value = _xml_text(value, state)
    if predicate['kind'] == 'regex':
        return _regex_matches(value, predicate, state)
    if predicate['kind'] == 'literal':
        return type(value) is str and predicate['term'] in value
    if predicate['kind'] == 'token':
        if predicate['direction'] == 'name':
            return value == predicate['term']
        return _matches_token(value, predicate['term'], state)
    return _compare_scalar(value, predicate['operator'], predicate['value'])


def _select_members(node, path, state):
    """Enumera testemunhas com a identidade do proprietário e ordem de visita."""
    parents = [node]
    for step in path[:-1]:
        parents = _apply_step(parents, step, state)
    last = path[-1] if path else {'kind': 'self'}
    members, seen = [], set()
    for parent in parents:
        _visit(state)
        if id(parent) in seen:
            continue
        seen.add(id(parent))
        if type(parent) is ET.Element:
            pairs = _xml_members(parent, last, state)
        elif issubclass(type(parent), dict) and last['kind'] in ('property', 'wildcard', 'legacy'):
            pairs = _own_items(parent, state, last.get('name'))
        else:
            continue
        for item in pairs:
            if len(members) >= QUERY_MAX_RESULTS:
                raise ValueError('result limit')
            members.append(item)
    return members


def _project_members(node, step, state, result):
    """Projeta o nome ou dado da mesma ocorrência que satisfez o filtro."""
    predicate = step['predicate']
    for key, value in _select_members(node, predicate['path'], state):
        subject = key if predicate.get('direction') == 'name' else value
        if predicate['kind'] != 'exists' and not _matches_member_value(subject, predicate, state):
            continue
        if len(result) >= QUERY_MAX_RESULTS:
            raise ValueError('result limit')
        if step['direction'] == 'name':
            result.append(key)
        elif type(value) is ET.Element:
            result.append(_xml_text(value, state))
        else:
            result.append(value)


def _matches_token(value, term, state):
    """Compara itens da lista ou tokens literais sem executar iteradores externos."""
    if issubclass(type(value), list):
        for member in list.__iter__(value):
            _visit(state)
            if type(member) is str and member == term:
                return True
        return False
    if type(value) is not str:
        return False
    cache = state['tokens_by_text']
    if value not in cache:
        tokens = set()
        for match in re.finditer(r'[^ \t\f\r\n]+', value):
            _visit(state)
            tokens.add(match.group())
        cache[value] = tokens
    return term in cache[value]


def _compare_scalar(actual, operator, expected):
    """Distingue booleanos de números e evita comparações de objetos."""
    if not _is_scalar(actual):
        return False
    numeric = type(actual) in (int, float) and type(expected) in (int, float)
    if operator in ('=', '!='):
        equal = (numeric or type(actual) is type(expected)) and actual == expected
        return equal if operator == '=' else not equal
    if not numeric:
        return False
    return {
        '>': actual > expected,
        '>=': actual >= expected,
        '<': actual < expected,
        '<=': actual <= expected,
    }[operator]


def _select_property(node, name, state):
    """Seleciona uma chave própria ou um elemento XML."""
    if issubclass(type(node), dict):
        return [value for _, value in _own_items(node, state, name)]
    if type(node) is ET.Element:
        return list(_xml_children(node, state, name))
    return []


def _xml_children(node, state, name=None):
    """Conserva os elementos em ordem. Nomes locais atravessam namespaces."""
    for child in node:
        _visit(state)
        if type(child) is not ET.Element or type(child.tag) is not str:
            continue
        tag = child.tag
        if name is None or tag == name or (tag.startswith('{') and tag.partition('}')[2] == name):
            yield child


def _xml_text(node, state):
    """Concatena texto misto em ordem documental, sem incluir a cauda do proprietário."""
    parts = []

    def collect(element, depth):
        """Limita a descida antes de ler texto de descendentes."""
        if depth > QUERY_MAX_RECURSIVE_DEPTH:
            raise ValueError('recursive limit')
        _visit(state)
        if type(element.text) is str:
            parts.append(element.text)
        for child in element:
            if type(child) is not ET.Element:
                raise ValueError('invalid xml node')
            if type(child.tag) is str:
                collect(child, depth + 1)
            if type(child.tail) is str:
                parts.append(child.tail)

    collect(node, 0)
    return ''.join(parts)


def _xml_members(node, last, state):
    """Distingue a tag, seus atributos, seus filhos e o texto sem nome."""
    kind = last['kind']
    if kind in ('attribute', 'legacy'):
        value = _select_attribute(node, last['name'], state)
        if value is not None:
            yield last['name'], value
    elif kind == 'text':
        yield None, _xml_text(node, state)
    elif kind == 'self':
        if type(node.tag) is str:
            yield node.tag, node
    else:
        for child in _xml_children(node, state, last.get('name')):
            yield child.tag, child


def _select_attribute(node, name, state):
    """Obtém o atributo exato, inclusive em notação expandida."""
    if type(node) is ET.Element:
        for key, value in dict.items(node.attrib):
            _visit(state)
            if type(key) is str and key == name and type(value) is str:
                return value
    return None


def _select_text(node, state):
    """Lê texto XML ou um escalar nativo."""
    if type(node) is ET.Element:
        return _xml_text(node, state)
    if node is not None and _is_scalar(node):
        return str(node)
    return None


def _select_children(node, state):
    """Percorre membros de dados sem métodos virtuais da coleção."""
    if issubclass(type(node), list):
        result = []
        for item in list.__iter__(node):
            _visit(state)
            if _is_data(item):
                result.append(item)
        return result
    if issubclass(type(node), dict):
        return [value for _, value in _own_items(node, state)]
    if type(node) is ET.Element:
        return list(_xml_children(node, state))
    return []


def _select_recursive(node, target, state, depth):
    """Visita descendentes respeitando a profundidade permitida."""
    if depth > QUERY_MAX_RECURSIVE_DEPTH:
        raise ValueError('recursive limit')
    result = list(_apply_step([node], target, state))
    for child in _select_children(node, state):
        result.extend(_select_recursive(child, target, state, depth + 1))
    return result


def _visit(state):
    """Interrompe a operação quando esgota o limite de visitas."""
    if state.get('deadline') is not None and time.monotonic() >= state['deadline']:
        raise _SelectorError('TIMEOUT_EXCEEDED select')
    state['visited'] += 1
    if state['visited'] > QUERY_MAX_VISITED_NODES:
        raise ValueError('visited limit')


def _dedupe(values):
    """Conserva a primeira ocorrência por identidade ou escalar tipado."""
    seen, result = set(), []
    for value in values:
        key = (type(value), value) if _is_scalar(value) else id(value)
        if key in seen:
            continue
        seen.add(key)
        result.append(value)
    return result


def _materialize(values, mode):
    """Copia somente os dados necessários antes de converter o resultado."""
    if mode == 'exists':
        return 'true' if values else 'false'
    if mode == 'count':
        return str(len(values))
    state = {'visited': 0}
    if mode == 'all' or (mode != 'first' and len(values) > 1):
        items = [_json_value(value, state, 0) for value in values]
        return json.dumps(items, separators=(',', ':'), sort_keys=True)
    if not values or values[0] is None:
        return None
    return str(_json_value(values[0], state, 0))


def _json_value(value, state, depth):
    """Materializa dados próprios com limites compartilhados entre as ocorrências."""
    if depth > QUERY_MAX_RECURSIVE_DEPTH:
        raise ValueError('recursive limit')
    if type(value) is ET.Element:
        return _xml_text(value, state)
    if issubclass(type(value), list):
        items = []
        for item in list.__iter__(value):
            _visit(state)
            items.append(_json_value(item, state, depth + 1) if _is_data(item) else None)
        return items
    if issubclass(type(value), dict):
        return {key: _json_value(item, state, depth + 1)
                for key, item in _own_items(value, state)}
    return value


def resolve_dsl_data(data, path, callback=None):
    """Resolve um path canônico sobre dado carregado e retorna texto ou None."""
    try:
        compiled = _SelectorParser(path).parse()
    except _SelectorError as error:
        _emit(str(error), 'e', callback)
        return None
    except Exception:
        _emit('INVALID_PATH select', 'e', callback)
        return None
    return _resolve_compiled(data, compiled, callback)


def _resolve_compiled(data, compiled, callback):
    """Preserva o retorno nulo e limita o diagnóstico aos códigos do seletor."""
    try:
        return _evaluate_selector(data, compiled)
    except _SelectorError as error:
        _emit(str(error), 'e', callback)
        return None
    except Exception:
        # PROTECAO: a fachada fail-safe não propaga exceção de navegação.
        _emit('INVALID_PATH select', 'e', callback)
        return None


# =========================
# RESOLVE DSL
# =========================


def resolve_parser_expression(
    source, callback=None, __depth=0, __chain=0, env=None
):
    global __DSL_RUNTIME_START

    if __depth > MAX_DSL_DEPTH:
        _emit('max depth reached', 'e', callback)
        return None

    if __chain > MAX_DSL_CHAINING:
        _emit('max chain reached', 'e', callback)
        return None

    matches = list(_DSL_REGEX.finditer(source))

    if len(matches) > MAX_DSL_CHAINING:
        _emit('dsl chain limit exceeded', 'e', callback)
        return None

    if len(matches) > 1:
        _emit('multiple DSL expressions not allowed', 'e', callback)
        return None

    dsl = _extract_dsl(source)
    if not matches and not dsl:
        if '${' in source:
            _emit('malformed DSL', 'e', callback)
            return None
        return source

    if not dsl:
        return None

    if (
        _now() - __DSL_RUNTIME_START
    ).total_seconds() > MAX_GLOBAL_TIMEOUT:
        _emit('global timeout reached', 'e', callback)
        return None

    try:
        compiled = _SelectorParser(dsl['path']).parse()
    except _SelectorError as error:
        _emit(str(error), 'e', callback)
        return None
    except (ValueError, RecursionError):
        _emit('INVALID_PATH select', 'e', callback)
        return None

    options = dsl.get('request')
    if options and options['method'] == 'HEAD':
        metadata = _fetch_metadata(dsl['url'], options, env, callback)
        if metadata is None:
            return None
        value = _resolve_compiled(metadata, compiled, callback)
        if value and has_parser_expression(value):
            _emit('nested DSL not allowed', 'e', callback)
            return None
        return value

    key = base64.b64encode(
        f'{dsl["url"]}::__::{dsl["path"]}::__::{json.dumps(dsl.get("request"), sort_keys=True)}'.encode()
    ).decode()

    cached, found = _cache_get(key)
    if found:
        return str(cached) if cached is not None else None

    raw = _fetch_raw(dsl['url'], callback, dsl.get('request'), env)
    if not raw:
        _cache_set(key, None)
        return None

    parsed = _parse_content(raw, callback)
    if not parsed:
        _cache_set(key, None)
        return None

    value = _resolve_compiled(parsed, compiled, callback)
    if value is None:
        _cache_set(key, None)
        return None

    if has_parser_expression(value):
        _emit('nested DSL not allowed', 'e', callback)
        return None

    _cache_set(key, value)

    return value


# =========================
# SUPERFÍCIE CANÔNICA MULTILINGUAGEM
# =========================


def hasParserExpression(source: str) -> bool:
    """Detecta DSL pela mesma assinatura pública dos demais bindings."""
    return has_parser_expression(source)


def resolveDslData(
    data: Any,
    path: str,
    callback: Callable[[str, str], None] | None = None,
) -> str | None:
    """Resolve dados pela ordem canônica data, path e callback opcional."""
    return resolve_dsl_data(data, path, callback)


def resolveParserExpression(
    source: str,
    options: Mapping[str, Any] | None = None,
    callback: Callable[[str, str], None] | None = None,
) -> str | None:
    """Resolve fonte pela ordem canônica source, options e callback."""
    normalized = dict(options or {})
    if set(normalized) - {'env'}:
        return None
    env = normalized.get('env')
    if env is not None and not isinstance(env, Mapping):
        return None
    return resolve_parser_expression(
        source,
        callback,
        env=dict(env) if env is not None else None,
    )


# =========================
# MAIN
# =========================


def main(source_input, callback=None):
    global __DSL_RUNTIME_START

    if not __MUTEX.acquire(timeout=5):
        _emit('mutex busy', 'w', callback)
        return None

    try:
        if not source_input:
            _emit('no input', 'w', callback)
            return None

        __DSL_RUNTIME_START = _now()
        return resolve_parser_expression(source_input, callback)

    except Exception as e:
        _emit(f'main failure: {str(e)}', 'e', callback)
        return None

    finally:
        __MUTEX.release()


# =========================
# AUTO-INVOCAÇÃO
# =========================

if __name__ == '__main__':
    import os
    import sys

    try:
        env_input = os.environ.get('DSL_INPUT')
        arg_input = sys.argv[1] if len(sys.argv) > 1 else None

        value = arg_input if arg_input else env_input

        if value:
            result = main(value)
            if result:
                print(result)
    except Exception:
        pass
