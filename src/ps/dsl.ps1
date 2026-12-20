#requires -version 5.1
<#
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

      1. PADRÃO BASE E ESCOPO
        A sintaxe DEVE seguir a estrutura sequencial: ${"MIXED_INPUT"[, `{OPÇÕES}`]}.PATH
        Onde [, `{OPÇÕES}`] é um componente facultativo destinado à parametrização de 
        requisições de rede (API) em ambiente cross-platform e cross-language.
        * MIXED_INPUT: é a URL, FILEPATH ou CONTEÚDO plano

      2. DELIMITADORES E LITERAIS
        2.1. MIXED_INPUT de Origem: DEVE ser encapsulada obrigatoriamente por aspas duplas ("..."), 
              aspas simples ('...') ou crases (`...`).
        2.2. Objeto de Opções: Se presente, DEVE ser obrigatoriamente envolvido em sua 
              totalidade por crases (ex: `{"method":"POST", "header": {"chave": "val"}}`).
        2.3. Delimitador de Escopo: Toda a instrução de origem DEVE estar contida em ${ }.

      3. NAVEGAÇÃO E DEEP NESTING
        3.1. Membros: O acesso a campos DEVE utilizar o operador ponto (.).
        3.2. Índices Numéricos: O acesso a coleções DEVE utilizar colchetes ([index]).
        3.3. Índices Semânticos: Suporte a seletores [@attr="valor"] ou [@attr='valor'].
              A DSL DEVE retornar a primeira ocorrência onde o atributo (ex: src, name, 
              href) corresponda exatamente ao valor literal fornecido.
        3.4. Coringas: Inclusão de seletores aderentes ao QuerySelector (*) para 
              casamento de padrões em chaves ou estruturas de dados.

      4. FUNCIONALIDADE DE BUSCA RECURSIVA (FIND)
        4.1. Definição: O método .find(query) PODE ser invocado a partir do ROOT ou de 
              qualquer nível do PATH.
        4.2. Comportamento: DEVE realizar busca em profundidade (não linear), localizando 
              a primeira estrutura que satisfaça a query, independentemente de estar 
              imediatamente aninhada ao ponto de invocação.
        4.3. Sintaxe de Busca: O argumento de .find() aceita qualquer especificação 
              válida de PATH ou seletor semântico.

      5. HIBRIDISMO E COMPATIBILIDADE
        5.1. Composição: A DSL DEVE permitir coexistência com strings de metadados.
              Exemplo: ".exe,x64 | ${"MIXED_INPUT"}.path.subcampo"
        5.2. Preservação: Literais externos à marcação ${ } DEVE ser mantidos intactos 
              durante a resolução da expressão.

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
#>

# =========================
# LIMITES DSL (CONTROLE)
# =========================
#region CONSTANTS

Set-Variable MAX_DSL_DEPTH              5    -Option Constant -Scope Script
Set-Variable MAX_DSL_CHAINING           3    -Option Constant -Scope Script

Set-Variable MAX_EXECUTION_TIMEOUT      90   -Option Constant -Scope Script
Set-Variable MAX_NETWORK_TIMEOUT        30   -Option Constant -Scope Script
Set-Variable MAX_DSL_RESOLUTION_TIMEOUT 45   -Option Constant -Scope Script
Set-Variable MAX_GLOBAL_TIMEOUT         300  -Option Constant -Scope Script

Set-Variable CACHE_TTL_SECONDS          60   -Option Constant -Scope Script
Set-Variable CACHE_MAX_ENTRIES          512  -Option Constant -Scope Script

Set-Variable RETRY_MAX_ATTEMPTS         3    -Option Constant -Scope Script
Set-Variable RETRY_BACKOFF_BASE_MS      200  -Option Constant -Scope Script
Set-Variable RETRY_BACKOFF_MAX_MS       2000 -Option Constant -Scope Script

Set-Variable QUERY_MAX_LENGTH           2048 -Option Constant -Scope Script
Set-Variable QUERY_MAX_STEPS            64   -Option Constant -Scope Script
Set-Variable QUERY_MAX_RECURSIVE_DEPTH  32   -Option Constant -Scope Script
Set-Variable QUERY_MAX_VISITED_NODES    10000 -Option Constant -Scope Script
Set-Variable QUERY_MAX_RESULTS          1024 -Option Constant -Scope Script
Set-Variable QUERY_MAX_FILTERS          32   -Option Constant -Scope Script
Set-Variable QUERY_MAX_LITERAL_LENGTH   512  -Option Constant -Scope Script
Set-Variable QUERY_REGEX_TIMEOUT_MS     100  -Option Constant -Scope Script

Set-Variable ERROR_HTTP                 'HTTP_ERROR'       -Option Constant -Scope Script
Set-Variable ERROR_TIMEOUT              'TIMEOUT_EXCEEDED' -Option Constant -Scope Script
Set-Variable ERROR_INVALID_PATH         'INVALID_PATH'     -Option Constant -Scope Script
Set-Variable ERROR_PARSE_FAILURE        'PARSE_FAILURE'    -Option Constant -Scope Script

#endregion

# init lazy (evita chamada antes da definição de função)
if (-not $script:__DSL_RUNTIME_START) {
  $script:__DSL_RUNTIME_START = [DateTime]::UtcNow
}
if (-not $script:__DSL_NULL) {
  $script:__DSL_NULL = [PSCustomObject]@{ __dslensNull = $true }
}

# =========================
# ESTADO GLOBAL (CACHE)
# =========================
try {
  if (-not $script:__PARSER_CACHE) {
    $script:__PARSER_CACHE = @{}
  }  
}
catch {
  <#Do this if a terminating exception happens#>
}

# =========================
# UTIL
# =========================
function _now {
  return [DateTime]::UtcNow
}
function _emit {
  param($msg, $type, $callback)
  if ($callback -and $callback -is [ScriptBlock]) {
    & $callback $msg $type
  }
}

# =========================
# DETECÇÃO DSL
# =========================
function has_parser_expression {
  param([string]$source)
  if (-not $source) { return $false }
  return ($source -match '\$\{\s*(["'']).+?\1\s*\}' -or $null -ne (_extract_dsl $source))
}

