# Origem: https://github.com/jcempro/DSLens
# Autor: JeanCarloEM - https://jeancarloem.com
# Licença: MPL-2.0 - https://mozilla.org/MPL/2.0/
# Resumo: uso, cópia, modificação e distribuição conforme a MPL-2.0.

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
. (Join-Path $root 'src\ps\dsl.ps1')
$vectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\v1.json') -Raw | ConvertFrom-Json
$requestVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\request-v2.json') -Raw | ConvertFrom-Json
$selectorVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v3.json') -Raw | ConvertFrom-Json
$negationVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4.json') -Raw | ConvertFrom-Json
$textVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-text.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$occurrences = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-occurrences.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$failures = [System.Collections.Generic.List[string]]::new()

foreach ($case in $vectors.cases) {
  $actual = resolve_dsl_data -data $vectors.data -path $case.path
  if ($actual -ne $case.expected) { $failures.Add("$($case.id): esperado=$($case.expected) obtido=$actual") }
  if ((resolveDslData $vectors.data $case.path) -ne $actual) { $failures.Add("alias resolveDslData divergente: $($case.id)") }
}
foreach ($case in $vectors.detection) {
  $actual = has_parser_expression $case.input
  if ($actual -ne $case.expected) { $failures.Add("detect: esperado=$($case.expected) obtido=$actual") }
  if ((hasParserExpression $case.input) -ne $actual) { $failures.Add('alias hasParserExpression divergente') }
}
$expectedParameters = @{
  hasParserExpression = @('source')
  resolveDslData = @('data', 'path', 'callback')
  resolveParserExpression = @('source', 'options', 'callback')
}
foreach ($name in $expectedParameters.Keys) {
  $actualNames = @((Get-Command $name).Parameters.Values | Where-Object { $_.Attributes.Position -ge 0 } | Sort-Object { $_.Attributes.Position } | Select-Object -ExpandProperty Name)
  if (($actualNames -join ',') -ne ($expectedParameters[$name] -join ',')) { $failures.Add("assinatura ${name}: $($actualNames -join ',')") }
}
foreach ($case in $requestVectors.cases) {
  $actual = _extract_dsl $case.input
  $method = if ($actual.request) { $actual.request.method } else { 'GET' }
  if (-not $actual -or $method -ne $case.expected.method -or $actual.path -ne $case.expected.path) { $failures.Add("request: $($case.id)") }
}
foreach ($value in $requestVectors.invalid) {
  if ($null -ne (_extract_dsl $value)) { $failures.Add("request inválido aceito: $value") }
}
foreach ($case in $selectorVectors.cases) {
  $actual = resolve_dsl_data -data $selectorVectors.data -path $case.path
  if ($actual -ne $case.expected) { $failures.Add("selector $($case.id): esperado=$($case.expected) obtido=$actual") }
}
foreach ($value in $selectorVectors.invalid) {
  if ($null -ne (resolve_dsl_data -data $selectorVectors.data -path $value)) { $failures.Add("selector inválido aceito: $value") }
}
$formats = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-formats.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$yamlRaw = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-formats.yaml') -Encoding UTF8 -Raw
$events = [Collections.Generic.List[string]]::new()
$yamlData = _parse_content $yamlRaw { param($message, $level) $events.Add("$level $message"); 'ignorar' }
$catalogs = @($negationVectors, $textVectors, $occurrences, $formats)
if (Get-Command ConvertFrom-Yaml -ErrorAction SilentlyContinue) {
  if ($null -eq $yamlData -or $events.Count) { $failures.Add('YAML indisponivel com parser') }
  $catalogs += @{ data = $yamlData; cases = $formats.cases }
} elseif ($null -ne $yamlData -or $events.Count -ne 1 -or $events[0] -cne 'w parse failed (YAML_UNAVAILABLE)') {
  $failures.Add("diagnostico YAML incorreto $events")
}
$publicData = Get-Content -LiteralPath (Join-Path $root 'tests/conformance/public-data.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$sampleFiles = @('tests/real-data-sample-json/usgs.json', 'tests/real-data-sample-xml/mars.xml', 'tests/real-data-sample-yaml/mars.yaml')
if ($publicData.samples.Count -ne $sampleFiles.Count) { throw 'catalogo publico incompleto' }
foreach ($sample in $publicData.samples) {
  if ($sample.file -cnotin $sampleFiles) { throw 'amostra desconhecida' }
  if ($sample.format -ceq 'yaml' -and -not (Get-Command ConvertFrom-Yaml -ErrorAction SilentlyContinue)) { continue }
  $rawSample = Get-Content -LiteralPath (Join-Path $root $sample.file) -Encoding UTF8 -Raw
  $sampleData = _parse_content $rawSample $null
  if ($null -eq $sampleData) { throw "parse $($sample.format)" }
  if ($sample.format -ceq 'xml') { $sampleData = $sampleData.psbase.DocumentElement }
  foreach ($case in $sample.cases) {
    $actual = resolveDslData $sampleData $case.path
    if (-not [StringComparer]::Ordinal.Equals($actual, $case.expected)) { $failures.Add("public-data $($case.id)") }
  }
}
$diagnostics = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-diagnostics.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$messages = [Collections.Generic.List[string]]::new()
$report = { param($message, $level) $messages.Add("$level $message"); throw 'observador' }
$boundary = 'count(.items)'.PadLeft(2048)
if ((resolveDslData $formats.data $boundary $report) -cne '1' -or
    (resolveDslData $formats.data 'count(.absent)' $report) -cne '0' -or $messages.Count) {
  $failures.Add('limite valido ou ausencia com diagnostico')
}
foreach ($query in @(($boundary + ' '), 'count(.items)'.PadRight(2049), ('count(.items[?(' + (' ' * 2030) + '@.id)])'))) {
  $diagnostics += [pscustomobject]@{ path = $query; position = 0 }
}
foreach ($case in $diagnostics) {
  $messages.Clear()
  $invalid = resolveDslData $formats.data $case.path $report
  if ($null -ne $invalid -or $messages.Count -ne 1 -or $messages[0] -cne "e INVALID_PATH select $($case.position)") {
    $failures.Add("diagnostico de selecao incorreto em $($case.position) obtido $messages")
  }
}
$map = @{ items = @(@{ Tag = 'lume' }) }
if ((resolveDslData $map 'all(.items[*].tag)') -cne '[]' -or
    (resolveDslData $map 'all(.items[*].Tag)') -cne '["lume"]') { $failures.Add('caixa de chave de mapa') }
foreach ($catalog in $catalogs) {
  foreach ($case in $catalog.cases) {
    $actual = resolveDslData $catalog.data $case.path
    if ($actual -cne $case.expected) { $failures.Add("v4 $($case.id): esperado=$($case.expected) obtido=$actual") }
  }
}
$observed = [pscustomobject]@{ reads = 0; source = $negationVectors.data }
$observed | Add-Member -MemberType ScriptProperty -Name items -Value { $this.reads++; $this.source.items }
$atLimit = 'count(.items[?(' + ('!' * 64) + '@.id)])'
if ((resolveDslData $negationVectors.data $atLimit) -cne '3') { $failures.Add('v4 limite de 64 prefixos') }
$overLimit = 'count(.items[?(' + ('!' * 65) + '@.id)])'
foreach ($path in (@($negationVectors.invalid) + $textVectors.invalid + $occurrences.invalid + $overLimit)) {
  if ($null -ne (resolveDslData $observed $path)) { $failures.Add("v4 consulta inválida aceita: $path") }
}
if ($observed.reads -ne 0) { $failures.Add('v4 consulta inválida percorreu os dados') }
$reads = [Collections.Generic.List[string]]::new()
$props = [pscustomobject]@{ tag = 'sol' }
$props | Add-Member ScriptProperty cor { $reads.Add('cor'); 'azul' }
$props | Add-Member ScriptProperty __dslensNull { $reads.Add('marcador'); $false }
$props | Add-Member AliasProperty aliasCor cor
$owners = [pscustomobject]@{ items = @([pscustomobject]@{ props = $props }) }
$byName = '.items[?(token(name(@.props[*]),"tag"))]'
if ((resolveDslData $owners ('all(' + $byName + '->name)')) -cne '["tag"]' -or $reads.Count -ne 0) { $failures.Add('nome leu o valor') }
if ((resolveDslData $owners ('all(' + $byName + '->value)')) -cne '["sol"]') { $failures.Add('leitura de campo por nome') }
if ((resolveDslData $owners 'all(.items[?(@.props[*]="sol")]->value)') -cne '["sol"]') { $failures.Add('leitura de campo por valor') }
if ((resolveDslData $owners 'all(.items[?(@.props[*])]->name)') -cne '["tag"]') { $failures.Add('membro calculado visível') }
if ((resolveDslData $owners 'all(.items[?(@.props.cor)]->value)') -cne '[]') { $failures.Add('getter direto') }
if ((resolveDslData $owners 'all(.items[?(literal(@.props.cor,"azul"))].props.tag)') -cne '[]') { $failures.Add('getter em predicado') }
if ((resolveDslData $props 'all([*])') -cne '["sol"]') { $failures.Add('wildcard leu membro calculado') }
if ((resolveDslData $observed $atLimit) -cne '0' -or $observed.reads -ne 0) { $failures.Add('getter em prefixo') }
if ($reads.Count -ne 0) { $failures.Add('consulta executou getter') }
$plain = [pscustomobject]@{ tag = 'sol' }
$plainOwner = [pscustomobject]@{ items = @([pscustomobject]@{ props = $plain }) }
foreach ($query in @('first(.items[0].props)', '.items[0].props')) {
  $expected = resolveDslData $plainOwner $query
  if ($null -eq $expected -or (resolveDslData $owners $query) -cne $expected) { $failures.Add("texto do objeto composto em $query") }
}
$branch = [ordered]@{ nested = @($props, $null) }
$owner = [pscustomobject]@{ props = $branch }
$compound = [pscustomobject]@{ items = @($owner, $owner) }
$path = '.items[?(@.props)]->value'
$expectedJson = '[{"nested":[{"tag":"sol"},null]},{"nested":[{"tag":"sol"},null]}]'
foreach ($query in @("all($path)", $path)) {
  if ((resolveDslData $compound $query) -cne $expectedJson) { $failures.Add("JSON de mapas aninhados em $query") }
}
if ($reads.Count -ne 0) { $failures.Add('materialização executou getter') }
# A ordem de visita, a de itens e a de chaves na saída são independentes.
$nestedMap = [ordered]@{ z = 0; a = 1 }
$guideRow = [pscustomobject]@{ id = 1; classe = 'lume'; meta = $nestedMap; nota = $null }
$guideRow | Add-Member ScriptProperty ignored { $reads.Add('ignored'); 'x' }
$rows = @{ items = @($guideRow, [pscustomobject]@{ id = 2; classe = 'lua' }) }
$sorted = '[{"classe":"lume","id":1,"meta":{"a":1,"z":0},"nota":null},{"classe":"lua","id":2}]'
if ((resolveDslData $rows 'all(.items[?(@.id)]->item)') -cne $sorted) { $failures.Add('ordem de chaves do JSON') }
if ((resolveDslData $rows 'all(.items[0].meta[*])') -cne '[0,1]') { $failures.Add('ordem de visita alterada') }
if (($nestedMap.psbase.Keys -join ',') -cne 'z,a' -or $reads.Count) { $failures.Add('efeito na copia de dados') }
$legacy = [pscustomobject]@{ z = 'fim'; a = 'inicio' }
if ((resolveDslData @{ row = $legacy } 'first(.row)') -cne [string]$legacy) { $failures.Add('ordem de first') }
$nestedLegacy = [pscustomobject]@{ z = 'fim'; nested = $legacy; meta = $nestedMap; list = @(1, 2) }
foreach ($query in @('first(.row)', '.row')) {
  if ((resolveDslData @{ row = $nestedLegacy } $query) -cne [string]$nestedLegacy) {
    $failures.Add("texto de objeto aninhado em $query")
  }
}
$nestedJson = '[{"list":[1,2],"meta":{"a":1,"z":0},"nested":{"a":"inicio","z":"fim"},"z":"fim"}]'
if ((resolveDslData @{ row = $nestedLegacy } 'all(.row)') -cne $nestedJson) { $failures.Add('ordem JSON aninhado') }
$deep = [pscustomobject]@{ leaf = 1 }
foreach ($i in 1..40) { $deep = [pscustomobject]@{ child = $deep } }
$deepData = [pscustomobject]@{ root = $deep }
if ($null -ne (resolveDslData $deepData 'all(.root)')) { $failures.Add('materialização truncou objeto profundo') }
if ((resolveDslData $deepData 'count(.root)') -cne '1') { $failures.Add('count percorreu o conteúdo do resultado') }
$largeInteger = ConvertFrom-Json '{"n":9223372036854775808}'
if ((resolveDslData $largeInteger 'first(.n)') -cne '9223372036854775808' -or
    (resolveDslData $largeInteger 'all(.n)') -cne '[9223372036854775808]') { $failures.Add('inteiro JSON perdeu precisão ou desapareceu') }
$arrays = [pscustomobject]@{ seq = @(1, 2, 1); empty = @() }
if ((resolveDslData $arrays 'count(.seq)') -cne '1' -or (resolveDslData $arrays 'all(.seq)') -cne '[[1,2,1]]') { $failures.Add('sequência perdeu identidade') }
if ((resolveDslData $arrays 'all(.empty)') -cne '[[]]') { $failures.Add('sequência vazia ausente') }
if ((resolveDslData $arrays 'all([*])') -cne '[[1,2,1],[]]') { $failures.Add('wildcard achatou sequências do mapa') }
if ((resolveDslData $arrays.seq '[1]') -cne '2') { $failures.Add('sequência na raiz') }
$mixed = [ordered]@{ a = @(1, 2); b = $null; c = 33; d = @() }
if ((resolveDslData $mixed 'all([*])') -cne '[[1,2],null,33,[]]') { $failures.Add('wildcard alterou tipos em dicionário') }
if ((resolveDslData @($null, 1, 2) 'all([*])') -cne '[null,1,2]') { $failures.Add('nulo em sequência na raiz') }
if ((resolveDslData @(@{ a = @(1) }, @{ a = @(2) }) 'all(..a)') -cne '[[1],[2]]') { $failures.Add('sequências na busca recursiva') }
$wide = [pscustomobject]@{ seq = @(1..10000) }
if ((resolveDslData $wide 'count(.seq)') -cne '1' -or $null -ne (resolveDslData $wide 'all(.seq)')) { $failures.Add('sequência extensa truncada') }
$map = [ordered]@{ tag = @('azul', 'sol'); nulo = $null }
$owners = [pscustomobject]@{ items = @($map) }
if ((resolveDslData $owners 'all(.items[?(@.["tag"])]->value)') -cne '[["azul","sol"]]') { $failures.Add('projeção de sequência em mapa') }
if ($null -ne (resolveDslData $owners 'first(.items[?(@.nulo)]->value)')) { $failures.Add('primeiro valor nulo') }
$many = [ordered]@{}
foreach ($i in 1..512) { $many["k$i"] = $i }
$owners = [pscustomobject]@{ items = @($many, $many) }
$countNames = 'count(.items[?(@[*])]->name)'
if ((resolveDslData $owners $countNames) -cne '1024') { $failures.Add('limite inclusivo de resultados') }
$many.extra = $true
if ($null -ne (resolveDslData $owners $countNames)) { $failures.Add('excesso acumulado de resultados') }
$tokenQuery = 'count(.items[?(token(@.v,"lume"))])'
$repeatedText = ('a ' * 100) + 'lume'
$repeatedItems = @(1..120 | ForEach-Object { [pscustomobject]@{ v = $repeatedText } })
if ((resolveDslData ([pscustomobject]@{ items = $repeatedItems }) $tokenQuery) -cne '120') { $failures.Add('v4 reutilização de tokens') }
$dense = [pscustomobject]@{ items = @([pscustomobject]@{ v = @('x') * 10001 }) }
if ($null -ne (resolveDslData $dense $tokenQuery)) { $failures.Add('v4 limite de visita em sequência') }
$xml = _parse_content '<catalog xmlns:x="urn:test"><book id="b1"><title>Ana</title></book><x:book id="b2">Bruno</x:book></catalog>' $null
$xmlCases = @(
  @{ Path = 'first(.book.@id)'; Expected = 'b1' },
  @{ Path = '.book.title.text()'; Expected = 'Ana' },
  @{ Path = '.["{urn:test}book"].text()'; Expected = 'Bruno' }
)
foreach ($case in $xmlCases) {
  $actual = resolve_dsl_data -data $xml.DocumentElement -path $case.Path
  if ($actual -ne $case.Expected) { $failures.Add("xml $($case.Path): esperado=$($case.Expected) obtido=$actual") }
}
if ($null -ne (_parse_content '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x/>' $null)) { $failures.Add('xml doctype aceito') }
$xmlVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-xml.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$catalogRoot = (_parse_content $xmlVectors.xml $null).psbase.DocumentElement
foreach ($case in $xmlVectors.cases) {
  $actual = resolveDslData $catalogRoot $case.path
  if (-not [StringComparer]::Ordinal.Equals($actual, $case.expected)) {
    $failures.Add("xml $($case.id): esperado=$($case.expected) obtido=$actual")
  }
}
foreach ($path in $xmlVectors.invalid) {
  if ($null -ne (resolveDslData $catalogRoot $path)) { $failures.Add("xml invalido aceito: $path") }
}
$shadowXml = [xml]'<r><i id="A" name="fake"><InnerText>ok</InnerText><ChildNodes>!</ChildNodes></i><i id="a"/></r>'
if ((resolveDslData $shadowXml.DocumentElement 'all(.i.@id)') -cne '["A","a"]') { $failures.Add('xml ordinal') }
if ((resolve_dsl_data $shadowXml.DocumentElement 'count(.i[?(@.@id="A")])') -cne '1') { $failures.Add('xml igualdade ordinal') }
if ((resolveDslData $shadowXml.DocumentElement 'first(.i.text())') -cne 'ok!') { $failures.Add('xml InnerText') }
if ((resolveDslData $shadowXml.DocumentElement 'first(.i.InnerText.text())') -cne 'ok') { $failures.Add('xml ChildNodes') }
$mixedXml = [xml]'<r><i>a<!--omitir--><![CDATA[b]]><k>c</k>d</i>fora</r>'
if ((resolve_dsl_data $mixedXml.DocumentElement '.i.text()') -cne 'abcd') { $failures.Add('xml texto misto') }
if ((resolve_dsl_data $mixedXml.DocumentElement '.i') -cne 'abcd') { $failures.Add('xml valor misto') }
$deepXml = [xml]('<r>' + ('<i>' * 33) + 'x' + ('</i>' * 33) + '</r>')
if ($null -ne (resolveDslData $deepXml.DocumentElement '.text()')) { $failures.Add('xml profundidade 33') }
if ((resolveDslData $deepXml.DocumentElement '.i.text()') -cne 'x') { $failures.Add('xml profundidade 32') }
$wideXml = [xml]('<r>' + ('<i/>' * 10000) + '</r>')
if ($null -ne (resolveDslData $wideXml.DocumentElement 'count(.ausente)')) { $failures.Add('xml visitas') }
$xmlDense = [xml]('<r><row>' + ('<k>x</k>' * 1025) + '</row></r>')
if ($null -ne (resolveDslData $xmlDense.DocumentElement 'count(.row[?(@.k)]->value)')) { $failures.Add('xml 1025') }
$rowNode = $xmlDense.DocumentElement.psbase.FirstChild
[void]$rowNode.RemoveChild($rowNode.psbase.LastChild)
if ((resolveDslData $xmlDense.DocumentElement 'count(.row[?(@.k)]->value)') -cne '1024') { $failures.Add('xml 1024') }
if ((resolveDslData $xmlDense.DocumentElement 'count(.row[?(@.k)]->item)') -cne '1') { $failures.Add('xml item unico') }
$regexVectors = Get-Content -LiteralPath (Join-Path $root 'tests\conformance\selectors-v4-regex.json') -Encoding UTF8 -Raw | ConvertFrom-Json
foreach ($case in $regexVectors.cases) {
  $actual = resolveDslData $regexVectors.data $case.path
  if (-not [StringComparer]::Ordinal.Equals($actual, $case.expected)) {
    $failures.Add("regex $($case.id): esperado=$($case.expected) obtido=$actual")
  }
}
foreach ($path in $regexVectors.invalid) {
  $messages = [Collections.Generic.List[string]]::new()
  $bad = resolve_dsl_data $observed $path { param($message, $type) $messages.Add("$type $message") }
  $position = $path.IndexOf('regex(')
  if ($null -ne $bad -or $messages.Count -ne 1 -or $messages[0] -cne "e INVALID_PATH regex $position") {
    $failures.Add("regex invalida ou diagnostico incorreto: $path")
  }
}
if ($observed.reads -ne 0) { $failures.Add('regex invalida percorreu os dados') }
if ((resolveDslData $catalogRoot 'all(.livro[?(regex(@.@class,"^botao","i"))].@id)') -cne '["a","c"]') { $failures.Add('regex atributo') }
if ((resolveDslData $catalogRoot 'all(.livro[?(regex(name(@.titulo),"^TITULO$","i"))]->value)') -cne '["sol","sol","lua","sol"]') { $failures.Add('regex nome XML') }
if ((resolveDslData $catalogRoot 'all(.livro[?(!regex(@.titulo.text(),"sol",""))].@id)') -cne '["b","d"]') { $failures.Add('regex negacao multivalorada') }
if ($null -ne (resolveDslData $regexVectors.data 'count(.items[?(!regex(@.n,"x",""))]->name)')) { $failures.Add('regex projecao negativa') }
$badPattern = 'count(.items[?(regex(@.n,"segredo[","i"))])'
if ($null -ne (resolveDslData $regexVectors.data $badPattern { 'saida'; throw 'falha' })) { $failures.Add('regex callback') }
$regexAst = _parse_selector 'all(.items[?(regex(@.n,"sol","im"))][?(regex(@.n,"sol","mi"))].id)'
$firstPattern = $regexAst.steps[1].predicate.term
if (-not [object]::ReferenceEquals($firstPattern, $regexAst.steps[2].predicate.term)) { $failures.Add('regex compilada novamente') }
if ($firstPattern.MatchTimeout.TotalMilliseconds -ne 100) { throw 'regex sem limite nativo' }
$timeoutMessages = [Collections.Generic.List[string]]::new()
$timeoutData = @{ items = @(@{ n = 'a' }, @{ n = ('a' * 5000 + 'x') }) }
$timeoutResult = resolveDslData $timeoutData 'count(.items[?(regex(@.n,"^(a+)+$",""))])' {
  param($msg, $level)
  $timeoutMessages.Add("$level $msg")
}
if ($null -ne $timeoutResult -or $timeoutMessages.Count -ne 1 -or $timeoutMessages[0] -cne 'e TIMEOUT_EXCEEDED regex 15') {
  $failures.Add('regex timeout nativo ou resultado parcial')
}
# O transporte simulado existe apenas neste escopo.
& {
  $events = [Collections.Generic.List[string]]::new()
  function _fetch_raw { $events.Add('fetch'); return $null }
  $invalidSource = '$' + '{"https://example.invalid"}count(.x[?(regex(@,"segredo[","i"))])'
  $result = resolveParserExpression $invalidSource @{} { param($msg, $level) $events.Add("$level $msg") }
  if ($null -ne $result -or $events.Count -ne 1 -or $events[0] -cne 'e INVALID_PATH regex 11') {
    $failures.Add('regex invalida chegou ao transporte ou revelou o padrao')
  }
}
if ($failures.Count -gt 0) { throw ($failures -join [Environment]::NewLine) }
Write-Output "PASS powershell conformance ($($vectors.cases.Count + $vectors.detection.Count + $requestVectors.cases.Count + $requestVectors.invalid.Count + $selectorVectors.cases.Count + $selectorVectors.invalid.Count + $xmlCases.Count) casos; seletores v4 incluindo $($xmlVectors.cases.Count + $xmlVectors.invalid.Count) vetores XML, $($regexVectors.cases.Count + $regexVectors.invalid.Count) vetores regex e limites verificados)"
