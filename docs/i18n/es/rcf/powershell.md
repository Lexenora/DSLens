# Sub-RCF — PowerShell

[Português (Brasil)](../../../rcf/powershell.md) · [English (US)](../../en-US/rcf/powershell.md) · **Español**

## 1. Ámbito y precedencia

Este archivo especializa `../../RCF.md` para `./src/ps/dsl.ps1`. El RCF global prevalece. La implementación existente DEBE actualizarse hasta la conformidad plena, preservando la compatibilidad pública válida y las correcciones defensivas.

## 2. Runtime y superficie pública

El binding de PowerShell DEBE soportar Windows PowerShell 5.1 y PowerShell 7.4 o superior mientras dichos runtimes permanezcan declarados. La API canónica incluye `hasParserExpression([string] source)`, `resolveDslData([object] data, [string] path, [ScriptBlock] callback)` y `resolveParserExpression([string] source, [hashtable] options, [ScriptBlock] callback)`. `has_parser_expression`, `resolve_dsl_data` y `resolve_parser_expression` DEBEN permanecer alias heredados compatibles. `main` y la ejecución directa PUEDEN recibir el primer argumento o `DSL_INPUT`, dot-source NO DEBE autoejecutarse.

`resolve_parser_expression` DEBE permanecer síncrona y fail-safe. El callback opcional DEBE recibir `($msg, $type)`. `main` DEBE serializar ejecución por mutex, reiniciar el reloj global de la demanda y liberar el recurso incluso si hay un fallo.

El proveedor `envValues` opcional DEBE ser `hashtable` inyectada. La implementación NO DEBE consultar `$env:` implícitamente para resolver cabeceras. El transporte v2 DEBE aplicar `query`, `GET`/`POST`, cabeceras y cuerpo mediante las APIs HTTP nativas.

El perfil v3 DEBE implementar el parser de selectores del RCF global §5.1.1 sin `Invoke-Expression` ni XPath arbitrario. La tokenización por `-split '\.'` NO es suficiente para nombres delimitados, comodín, recursión, filtros `?()` o funciones de resultado. El binding DEBE compilar la consulta en pasos explícitos antes de navegar. PowerShell 5.1 y 7.4+ DEBEN producir la misma cardinalidad textual para `first`, `all`, `count` y `exists`.

## 3. Comportamiento preservado

El perfil actual DEBE conservar comillas simples o dobles, URL HTTP(S), GET por defecto, intentos GET mediante `Invoke-RestMethod`, `Invoke-WebRequest` y `WebClient`, solicitud v2 mediante `Invoke-RestMethod`, JSON, XML y YAML condicionado a `ConvertFrom-Yaml`, campo, índice base cero y filtro textual exacto, conversión final a `[string]`, retorno `$null` en fallo, caché en memoria mediante la identidad integral con TTL de 60 s, rechazo de múltiples expresiones y resultado anidado.

Los valores heredados comprobados incluyen profundidad 5, encadenamiento 3, ejecución 90 s, red 30 s, demanda DSL 45 s, global 300 s, máximo de caché declarado 512, tres intentos, backoff declarado 200–2000 ms y espera de mutex 5 s. Una constante declarada pero no aplicada integralmente DEBE tratarse como divergencia, no como comportamiento garantizado.

## 4. Especificidades y divergencias

TLS, `ExecutionPolicy`, mutex global Windows, tipos XML del .NET y estrategias de fetch son detalles del binding y NO DEBEN contaminar el contrato común.

El código declara comillas invertidas, fuente inline/archivo, opciones, `.find`, comodín, preservación de texto externo, profundidad/chain efectivos y máximo de caché, pero no los implementa integralmente. El timeout de fetch usa 15 s por intento, `MAX_NETWORK_TIMEOUT`, `MAX_EXECUTION_TIMEOUT`, códigos de error, límites de backoff y `CACHE_MAX_ENTRIES` no gobiernan todos los caminos. Las pruebas actuales dependen de red y validan principalmente la URL resultante. Estas diferencias DEBEN corregirse o eliminarse de la superficie declarada conforme al perfil canónico y DEBEN cubrirse por pruebas sin red comunes.

XML DEBE usar APIs .NET con entidad externa deshabilitada cuando el contenido textual sea parseado. La entrada con `<!DOCTYPE` DEBE rechazarse antes de `[xml]` si no hay control seguro equivalente. La selección XML v3 usa `.elemento`, `.@atributo`, `.text()` y nombres expandidos `{uri}local`. `SelectNodes` con string proporcionado por usuario NO DEBE usarse para ejecutar XPath arbitrario.

## 5. Empaquetado y documentación

La distribución de PowerShell PUEDE ofrecer un script autosuficiente y un módulo, siempre que ambos preserven la misma API. Cada función pública o interna DEBE incluir ayuda breve basada en comentarios cuando la implementación sea autorizada. El artefacto DEBE conservar el aviso MPL-2.0 y origen comprobado.

## 6. Validación futura

La validación DEBE ejecutarse en PowerShell 5.1 y 7.4+, sin red para vectores canónicos y con servidor local controlado para fetch. DEBE cubrir importación, ejecución directa, `DSL_INPUT`, callback, caché positiva y negativa, TTL, mutex, límites, JSON/XML/YAML disponible e indisponible, errores normalizados y ausencia de excepción.
