# Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0
param([Parameter(Mandatory)][uri]$Origin)

$ErrorActionPreference = 'Stop'
if ($Origin.Host -ne '127.0.0.1' -or $Origin.Scheme -ne 'http') { throw 'Fixture fora do loopback' }
. (Join-Path $PSScriptRoot '../../src/ps/dsl.ps1')

function Test-HeadSelection {
  param($Route, $Request, $Selector, $Expected, $Options = @{})
  $uri = [uri]::new($Origin, $Route)
  $source = '${"' + $uri.AbsoluteUri + '";request=' + (ConvertTo-Json $Request -Depth 8 -Compress) + '}' + $Selector
  $actual = resolveParserExpression $source $Options
  if ($null -eq $Expected) {
    if ($null -ne $actual) { throw "Esperada ausencia em $Route $Selector" }
  } elseif ($actual -cne $Expected) {
    throw "Valor divergente em $Route $Selector (esperado $Expected)"
  }
}

$head = @{ method = 'HEAD'; query = @{ page = 2 } }
Test-HeadSelection '/missing' $head '.status' '404'
Test-HeadSelection '/missing' $head '.headers.["x-visible"]' 'fixture'
Test-HeadSelection '/missing' $head '.headers.["set-cookie"]' $null
Test-HeadSelection '/missing' $head '.body' $null
Test-HeadSelection '/missing' $head '.url' ([uri]::new($Origin, '/missing').AbsoluteUri)
$private = @{ method = 'HEAD'; headers = @{ 'X-Key' = @{ env = 'KEY' } } }
Test-HeadSelection '/private' $private '.status' '204' @{ env = @{ KEY = 'one' } }
Test-HeadSelection '/private' $private '.status' '204' @{ env = @{ KEY = 'two' } }
Test-HeadSelection '/redirect' $private '.body' $null @{ env = @{ KEY = 'one' } }
Test-HeadSelection '/absent-env' $private '.status' $null
$post = @{ method = 'HEAD'; body = @{ encoding = 'json'; value = @{ id = 7 } } }
Test-HeadSelection '/stream' $post '.status' '200'
Test-HeadSelection '/done' @{ method = 'HEAD' } '.status' '204'
Test-HeadSelection '/unsupported' @{ method = 'HEAD' } '.headers.["x-repeated"]' 'first, second'
Test-HeadSelection '/unsupported' @{ method = 'HEAD' } '.headers.["content-type"]' 'text/plain'
Test-HeadSelection '/unsupported' @{ method = 'HEAD' } '.headers.psobject' 'chave'
$levels = [Collections.Generic.List[string]]::new()
$source = '${"' + ([uri]::new($Origin, '/unsupported')).AbsoluteUri + '";{"method":"HEAD"}}.status'
$status = resolveParserExpression $source @{} {
  param($message, $level)
  $levels.Add($level)
  throw 'fixture de callback'
}
if ($status -cne '405' -or 'w' -notin $levels) { throw 'Status ou diagnostico de capacidade ausente' }

foreach ($route in @('/drop', '/stall')) {
  $messages = [Collections.Generic.List[string]]::new()
  $source = '${"' + ([uri]::new($Origin, $route)).AbsoluteUri + '";{"method":"HEAD","body":{"encoding":"text","value":"fixture"}}}.status'
  $timer = [Diagnostics.Stopwatch]::StartNew()
  $value = resolveParserExpression $source @{} { param($msg, $level) $messages.Add($msg) }
  $expectedMessage = if ($route -eq '/stall') { 'Metadata request timed out' } else { 'Metadata request failed' }
  if ($null -ne $value -or $expectedMessage -notin $messages) { throw "Diagnostico divergente em $route" }
  if ($route -eq '/stall' -and $timer.Elapsed.TotalSeconds -lt ($script:MAX_NETWORK_TIMEOUT - 1)) { throw 'Timeout prematuro' }
}