# =========================
# EXTRAÇÃO DSL
# =========================
function _extract_dsl {
  param([string]$source)

  if ($source -notmatch '^\$\{\s*(["''])(?<url>.*?)\1') {
    return $null
  }
  $url = $matches['url']
  $cursor = $matches[0].Length
  while ($cursor -lt $source.Length -and [char]::IsWhiteSpace($source[$cursor])) { $cursor++ }
  $request = $null
  if ($cursor -lt $source.Length -and $source[$cursor] -eq ';') {
    $depth = 1; $quote = [char]0; $escaped = $false; $close = -1
    for ($i = $cursor + 1; $i -lt $source.Length; $i++) {
      $char = $source[$i]
      if ($quote -ne [char]0) {
        if ($escaped) { $escaped = $false }
        elseif ($char -eq '\') { $escaped = $true }
        elseif ($char -eq $quote) { $quote = [char]0 }
      }
      elseif ($char -eq '"') { $quote = $char }
      elseif ($char -eq '{') { $depth++ }
      elseif ($char -eq '}') { $depth--; if ($depth -eq 0) { $close = $i; break } }
    }
    if ($close -lt 0) { return $null }
    $parameter = $source.Substring($cursor + 1, $close - $cursor - 1).Trim()
    if ($parameter.StartsWith('request=')) { $parameter = $parameter.Substring(8).Trim() }
    elseif (-not $parameter.StartsWith('{')) { return $null }
    try { $request = $parameter | ConvertFrom-Json -ErrorAction Stop } catch { return $null }
    $allowed = @('method', 'query', 'headers', 'body')
    if (@($request.PSObject.Properties.Name | Where-Object { $_ -notin $allowed }).Count -gt 0) { return $null }
    if (-not $request.method) { $request | Add-Member -NotePropertyName method -NotePropertyValue 'GET' }
    if ($request.method -notin @('GET', 'POST') -and $request.method -cne 'HEAD') { return $null }
    if ($request.body -and $request.method -eq 'GET') { return $null }
    if ($request.body -and $request.body.encoding -notin @('json', 'form', 'text')) { return $null }
    if ($request.method -ceq 'HEAD') {
      if ($request.PSObject.Properties['body'] -and ($request.body -isnot [pscustomobject] -or
          $request.body.encoding -cnotin @('json', 'form', 'text') -or -not $request.body.PSObject.Properties['value'])) { return $null }
      foreach ($field in @('query', 'headers')) {
        if ($request.PSObject.Properties[$field] -and $request.$field -isnot [pscustomobject]) { return $null }
      }
      foreach ($pair in $request.query.PSObject.Properties) {
        if ($null -eq $pair.Value -or ($pair.Value -isnot [string] -and $pair.Value -isnot [ValueType])) { return $null }
      }
      foreach ($pair in $request.headers.PSObject.Properties) {
        if ($pair.Value -isnot [string] -and ($pair.Value -isnot [pscustomobject] -or
            @($pair.Value.PSObject.Properties).Count -ne 1 -or $pair.Value.env -isnot [string])) { return $null }
      }
    }
    if ($request.headers) {
      foreach ($header in @($request.headers.PSObject.Properties)) {
        if ($header.Name.ToLowerInvariant() -in @('host', 'content-length', 'connection', 'transfer-encoding')) { return $null }
        if ($header.Value -isnot [string] -and -not $header.Value.env) { return $null }
      }
    }
    $cursor = $close
  }
  if ($cursor -ge $source.Length -or $source[$cursor] -ne '}') { return $null }
  $path = $source.Substring($cursor + 1)
  if (-not (_is_selector_start $path)) { return $null }
  return @{ url = $url; path = $path; request = $request }
}

# =========================
# CACHE
# =========================
function _cache_get {
  param($key, [ref]$found)

  $found.Value = $false

  if (-not $script:__PARSER_CACHE.ContainsKey($key)) {
    return $null
  }

  $entry = $script:__PARSER_CACHE[$key]

  if (-not $entry -or -not $entry.expire -or (_now) -gt $entry.expire) {
    $script:__PARSER_CACHE.Remove($key)
    return $null
  }

  $found.Value = $true
  return $entry.value
}

function _cache_set {
  param($key, $value)

  # PROTECAO: limita o estado de sessão conforme o contrato publicado.
  if ($script:__PARSER_CACHE.Count -ge $script:CACHE_MAX_ENTRIES) {
    $script:__PARSER_CACHE.Clear()
  }

  $script:__PARSER_CACHE[$key] = @{
    value  = $value
    expire = (_now).AddSeconds($script:CACHE_TTL_SECONDS) # FIX-BUG: respeita constante global
  }
}

# =========================
# FETCH (MULTI-ESTRATÉGIA)
# =========================
function _send_head_metadata {
  <#
    .SYNOPSIS
    Envia a requisição preparada uma vez e devolve status, URL pública e headers observáveis.
    .DESCRIPTION
    O retorno ocorre após os headers, inclusive em erro HTTP. A resposta é liberada no finally.
    Falhas antes dos headers geram diagnóstico sanitizado e retorno nulo.
  #>
  param([uri]$uri, [string]$method, [hashtable]$headers, $body, $contentType, [string[]]$privateNames, $callback)
  $timer = [Diagnostics.Stopwatch]::StartNew()
  $handler = $client = $message = $response = $null
  try {
    Add-Type -AssemblyName System.Net.Http -ErrorAction Stop
    if ('System.Net.Http.SocketsHttpHandler' -as [type]) {
      $handler = [Net.Http.SocketsHttpHandler]::new()
      $handler.MaxResponseDrainSize = 0
    } else {
      $handler = [Net.Http.HttpClientHandler]::new()
    }
    $handler.AllowAutoRedirect = $false
    $handler.UseCookies = $false
    $client = [Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds($script:MAX_NETWORK_TIMEOUT)
    $message = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($method), $uri)
    if ($null -ne $body) {
      $message.Content = [Net.Http.ByteArrayContent]::new([Text.Encoding]::UTF8.GetBytes([string]$body))
      if ($contentType -and -not $headers.ContainsKey('Content-Type')) {
        $message.Content.Headers.Add('Content-Type', [string]$contentType)
      }
    }
    foreach ($name in $headers.Keys) {
      $value = [string]$headers[$name]
      if ($value -match '[\r\n]') { throw 'invalid header' }
      if ($name -like 'Content-*' -and $null -ne $message.Content) {
        $message.Content.Headers.Add($name, $value)
      } else {
        $message.Headers.Add($name, $value)
      }
    }

    $response = $client.SendAsync($message, [Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
    # Nomes HTTP como "psobject" são chaves de dados, inclusive no Windows PowerShell.
    $visible = [Collections.Specialized.OrderedDictionary]::new([StringComparer]::Ordinal)
    $excluded = @('set-cookie', 'set-cookie2', 'authorization', 'proxy-authorization', 'cookie') + $privateNames
    $groups = @(,$response.Headers)
    if ($null -ne $response.Content) { $groups += ,$response.Content.Headers }
    foreach ($group in $groups) {
      foreach ($entry in $group) {
        $key = $entry.Key.ToLowerInvariant()
        if ($key -in $excluded) { continue }
        $value = $entry.Value -join ', '
        if ($value -match '[\r\n]') { continue }
        $visible[$key] = $value
      }
    }
    $finalUri = $response.RequestMessage.RequestUri
    $metadata = [pscustomobject]@{
      status = [int]$response.StatusCode
      url = $finalUri.GetLeftPart([UriPartial]::Path)
      headers = $visible
      redirected = $false
    }
    if ($null -ne $response.ReasonPhrase) {
      $metadata | Add-Member -NotePropertyName statusText -NotePropertyValue $response.ReasonPhrase
    }
    try {
      if ($method -eq 'HEAD' -and $metadata.status -in @(405, 501)) {
        _emit 'HEAD unsupported by endpoint' 'w' $callback | Out-Null
      }
      _emit ("Metadata received; body skipped ({0} ms)" -f $timer.ElapsedMilliseconds) 'i' $callback | Out-Null
    } catch {}
    return $metadata
  } catch {
    $reason = 'Metadata request failed'
    # HttpClient pode envolver o timeout em uma cadeia que termina em erro de socket.
    for ($cause = $_.Exception; $null -ne $cause; $cause = $cause.InnerException) {
      if ($cause -is [OperationCanceledException] -or $cause -is [TimeoutException] -or
          ($cause -is [Net.WebException] -and $cause.Status -eq [Net.WebExceptionStatus]::Timeout)) {
        $reason = 'Metadata request timed out'
        break
      }
    }
    try { _emit $reason 'e' $callback | Out-Null } catch {}
    return $null
  } finally {
    if ($null -ne $response) { $response.Dispose() }
    if ($null -ne $message) { $message.Dispose() }
    if ($null -ne $client) { $client.Dispose() }
    elseif ($null -ne $handler) { $handler.Dispose() }
  }
}

function _fetch_raw {
  param(
    [string]$url,
    [ScriptBlock]$callback,
    $requestOptions,
    [hashtable]$envValues
  )

  $methodName = if ($requestOptions.method) { $requestOptions.method } else { 'GET' }
  $headers = @{ "User-Agent" = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"; "Accept" = "application/json" }
  if ($requestOptions.headers) {
    foreach ($header in @($requestOptions.headers.PSObject.Properties)) {
      if ($header.Value -is [string]) { $headers[$header.Name] = $header.Value }
      elseif ($envValues -and $envValues.ContainsKey($header.Value.env)) {
        $resolved = $envValues[$header.Value.env]
        if ($methodName -ceq 'HEAD' -and $resolved -isnot [string]) { return $null }
        $headers[$header.Name] = $resolved
      }
      else { return $null }
    }
  }
  if ($requestOptions.query) {
    $pairs = @($requestOptions.query.PSObject.Properties | ForEach-Object { "$([uri]::EscapeDataString($_.Name))=$([uri]::EscapeDataString([string]$_.Value))" })
    if ($pairs.Count) {
      if ($methodName -ceq 'HEAD') {
        $builder = [UriBuilder]::new($url)
        $prefix = $builder.Query.TrimStart('?')
        $builder.Query = (@($prefix, ($pairs -join '&')) | Where-Object { $_ }) -join '&'
        $url = $builder.Uri.AbsoluteUri
      } else {
        $url += $(if ($url.Contains('?')) { '&' } else { '?' }) + ($pairs -join '&')
      }
    }
  }
  $bodyValue = $null; $contentType = $null
  $hasSensitiveHeader = @($headers.Keys | Where-Object { $_ -match '^(?i:Authorization|Cookie|Proxy-Authorization)$' }).Count -gt 0
  if ($requestOptions.body) {
    if ($requestOptions.body.encoding -eq 'json') {
      $bodyValue = if ($methodName -ceq 'HEAD') {
        ConvertTo-Json -InputObject $requestOptions.body.value -Compress -Depth 20
      } else { $requestOptions.body.value | ConvertTo-Json -Compress -Depth 20 }
      $contentType = 'application/json'
    }
    elseif ($requestOptions.body.encoding -eq 'form') { $bodyValue = @($requestOptions.body.value.PSObject.Properties | ForEach-Object { "$([uri]::EscapeDataString($_.Name))=$([uri]::EscapeDataString([string]$_.Value))" }) -join '&'; $contentType = 'application/x-www-form-urlencoded' }
    else { $bodyValue = [string]$requestOptions.body.value }
  }
  if ($methodName -ceq 'HEAD') {
    $uri = $null
    if (-not [uri]::TryCreate($url, [UriKind]::Absolute, [ref]$uri) -or
      $uri.Scheme -notin @('http', 'https') -or $uri.UserInfo) { return $null }
    $privateNames = @(
      foreach ($header in $requestOptions.headers.PSObject.Properties) {
        if ($header.Value -isnot [string] -or $header.Name -in @('Authorization', 'Cookie', 'Proxy-Authorization', 'Set-Cookie', 'Set-Cookie2')) {
          $header.Name
        }
      }
    )
    $wireMethod = if ($null -ne $requestOptions.body -or $privateNames.Count) { 'POST' } else { 'HEAD' }
    return _send_head_metadata -uri $uri -method $wireMethod -headers $headers -body $bodyValue -contentType $contentType -privateNames $privateNames -callback $callback
  }
  $primary = {
    $parameters = @{ Uri = $url; Method = $methodName; TimeoutSec = 15; Headers = $headers; ErrorAction = 'Stop' }
    if ($hasSensitiveHeader) { $parameters.MaximumRedirection = 0 }
    if ($null -ne $bodyValue) { $parameters.Body = $bodyValue }
    if ($contentType) { $parameters.ContentType = $contentType }
    Invoke-RestMethod @parameters
  }
  $methods = @($primary)
  if ($methodName -eq 'GET' -and -not $requestOptions) { $methods += @(
    {
      if ($PSVersionTable.PSVersion.Major -lt 6) {
        Invoke-WebRequest -Uri $url -Method GET -TimeoutSec 15 -UseBasicParsing -Headers @{ "User-Agent" = "Mozilla/5.0 (Windows NT; DSLParser)" } -ErrorAction Stop | Select-Object -ExpandProperty Content
      }
      else {
        Invoke-WebRequest -Uri $url -Method GET -TimeoutSec 15 -Headers @{ "User-Agent" = "Mozilla/5.0 (Windows NT; DSLParser)" } -ErrorAction Stop | Select-Object -ExpandProperty Content
      }
    }
    {
      $wc = New-Object System.Net.WebClient
      try {
        $wc.DownloadString($url)
      }
      finally {
        $wc.Dispose()
      }
    })
  }

  # sanitização + validação resiliente
  try {
    $cleanUrl = ($url -as [string]).Trim()

    # remove possíveis resíduos de parsing
    $cleanUrl = $cleanUrl -replace '[\s`"'' ]+$', ''
    $cleanUrl = $cleanUrl -replace '^[\s`"'' ]+', ''

    $uri = $null
    if (-not [System.Uri]::TryCreate($cleanUrl, [System.UriKind]::Absolute, [ref]$uri)) {
      _emit "invalid url parse" "e" $callback
      return $null
    }

    if (-not $uri.Scheme -or $uri.Scheme -notin @("http", "https")) {
      _emit "invalid url scheme" "e" $callback
      return $null
    }

    $url = $uri.AbsoluteUri
  }
  catch {
    _emit "invalid url" "e" $callback
    return $null
  }

  $start = _now
  foreach ($method in $methods) {
    for ($i = 0; $i -lt 3; $i++) {

      if (((_now) - $start).TotalSeconds -gt $script:MAX_DSL_RESOLUTION_TIMEOUT) {
        # FIX-BUG: constante correta
        _emit "fetch timeout per demand" "w" $callback
        break
      }
      try {
        $result = & $method
        if ($null -ne $result -and "$result".Trim().Length -gt 0) {
          return $result
        }
      }
      catch {
        _emit "fetch retry [$i] $url" "w" $callback
        Start-Sleep -Milliseconds (200 * ($i + 1))
      }
    }
  }

  _emit "fetch failed $url" "e" $callback
  return $null
}

# =========================
# PARSE (JSON/XML/YAML)
# =========================
function _parse_content {
  param(
    $raw,
    [ScriptBlock]$callback
  )

  if ($null -eq $raw) { return $null }

  # já objeto (Invoke-RestMethod)
  if ($raw -isnot [string]) {
    return $raw
  }

  if ($raw.ToUpperInvariant().Contains('<!DOCTYPE')) {
    _emit "xml doctype forbidden" "e" $callback
    return $null
  }

  # JSON
  try {
    return $raw | ConvertFrom-Json -ErrorAction Stop
  }
  catch {}

  # XML
  try {
    return [xml]$raw
  }
  catch {}

  # YAML (se disponível)
  if (-not $script:__YAML_AVAILABLE) {
    $script:__YAML_AVAILABLE = [bool](Get-Command ConvertFrom-Yaml -ErrorAction SilentlyContinue)
  }

  if ($script:__YAML_AVAILABLE) {
    try {
      return $raw | ConvertFrom-Yaml -ErrorAction Stop
    }
    catch {}
  }

  $message = if ($script:__YAML_AVAILABLE) { 'parse failed' } else { 'parse failed (YAML_UNAVAILABLE)' }
  try { [void](_emit $message 'w' $callback) } catch {}
  return $null
}

# =========================
# NAVEGAÇÃO
# =========================
function _navigate {
  param(
    $obj,
    [string]$path,
    [ScriptBlock]$callback
  )

  if (-not $path) { return $obj }

  $current = $obj
  $tokens = ($path -replace '^\.', '') -split '\.'

  foreach ($token in $tokens) {
    if ($null -eq $current) { return $null }

    # --- acesso seguro a propriedade ---
    function __get_prop($o, $name) {
      try {
        if ($o -is [System.Xml.XmlNode]) {
          # XML: tenta ChildNodes primeiro
          $nodes = $o.SelectNodes($name)
          if ($nodes -and $nodes.Count -gt 0) {
            return $nodes
          }
          # atributo XML
          if ($o.Attributes[$name]) {
            return $o.Attributes[$name].Value
          }
        }

        try {
          return $o.PSObject.Properties[$name].Value
        }
        catch {
          return $null
        }
      }
      catch {
        return $null
      }
    }

    # índice numérico
    # índice numérico (com ou sem propriedade)
    if ($token -match '^(.+?)\[(\d+)\]$' -or $token -match '^\[(\d+)\]$') {

      if ($matches.Count -eq 3) {
        $name = $matches[1]
        $idx = [int]$matches[2]
        $current = __get_prop $current $name
      }
      else {
        $idx = [int]$matches[1]
      }

      if ($null -eq $current) { return $null }

      if ($current -is [System.Collections.IEnumerable] -and $current -isnot [string]) {
        $arr = @($current)
        if ($idx -ge $arr.Count) { return $null }
        $current = $arr[$idx]
      }
      else {
        return $null
      }
    }

    # filtro semântico (com ou sem propriedade)
    elseif ($token -match '^(.+?)\[@(.+?)=["''](.+?)["'']\]$' -or $token -match '^\[@(.+?)=["''](.+?)["'']\]$') {

      if ($matches.Count -eq 4) {
        $name = $matches[1]
        $attr = $matches[2]
        $val = $matches[3]
        $current = __get_prop $current $name
      }
      else {
        $attr = $matches[1]
        $val = $matches[2]
      }

      if ($null -eq $current) { return $null }

      if ($current -is [System.Collections.IEnumerable] -and $current -isnot [string]) {
        $found = $false

        foreach ($item in @($current)) {
          try {
            $v = $null
            try {
              if ($item -is [System.Xml.XmlNode] -and $item.Attributes[$attr]) {
                $v = $item.Attributes[$attr].Value
              }
              else {
                $v = $item.PSObject.Properties[$attr].Value
              }
            }
            catch {}

            if ($null -ne $v -and [string]$v -eq $val) {
              $current = $item
              $found = $true
              break
            }
          }
          catch {}
        }

        if (-not $found) { return $null }
      }
      else {
        return $null
      }
    }

    # acesso simples
    else {
      $current = __get_prop $current $token
      if ($null -eq $current) { return $null }
    }
  }

  return $current
}

# =========================
# SELETORES V3
# =========================
function _is_selector_start {
  param([string]$path)
  return ($path -match '^(?:[\.\[]|(?:first|all|count|exists)\()')
}

function _new_parser {
  param([string]$source)
  return @{ source = $source.Trim(); cursor = 0; filters = 0 }
}

function _parser_peek { param($p) if ($p.cursor -lt $p.source.Length) { return [string]$p.source[$p.cursor] }; return "" }
function _parser_consume { param($p, [string]$token) if ($p.source.Substring($p.cursor).StartsWith($token)) { $p.cursor += $token.Length; return $true }; return $false }
function _parser_expect { param($p, [string]$token) if (-not (_parser_consume $p $token)) { throw "expected $token" } }
function _parser_read_while {
  param($p, [string]$pattern)
  $start = $p.cursor
  while ($p.cursor -lt $p.source.Length -and ([string]$p.source[$p.cursor]) -match "^$pattern$") { $p.cursor++ }
  return $p.source.Substring($start, $p.cursor - $start)
}
function _parser_skip_spaces { param($p) [void](_parser_read_while $p '\s') }

function _parse_selector {
  param([string]$source)
  # Contar a consulta completa antes de remover espaços e a função externa.
  if ($source.Length -gt $script:QUERY_MAX_LENGTH) { throw 'INVALID_PATH select 0' }
  $timer = [Diagnostics.Stopwatch]::StartNew()
  $mode = 'default'
  $path = $source.Trim()
  $offset = $source.Length - $source.TrimStart().Length
  if ($path -match '^(first|all|count|exists)\(') {
    $mode = $matches[1]
    $open = $matches[0].Length - 1
    $close = _find_selector_close $path $open
    if ($close -ne ($path.Length - 1)) { throw "INVALID_PATH select $offset" }
    $offset += $open + 1
    $path = $path.Substring($open + 1, $close - $open - 1)
  }
  $p = _new_parser $path
  $p.offset = $offset + $path.Length - $path.TrimStart().Length
  $p.patterns = [Collections.Hashtable]::new([StringComparer]::Ordinal)
  try { $steps = @(_parse_path $p) }
  catch {
    if ($_.Exception.Message -cmatch '\AINVALID_PATH regex [0-9]+\z') { throw }
    throw "INVALID_PATH select $($p.offset + $p.cursor)"
  }
  return @{ mode = $mode; steps = $steps; timer = $timer; regex = $p.patterns.Count -gt 0 }
}

function _find_selector_close {
  param([string]$source, [int]$open)
  $depth = 0; $quote = [char]0; $escaped = $false
  for ($i = $open; $i -lt $source.Length; $i++) {
    $char = $source[$i]
    if ($quote -ne [char]0) {
      if ($escaped) { $escaped = $false }
      elseif ($char -eq '\') { $escaped = $true }
      elseif ($char -eq $quote) { $quote = [char]0 }
    }
    elseif ($char -eq '"' -or $char -eq "'") { $quote = $char }
    elseif ($char -eq '(') { $depth++ }
    elseif ($char -eq ')') { $depth--; if ($depth -eq 0) { return $i } }
  }
  return -1
}

function _parse_path {
  param($p)
  $steps = New-Object System.Collections.ArrayList
  while ($p.cursor -lt $p.source.Length) {
    if ($steps.Count -ge $script:QUERY_MAX_STEPS) { throw 'step limit' }
    [void]$steps.Add((_parse_step $p))
  }
  return @($steps)
}

function _parse_step {
  param($p)
  if (_parser_consume $p '..') { return @{ kind = 'recursive'; target = (_parse_recursive_target $p) } }
  if (_parser_consume $p '.text()') { return @{ kind = 'text' } }
  if (_parser_consume $p '.@') { return @{ kind = 'attribute'; name = (_parse_attribute_name $p) } }
  if (_parser_consume $p '.[') { return @{ kind = 'property'; name = (_parse_quoted $p ']') } }
  if (_parser_consume $p '.') { return @{ kind = 'property'; name = (_parse_name $p) } }
  if (_parser_consume $p '[*]') { return @{ kind = 'wildcard' } }
  if ((_parser_peek $p) -ne '[') { throw "unexpected token" }
  $step = if (_parser_consume $p '[?(') { _parse_filter $p } else { _parse_index_or_legacy_filter $p }
  if ($step.kind -ne 'filter' -or -not (_parser_consume $p '->') -or (_parser_consume $p 'item')) { return $step }
  if (_parser_consume $p 'name') { $step.projection = 'name' }
  else { _parser_expect $p 'value'; $step.projection = 'value' }
  if ($step.predicate.kind -eq 'not') { throw 'projection requires a positive predicate' }
  _require_member_path $step.predicate.path $step.projection $step.predicate.byName
  return $step
}

function _parse_recursive_target {
  param($p)
  if (_parser_consume $p '@') { return @{ kind = 'attribute'; name = (_parse_attribute_name $p) } }
  if (_parser_consume $p '[') { return @{ kind = 'property'; name = (_parse_quoted $p ']') } }
  return @{ kind = 'property'; name = (_parse_name $p) }
}

# Compartilha o limite entre filtros legados, estruturais e aninhados.
function _count_filter {
  param($p)
  $p.filters++
  if ($p.filters -gt $script:QUERY_MAX_FILTERS) { throw "filter limit" }
}

# Valida o predicado completo antes de avaliar os dados.
function _parse_filter {
  param($p)
  _count_filter $p
  $predicate = _parse_predicate $p 0
  _parser_skip_spaces $p
  _parser_expect $p ')]'
  return @{ kind = 'filter'; predicate = $predicate }
}

function _parse_predicate {
  param($p, [int]$depth)
  if ($depth -gt $script:QUERY_MAX_STEPS) { throw "predicate depth limit" }
  _parser_skip_spaces $p
  if (_parser_consume $p '!') {
    return @{ kind = 'not'; inner = (_parse_predicate $p ($depth + 1)) }
  }
  if (_parser_consume $p '(') {
    $inner = _parse_predicate $p ($depth + 1)
    _parser_skip_spaces $p
    _parser_expect $p ')'
    return $inner
  }

  if (_parser_consume $p 'regex(') {
    $position = $p.offset + $p.cursor - 6
    try {
      $predicate = _parse_text_predicate $p 'regex'
      $predicate.position = $position
      return $predicate
    } catch {
      # A mensagem do motor pode incluir o padrão completo.
      throw "INVALID_PATH regex $position"
    }
  }
  if (_parser_consume $p 'literal(') { return _parse_text_predicate $p 'literal' }
  if (_parser_consume $p 'token(') { return _parse_text_predicate $p 'token' }
  $path = _parse_relative_operand $p
  $operator = _parse_operator $p
  if (-not $operator) { return @{ kind = 'exists'; path = $path } }
  return @{ kind = 'compare'; path = $path; operator = $operator; value = (_parse_scalar $p) }
}

function _parse_relative_operand {
  param($p)
  _parser_expect $p '@'
  $path = New-Object System.Collections.ArrayList
  _parser_skip_spaces $p
  while ((_parser_peek $p) -in @('.', '[')) {
    [void]$path.Add((_parse_step $p))
    if ($path.Count -gt $script:QUERY_MAX_STEPS) { throw "step limit" }
    _parser_skip_spaces $p
  }
  return ,$path
}

function _parse_text_predicate {
  param($p, [string]$kind)
  _parser_skip_spaces $p
  $byName = _parser_consume $p 'name('
  $wrapped = $byName -or (_parser_consume $p 'value(')
  _parser_skip_spaces $p
  $path = _parse_relative_operand $p
  if ($wrapped) {
    _parser_expect $p ')'
    _parser_skip_spaces $p
  }
  _parser_expect $p ','
  _parser_skip_spaces $p
  $quote = _parser_peek $p
  if ($quote -notin @('"', "'")) { throw "expected quoted term" }
  $term = _parse_string $p $quote
  if ($kind -eq 'token' -and (-not $term -or $term -match '[ \t\f\r\n]')) { throw "invalid token term" }
  _parser_skip_spaces $p
  if ($kind -eq 'regex') {
    _parser_expect $p ','
    _parser_skip_spaces $p
    $quote = _parser_peek $p
    if ($quote -notin @('"', "'")) { throw 'expected quoted flags' }
    $flags = _parse_string $p $quote
    _parser_skip_spaces $p
  }
  _parser_expect $p ')'
  if ($byName) { _require_member_path $path }
  if ($kind -eq 'regex') { $term = _compile_query_regex $p $term $flags }
  return @{ kind = $kind; path = $path; term = $term; byName = $byName }
}

function _compile_query_regex {
  # Perfil nativo comum a 5.1 e 7. Sem opções internas, referências ou extensões de grupos.
  param($p, [string]$pattern, [string]$flags)
  if ($flags -cnotmatch '\A(?:i?m?|mi)\z') { throw 'invalid flags' }
  $options = [Text.RegularExpressions.RegexOptions]::CultureInvariant
  if ($flags.Contains('i')) { $options = $options -bor [Text.RegularExpressions.RegexOptions]::IgnoreCase }
  if ($flags.Contains('m')) { $options = $options -bor [Text.RegularExpressions.RegexOptions]::Multiline }
  $key = [string][int]$options + ':' + $pattern
  if (-not $p.patterns.ContainsKey($key)) {
    # O motor valida a sintaxe. O perfil admite escapes de pontuação e controles comuns.
    $inClass = $false
    for ($i = 0; $i -lt $pattern.Length; $i++) {
      if ($pattern[$i] -eq '\') {
        $i++
        if ($i -ge $pattern.Length -or [string]$pattern[$i] -cnotmatch '^[nrtf.\\^$|?*+(){}\[\]-]$') { throw 'unsupported escape' }
      } elseif ($pattern[$i] -eq '[') { $inClass = $true }
      elseif ($pattern[$i] -eq ']') { $inClass = $false }
      elseif (-not $inClass -and $pattern[$i] -eq '(' -and $pattern[$i+1] -eq '?' -and $pattern[$i+2] -ne ':') {
        throw 'unsupported group'
      } elseif ($inClass -and $pattern[$i] -eq '-' -and $pattern[$i+1] -eq '[') {
        throw 'unsupported class subtraction'
      }
    }
    $limit = [TimeSpan]::FromMilliseconds($script:QUERY_REGEX_TIMEOUT_MS)
    $p.patterns[$key] = [regex]::new($pattern, $options, $limit)
  }
  return $p.patterns[$key]
}

function _require_member_path {
  param($path, $projection = 'name', $allowSelf = $true)
  if (-not $path.Count -and $allowSelf) { return }
  if ($path.Count -and ($path[-1].kind -in @('property', 'wildcard', 'attribute', 'legacy') -or
      ($path[-1].kind -eq 'text' -and $projection -eq 'value'))) { return }
  throw 'expected named member'
}

# Conta filtros v1 sem consumir o limite para índices.
function _parse_index_or_legacy_filter {
  param($p)
  _parser_expect $p '['
  if (_parser_consume $p '@') {
    _count_filter $p
    $name = _parse_name $p
    _parser_expect $p '='
    $value = _parse_scalar $p
    _parser_expect $p ']'
    return @{ kind = 'filter'; legacy = $true; predicate = @{ kind = 'compare'; path = @(@{ kind = 'legacy'; name = $name }); operator = '='; value = $value } }
  }
  $digits = _parser_read_while $p '[0-9]'
  if (-not $digits) { throw "invalid index" }
  _parser_expect $p ']'
  return @{ kind = 'index'; index = [int]$digits }
}

function _parse_operator {
  param($p)
  foreach ($operator in @('>=', '<=', '!=', '=', '>', '<')) {
    if (_parser_consume $p $operator) { return $operator }
  }
  return ''
}

function _parse_attribute_name {
  # A URI de um atributo expandido pode incluir pontos e barras.
  param($p)
  if (-not (_parser_consume $p '{')) {
    $name = _parse_name $p
    if ($name -match '[{}]') { throw 'invalid attribute' }
    return $name
  }
  $start = $p.cursor - 1
  $end = $p.source.IndexOf('}', $p.cursor)
  if ($end -le $p.cursor -or $p.source.Substring($p.cursor, $end - $p.cursor).Contains('{')) { throw 'invalid namespace' }
  $p.cursor = $end + 1
  $local = _parser_read_while $p '[A-Za-z0-9_\-]'
  if (-not $local -or $p.cursor - $start -gt $script:QUERY_MAX_LITERAL_LENGTH) { throw 'invalid attribute' }
  return $p.source.Substring($start, $p.cursor - $start)
}

function _parse_name {
  param($p)
  $name = _parser_read_while $p '[A-Za-z0-9_:\-${}]'
  if (-not $name -or $name.Length -gt $script:QUERY_MAX_LITERAL_LENGTH) { throw "invalid name" }
  return $name
}

function _parse_quoted {
  param($p, [string]$close)
  $quote = _parser_peek $p
  if ($quote -ne '"' -and $quote -ne "'") { throw "invalid quote" }
  $value = _parse_string $p $quote
  _parser_expect $p $close
  return $value
}

function _parse_string {
  param($p, [string]$quote)
  _parser_expect $p $quote
  $value = ''
  while ($p.cursor -lt $p.source.Length) {
    $char = [string]$p.source[$p.cursor]; $p.cursor++
    if ($char -eq $quote) {
      if ($value.Length -gt $script:QUERY_MAX_LITERAL_LENGTH) { throw "literal limit" }
      return $value
    }
    if ($char -eq '\') {
      if ($p.cursor -ge $p.source.Length) { throw "invalid escape" }
      $next = [string]$p.source[$p.cursor]; $p.cursor++
      if ($next -ne $quote -and $next -ne '\') { throw "invalid escape" }
      $value += $next
    }
    else { $value += $char }
  }
  throw "unclosed string"
}

function _parse_scalar {
  param($p)
  _parser_skip_spaces $p
  $char = _parser_peek $p
  if ($char -eq '"' -or $char -eq "'") { return _parse_string $p $char }
  $token = _parser_read_while $p '[^\]\)\s]'
  if ($token.Length -gt $script:QUERY_MAX_LITERAL_LENGTH) { throw "literal limit" }
  if ($token -eq 'true') { return $true }
  if ($token -eq 'false') { return $false }
  if ($token -eq 'null') { return $null }
  if ($token -match '^-?(?:0|[1-9]\d*)(?:\.\d+)?$') { return [double]$token }
  throw "invalid scalar"
}

function _evaluate_selector {
  param($data, $compiled)
  $state = @{ visited = 0; tokensByText = [Collections.Hashtable]::new([StringComparer]::Ordinal) }
  if ($compiled.regex) { $state.timer = $compiled.timer }
  # Uma sequência continua sendo um único nó até um passo selecionar seus itens.
  $current = ,$data
  $projected = $false
  foreach ($step in $compiled.steps) {
    $current = @(_apply_step $current $step $state)
    if ($step.projection) { $projected = $true }
  }
  if (-not $projected) { $current = @(_dedupe $current) }
  $value = _materialize $current $compiled.mode $state
  if ($state.timer -and $state.timer.Elapsed.TotalSeconds -ge $script:MAX_DSL_RESOLUTION_TIMEOUT) {
    throw 'TIMEOUT_EXCEEDED select'
  }
  return $value
}

# Aplica um passo aos nós em ordem, com limites compartilhados por consulta.
function _apply_step {
  param($nodes, $step, $state)
  $result = New-Object System.Collections.ArrayList
  foreach ($node in @($nodes)) {
    _visit $state
    $kind = $step.kind
    if ($kind -eq 'legacy') { $kind = if ($node -is [Xml.XmlElement]) { 'attribute' } else { 'property' } }
    switch ($kind) {
      'property' { foreach ($v in @(_select_property $node $step.name $state)) { [void]$result.Add($v) } }
      'attribute' { $v = _select_attribute $node $step.name $state; if ($null -ne $v) { [void]$result.Add($v) } }
      'text' { $v = _select_text $node $state; if ($null -ne $v) { [void]$result.Add($v) } }
      'index' { if ($node -is [System.Collections.IList] -and $step.index -lt $node.Count) { [void]$result.Add($node[$step.index]) } }
      'wildcard' { foreach ($v in @(_select_children $node $state)) { [void]$result.Add($v) } }
      'filter' {
        # O elemento selecionado já é o candidato. Apenas listas expandem seus itens.
        $candidates = ,$node
        if ($node -is [Collections.IList]) { $candidates = @(_select_children $node $state) }
        foreach ($candidate in $candidates) {
          if ($step.projection) { _project_members $candidate $step $state $result }
          elseif (_matches_predicate $candidate $step.predicate $state) {
            [void]$result.Add($candidate)
            # Em v1, interromper a lista atual. Irmãos XML já chegam expandidos.
            if ($step.legacy) {
              if ($candidate -is [Xml.XmlElement]) { return @($result) }
              break
            }
          }
        }
      }
      'recursive' { foreach ($v in @(_select_recursive $node $step.target $state 0)) { [void]$result.Add($v) } }
    }
    if ($result.Count -gt $script:QUERY_MAX_RESULTS) { throw "result limit" }
  }
  return @($result)
}

function _matches_predicate {
  param($node, $predicate, $state)
  if ($predicate.kind -eq 'not') { return (-not (_matches_predicate $node $predicate.inner $state)) }
  if ($predicate.byName) {
    foreach ($member in @(_select_members $node $predicate.path $state)) {
      if (_member_matches $member.name $predicate $state) { return $true }
    }
    return $false
  }
  $values = ,$node
  foreach ($step in $predicate.path) { $values = @(_apply_step $values $step $state) }
  if ($predicate.kind -eq 'exists') { return ($values.Count -gt 0) }
  foreach ($value in $values) {
    if (_member_matches $value $predicate $state) { return $true }
  }
  return $false
}

function _member_matches {
  param($value, $predicate, $state)
  if ($value -is [Xml.XmlElement]) { $value = _select_text $value $state }
  if ($predicate.kind -eq 'regex') {
    if ($value -isnot [string]) { return $false }
    # Reservar o timeout completo de uma chamada dentro do orçamento da consulta.
    if ($state.timer.Elapsed.TotalMilliseconds + $script:QUERY_REGEX_TIMEOUT_MS -ge 1000 * $script:MAX_DSL_RESOLUTION_TIMEOUT) {
      throw "TIMEOUT_EXCEEDED regex $($predicate.position)"
    }
    try { return $predicate.term.IsMatch($value) }
    catch [Text.RegularExpressions.RegexMatchTimeoutException] { throw "TIMEOUT_EXCEEDED regex $($predicate.position)" }
  }
  if ($predicate.kind -eq 'literal') { return ($value -is [string] -and $value.Contains($predicate.term)) }
  if ($predicate.kind -eq 'token') {
    if ($predicate.byName) { return [StringComparer]::Ordinal.Equals($value, $predicate.term) }
    return _matches_token $value $predicate.term $state
  }
  return _compare_scalar $value $predicate.operator $predicate.value
}

function _select_members {
  param($node, $path, $state)
  $parents = ,$node
  for ($i = 0; $i -lt $path.Count - 1; $i++) { $parents = @(_apply_step $parents $path[$i] $state) }
  $last = if ($path.Count) { $path[-1] } else { @{ kind = 'self' } }
  $seen = [Collections.Generic.HashSet[object]]::new()
  $count = 0
  foreach ($parent in $parents) {
    _visit $state
    if ($null -eq $parent -or -not $seen.Add($parent)) { continue }
    if ($parent -is [Xml.XmlElement]) {
      foreach ($member in (_xml_members $parent $last $state)) {
        if (++$count -gt $script:QUERY_MAX_RESULTS) { throw 'result limit' }
        $member
      }
      continue
    }
    if ($last.kind -notin @('property', 'wildcard', 'legacy')) { continue }
    $dictionary = $parent -is [Collections.IDictionary]
    if ($dictionary) { $keys = $parent.psbase.Keys }
    elseif ($parent -is [pscustomobject] -and -not [object]::ReferenceEquals($parent, $script:__DSL_NULL)) {
      $keys = $parent.psobject.Properties
    } else { continue }
    foreach ($key in $keys) {
      _visit $state
      if ($dictionary) {
        if ($key -isnot [string]) { continue }
        $name = $key
      } else {
        if (-not (_is_own_data_property $key)) { continue }
        $name = $key.Name
      }
      if ($name -cin @('__proto__', 'prototype', 'constructor')) { continue }
      if ($last.kind -ne 'wildcard' -and -not [StringComparer]::Ordinal.Equals($name, $last.name)) { continue }
      if (++$count -gt $script:QUERY_MAX_RESULTS) { throw 'result limit' }
      @{ parent = $parent; key = $key; name = $name; dictionary = $dictionary }
    }
  }
}

function _project_members {
  param($node, $step, $state, $result)
  $predicate = $step.predicate
  foreach ($member in @(_select_members $node $predicate.path $state)) {
    if ($predicate.byName -and -not (_member_matches $member.name $predicate $state)) { continue }
    $compareValue = -not $predicate.byName -and $predicate.kind -ne 'exists'
    if ($compareValue -or $step.projection -eq 'value') {
      if ($member.xml) {
        $value = $member.value
        if ($value -is [Xml.XmlElement]) { $value = _select_text $value $state }
      }
      elseif ($member.dictionary) { $value = $member.parent[$member.key] }
      else { $value = $member.key.Value }
      if ($compareValue -and -not (_member_matches $value $predicate $state)) { continue }
      if ($null -eq $value) { $value = $script:__DSL_NULL }
    }
    if ($result.Count -ge $script:QUERY_MAX_RESULTS) { throw 'result limit' }
    if ($step.projection -eq 'name') { [void]$result.Add($member.name) }
    else { [void]$result.Add($value) }
  }
}

function _matches_token {
  param($value, [string]$term, $state)
  if ($value -is [Collections.IList]) {
    foreach ($member in $value) {
      _visit $state
      if ($member -is [string] -and [StringComparer]::Ordinal.Equals($member, $term)) { return $true }
    }
    return $false
  }
  if ($value -isnot [string]) { return $false }
  $cache = $state.tokensByText
  if (-not $cache.ContainsKey($value)) {
    $tokens = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $match = [regex]::Match($value, '[^ \t\f\r\n]+')
    while ($match.Success) {
      _visit $state
      [void]$tokens.Add($match.Value)
      $match = $match.NextMatch()
    }
    $cache[$value] = $tokens
  }
  return $cache[$value].Contains($term)
}

function _compare_scalar {
  # O parser devolve literais numéricos como Double. Não coagir booleanos ou objetos.
  param($actual, [string]$operator, $expected)
  if ([object]::ReferenceEquals($actual, $script:__DSL_NULL)) { $actual = $null }
  if ($null -eq $actual) {
    $equal = $null -eq $expected
  } elseif ($actual -is [string]) {
    $equal = $expected -is [string] -and [StringComparer]::Ordinal.Equals($actual, $expected)
  } elseif ($actual -is [bool]) {
    $equal = $expected -is [bool] -and $actual -eq $expected
  } elseif ($actual -is [int] -or $actual -is [long] -or $actual -is [double] -or
            $actual -is [decimal] -or $actual -is [float] -or $actual -is [bigint] -or
            $actual -is [uint32] -or $actual -is [uint64] -or $actual -is [int16] -or
            $actual -is [uint16] -or $actual -is [byte] -or $actual -is [sbyte]) {
    $equal = $expected -is [double] -and [double]$actual -eq $expected
    if ($expected -is [double]) {
      switch ($operator) {
        '>' { return ([double]$actual -gt $expected) }
        '>=' { return ([double]$actual -ge $expected) }
        '<' { return ([double]$actual -lt $expected) }
        '<=' { return ([double]$actual -le $expected) }
      }
    }
  } else { return $false }
  return (($operator -eq '=' -and $equal) -or ($operator -eq '!=' -and -not $equal))
}

function _is_own_data_property {
  param($property)
  return ($property -is [System.Management.Automation.PSNoteProperty] -and $property.IsInstance)
}

function _select_property {
  <# .SYNOPSIS
  Seleciona uma propriedade própria, chave de metadados ou filho XML pelo nome.
  #>
  param($node, [string]$name, $state)
  if ($node -is [Xml.XmlNode]) { return _xml_children $node $state $name }
  if ($name -cin @('__proto__', 'prototype', 'constructor')) { return @() }
  if ([object]::ReferenceEquals($node, $script:__DSL_NULL)) { return @() }
  if ($node -is [Collections.IDictionary]) {
    foreach ($key in $node.psbase.Keys) {
      _visit $state
      if ($key -isnot [string] -or -not [StringComparer]::Ordinal.Equals($key, $name)) { continue }
      $value = $node[$key]
      if ($null -eq $value) { return @(,$script:__DSL_NULL) }
      return @(,$value)
    }
    return @()
  }
  try {
    $prop = $node.PSObject.Properties[$name]
    if ((_is_own_data_property $prop) -and [StringComparer]::Ordinal.Equals($prop.Name, $name)) {
      if ($null -eq $prop.Value) { return @(,$script:__DSL_NULL) }
      return @(,$prop.Value)
    }
  } catch {}
  return @()
}

function _xml_children {
  # Acesso ao DOM nativo mesmo se houver filhos chamados ChildNodes ou LocalName.
  param($node, $state, $name)
  foreach ($child in $node.psbase.ChildNodes) {
    _visit $state
    if ($child -isnot [Xml.XmlElement]) { continue }
    if ($null -eq $name -or [StringComparer]::Ordinal.Equals($child.psbase.LocalName, $name) -or
        [StringComparer]::Ordinal.Equals((_xml_expanded_name $child), $name)) { ,$child }
  }
}

function _xml_members {
  # O nome expandido identifica o membro. Texto não tem nome.
  param($node, $last, $state)
  if ($last.kind -in @('attribute', 'legacy')) {
    $value = _select_attribute $node $last.name $state
    if ($null -ne $value) { @{ xml = $true; name = $last.name; value = $value } }
  } elseif ($last.kind -eq 'text') {
    @{ xml = $true; name = $null; value = (_select_text $node $state) }
  } elseif ($last.kind -eq 'self') {
    @{ xml = $true; name = (_xml_expanded_name $node); value = $node }
  } else {
    foreach ($child in @(_xml_children $node $state $last.name)) {
      @{ xml = $true; name = (_xml_expanded_name $child); value = $child }
    }
  }
}

function _select_attribute {
  param($node, [string]$name, $state)
  if ($node -isnot [Xml.XmlElement]) { return $null }
  foreach ($attr in $node.psbase.Attributes) {
    _visit $state
    if ($attr.psbase.NamespaceURI -ceq 'http://www.w3.org/2000/xmlns/') { continue }
    if ([StringComparer]::Ordinal.Equals((_xml_expanded_name $attr), $name)) { return $attr.psbase.Value }
  }
  return $null
}

function _append_xml_text {
  # Percorre o conteúdo misto na ordem do documento dentro dos orçamentos da consulta.
  param($node, $state, $buffer, [int]$depth)
  if ($depth -gt $script:QUERY_MAX_RECURSIVE_DEPTH) { throw 'recursive limit' }
  foreach ($child in $node.psbase.ChildNodes) {
    _visit $state
    if ($child -is [Xml.XmlElement]) { _append_xml_text $child $state $buffer ($depth + 1) }
    elseif ($child.psbase.NodeType -in @('Text', 'CDATA', 'Whitespace', 'SignificantWhitespace')) {
      [void]$buffer.Append($child.psbase.Value)
    }
  }
}

function _select_text {
  param($node, $state)
  if ($node -is [Xml.XmlNode]) {
    $buffer = [Text.StringBuilder]::new()
    _append_xml_text $node $state $buffer 0
    return $buffer.ToString()
  }
  if ($node -is [string] -or $node -is [ValueType]) { return [string]$node }
  return $null
}

function _select_children {
  <# .SYNOPSIS
  Enumera os filhos observáveis na ordem do contêiner para wildcard e recursão.
  #>
  param($node, $state)
  if ($null -eq $node -or $node -is [string] -or $node -is [ValueType] -or (_is_dsl_null $node)) { return @() }
  if ($node -is [Collections.IDictionary]) {
    foreach ($entry in $node.psbase.GetEnumerator()) {
      if ($entry.Key -notin @('__proto__', 'prototype', 'constructor')) {
        if ($null -eq $entry.Value) { $script:__DSL_NULL } else { ,$entry.Value }
      }
    }
    return
  }
  if ($node -is [Xml.XmlNode]) { return _xml_children $node $state }
  if ($node -is [System.Collections.IEnumerable] -and $node -isnot [string] -and $node -isnot [System.Management.Automation.PSCustomObject]) { return @($node) }
  $items = @()
  try {
    foreach ($prop in @($node.PSObject.Properties)) {
      if ((_is_own_data_property $prop) -and $prop.Name -notin @('__proto__', 'prototype', 'constructor')) {
        if ($null -eq $prop.Value) { $items += $script:__DSL_NULL } else { $items += ,$prop.Value }
      }
    }
  } catch {}
  return $items
}

function _select_recursive {
  param($node, $target, $state, [int]$depth)
  if ($depth -gt $script:QUERY_MAX_RECURSIVE_DEPTH) { throw "recursive limit" }
  $items = @(_apply_step (,$node) $target $state)
  foreach ($child in @(_select_children $node $state)) { $items += @(_select_recursive $child $target $state ($depth + 1)) }
  return $items
}

function _visit {
  param($state)
  if ($state.timer -and $state.timer.Elapsed.TotalSeconds -ge $script:MAX_DSL_RESOLUTION_TIMEOUT) {
    throw 'TIMEOUT_EXCEEDED select'
  }
  $state.visited++
  if ($state.visited -gt $script:QUERY_MAX_VISITED_NODES) { throw "visited limit" }
}

function _dedupe {
  param($values)
  $seen = [Collections.Hashtable]::new(); $result = @()
  foreach ($value in @($values)) {
    $key = if ($null -eq $value -or (_is_dsl_null $value)) { "null" } elseif ($value -is [string] -or $value -is [ValueType]) { "$($value.GetType().FullName):$value" } else { [Runtime.CompilerServices.RuntimeHelpers]::GetHashCode($value) }
    if (-not $seen.ContainsKey($key)) { $seen[$key] = $true; $result += ,$value }
  }
  return $result
}

function _materialize {
  param($values, [string]$mode, $state)
  if ($mode -eq 'exists') { return $(if (@($values).Count -gt 0) { 'true' } else { 'false' }) }
  if ($mode -eq 'count') { return [string]@($values).Count }
  if ($mode -eq 'all' -or ($mode -ne 'first' -and $values.Count -gt 1)) {
    $items = [Collections.Generic.List[object]]::new()
    foreach ($value in $values) {
      $items.Add((_copy_result_value $value $state 1 $true))
    }
    return (ConvertTo-Json -Compress -Depth 32 -InputObject $items.ToArray())
  }
  if ($values.Count -eq 0 -or $null -eq $values[0] -or (_is_dsl_null $values[0])) { return $null }
  if ($values[0] -is [Collections.IDictionary]) { return $values[0].psobject.BaseObject.GetType().FullName }
  return [string](_copy_result_value $values[0] $state 0 $false)
}

function _copy_result_value {
  # O formato pertence à consulta inteira, inclusive aos campos aninhados.
  param($value, $state, [int]$depth, [bool]$asJson)
  _visit $state
  if ($depth -gt $script:QUERY_MAX_RECURSIVE_DEPTH) { throw 'result depth limit' }
  if ($null -eq $value -or (_is_dsl_null $value)) { return $null }
  if ($value -is [System.Xml.XmlNode]) { return _select_text $value $state }
  if ($value -is [string] -or $value -is [decimal] -or $value -is [System.Numerics.BigInteger] -or $value -is [datetime] -or ($value -is [ValueType] -and $value.psobject.BaseObject.GetType().IsPrimitive)) {
    return $value.psobject.BaseObject
  }
  if ($value -is [array] -or $value -is [Collections.ArrayList]) {
    $items = [Collections.Generic.List[object]]::new()
    foreach ($child in $value) { $items.Add((_copy_result_value $child $state ($depth + 1) $asJson)) }
    return ,$items.ToArray()
  }
  if ($value -is [Collections.IDictionary]) {
    # Ordenar só a cópia para JSON. A seleção preserva a ordem de visita.
    if ($asJson) { $map = [Collections.Generic.SortedDictionary[string,object]]::new([StringComparer]::Ordinal) }
    else { $map = [Collections.Specialized.OrderedDictionary]::new([StringComparer]::Ordinal) }
    foreach ($entry in $value.psbase.GetEnumerator()) {
      if ($entry.Key -isnot [string] -or $entry.Key -cin @('__proto__', 'prototype', 'constructor')) { continue }
      $map.Add($entry.Key, (_copy_result_value $entry.Value $state ($depth + 1) $asJson))
    }
    return ,$map
  }
  if ($value.psobject.BaseObject -isnot [System.Management.Automation.PSCustomObject]) { throw 'unsupported result type' }
  # O modo textual legado mantém a representação original do objeto.
  if (-not $asJson) { $fields = [ordered]@{} }
  else { $fields = [Collections.Generic.SortedDictionary[string,object]]::new([StringComparer]::Ordinal) }
  foreach ($property in $value.psobject.Properties) {
    if (-not (_is_own_data_property $property) -or $property.Name -cin @('__proto__', 'prototype', 'constructor')) { continue }
    $fields.Add($property.Name, (_copy_result_value $property.Value $state ($depth + 1) $asJson))
  }
  if (-not $asJson) { return [pscustomobject]$fields }
  return ,$fields
}

function _is_dsl_null {
  param($value)
  return [object]::ReferenceEquals($value, $script:__DSL_NULL)
}

function _xml_expanded_name {
  param($node)
  if ($node.psbase.NamespaceURI) { return '{' + $node.psbase.NamespaceURI + '}' + $node.psbase.LocalName }
  return $node.psbase.LocalName
}

# =========================
# RESOLUÇÃO SÍNCRONA DE DADOS
# =========================
function resolve_dsl_data {
  <#
  .SYNOPSIS
    Resolve um path DSL sobre dado estruturado já carregado.
  .PARAMETER data
    Objeto JSON, XML ou equivalente do binding.
  .PARAMETER path
    Path canônico iniciado por ponto ou colchete.
  .OUTPUTS
    String determinística ou $null em falha esperada.
  #>
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true, Position = 0)]
    $data,

    [Parameter(Mandatory = $true, Position = 1)]
    [string]$path,

    [Parameter(Position = 2)]
    [ScriptBlock]$callback
  )

  try { return _evaluate_selector $data (_parse_selector $path) }
  catch {
    _report_selector_error $_ $callback
    return $null
  }
}

function _report_selector_error {
  # A fachada só informa códigos, operação e posição. A saída do callback é descartada.
  param($failure, $callback)
  $message = $failure.Exception.Message
  if ($message -cnotmatch '\A(?:(?:INVALID_PATH|TIMEOUT_EXCEEDED) regex [0-9]+|INVALID_PATH select [0-9]+|TIMEOUT_EXCEEDED select)\z') {
    $message = 'INVALID_PATH select'
  }
  try { [void](_emit $message 'e' $callback) } catch {}
}

# =========================
# RESOLVER DSL
# =========================
function resolve_parser_expression {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$source,

    [Parameter(Position = 1)]
    [ScriptBlock]$callback,

    [int]$__depth = 0,
    [int]$__chain = 0,
    [hashtable]$envValues
  )

  # init runtime garantido (TLS / ambiente) - proteção contra chamada direta
  try {
    if (-not $script:__DSL_RUNTIME_INIT) {
      _init_runtime
      $script:__DSL_RUNTIME_INIT = $true
    }
  }
  catch {}

  if ($__depth -gt $script:MAX_DSL_DEPTH) {
    # FIX-BUG: constante correta
    _emit "max depth reached" "e" $callback
    return $null
  }

  if ($__chain -gt $script:MAX_DSL_CHAINING) {
    # FIX-BUG: constante correta
    _emit "max chain reached" "e" $callback
    return $null
  }

  $matchesAll = [regex]::Matches($source, '\$\{\s*(["'']).+?\1\s*\}')

  if ($matchesAll.Count -gt $script:MAX_DSL_CHAINING) {
    # FIX-BUG: constante correta
    _emit "dsl chain limit exceeded" "e" $callback
    return $null
  }

  if ($matchesAll.Count -gt 1) {
    _emit "multiple DSL expressions not allowed" "e" $callback
    return $null
  }

  $dsl = _extract_dsl $source
  if ($matchesAll.Count -eq 0 -and -not $dsl) {

    # proteção contra DSL malformado residual
    if ($source -match '\$\{') {
      _emit "malformed DSL" "e" $callback
      return $null
    }

    return $source
  }

  if (-not $dsl) { return $null }

  if (((_now) - $script:__DSL_RUNTIME_START).TotalSeconds -gt $script:MAX_GLOBAL_TIMEOUT) {
    # FIX-BUG: constante correta
    _emit "global timeout reached" "e" $callback
    return $null
  }

  # Validar antes do transporte e usar a mesma árvore compilada na seleção.
  try { $compiled = _parse_selector $dsl.path }
  catch { _report_selector_error $_ $callback; return $null }
  if ($dsl.request.method -ceq 'HEAD') {
    try {
      $metadata = _fetch_raw -url $dsl.url -callback $callback -requestOptions $dsl.request -envValues $envValues
      if ($null -eq $metadata) { return $null }
      try { $value = _evaluate_selector $metadata $compiled }
      catch { _report_selector_error $_ $callback; return $null }
      if ($null -eq $value -or (has_parser_expression $value)) { return $null }
      return $value
    } catch {
      return $null
    }
  }

  $key = [Convert]::ToBase64String(
    [Text.Encoding]::UTF8.GetBytes("$($dsl.url)::__::$($dsl.path)::__::$($dsl.request | ConvertTo-Json -Compress -Depth 20)")
  )
  $found = $false
  $cached = _cache_get -key $key -found ([ref]$found)

  if ($found) {
    return [string]$cached
  }

  $raw = _fetch_raw -url $dsl.url -callback $callback -requestOptions $dsl.request -envValues $envValues
  if (-not $raw) {
    _cache_set $key $null  # negative cache
    return $null
  }

  $parsed = _parse_content -raw $raw -callback $callback
  if (-not $parsed) {
    _cache_set $key $null
    return $null
  }

  try { $value = _evaluate_selector $parsed $compiled }
  catch { _report_selector_error $_ $callback; return $null }
  if ($null -eq $value) {
    _cache_set $key $null
    return $null
  }

  # HARD RULE: encadeamento proibido
  if (has_parser_expression $value) {
    _emit "nested DSL not allowed" "e" $callback
    return $null
  }

  _cache_set $key $value

  return $value
}

# =========================
# SUPERFÍCIE CANÔNICA MULTILINGUAGEM
# =========================
function hasParserExpression {
  [CmdletBinding()]
  param([Parameter(Mandatory = $true, Position = 0)][string]$source)
  return has_parser_expression -source $source
}

function resolveDslData {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true, Position = 0)][object]$data,
    [Parameter(Mandatory = $true, Position = 1)][string]$path,
    [Parameter(Position = 2)][ScriptBlock]$callback
  )
  return resolve_dsl_data -data $data -path $path -callback $callback
}

function resolveParserExpression {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true, Position = 0)][string]$source,
    [Parameter(Position = 1)][hashtable]$options = @{},
    [Parameter(Position = 2)][ScriptBlock]$callback
  )
  $unknown = @($options.Keys | Where-Object { $_ -ne 'env' })
  if ($unknown.Count -gt 0) { return $null }
  $envValues = if ($options.ContainsKey('env')) { $options.env } else { $null }
  if ($null -ne $envValues -and $envValues -isnot [hashtable]) { return $null }
  return resolve_parser_expression -source $source -callback $callback -envValues $envValues
}

# =========================
# MUTEX GLOBAL (ISOLAMENTO)
# =========================
function _acquire_mutex {
  param([string]$name = "Global\DSLParserMutex")

  try {
    $created = $false
    $mutex = New-Object System.Threading.Mutex($false, $name, [ref]$created)

    if (-not $mutex.WaitOne(5000)) {
      return $null
    }

    return $mutex
  }
  catch {
    return $null
  }
}

function _release_mutex {
  param($mutex)

  try {
    if ($mutex) {
      try { $mutex.ReleaseMutex() | Out-Null } catch {}
      $mutex.Dispose()
    }
  }
  catch {}
}

# =========================
# CONTEXTO / COMPAT
# =========================
function _init_runtime {  
  try {
    # TLS seguro (PS 5.1)
    [Net.ServicePointManager]::Expect100Continue = $false
    [Net.ServicePointManager]::DefaultConnectionLimit = 50
    [Net.ServicePointManager]::SecurityProtocol = `
      [Net.SecurityProtocolType]::Tls12 -bor `
      [Net.SecurityProtocolType]::Tls11 -bor `
      [Net.SecurityProtocolType]::Tls
  }
  catch {}

  try {
    # ExecPolicy somente processo
    Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force -ErrorAction SilentlyContinue
  }
  catch {}
}

# =========================
# MAIN (ORQUESTRADOR)
# =========================
function main {
  param(
    [string]$sourceInput,
    [ScriptBlock]$callback
  )

  _init_runtime

  $mutex = _acquire_mutex
  if (-not $mutex) {
    _emit "mutex busy" "w" $callback
    return $null
  }

  try {
    if (-not $sourceInput) {
      _emit "no input" "w" $callback
      return $null
    }

    $script:__DSL_RUNTIME_START = [DateTime]::UtcNow
    return resolve_parser_expression -source:$sourceInput -callback:$callback
  }
  catch {
    _emit "main failure: $($_.Exception.Message)" "e" $callback
    return $null
  }
  finally {
    _release_mutex $mutex
  }
}

# =========================
# AUTO-INVOCAÇÃO
# =========================
try {
  if ($MyInvocation.MyCommand.Path -and $MyInvocation.InvocationName -ne '.') {

    $envInput = $env:DSL_INPUT
    $argInput = $args | Select-Object -First 1

    $inputValue = if ($argInput) { $argInput } else { $envInput }

    if ($inputValue) {
      main -sourceInput $inputValue
    }
  }
}
catch {}
