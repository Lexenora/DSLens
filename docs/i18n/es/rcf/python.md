# Sub-RCF — Python

[Português (Brasil)](../../../rcf/python.md) · [English (US)](../../en-US/rcf/python.md) · **Español**

## 1. Ámbito y precedencia

Este archivo especializa `../../RCF.md` para `./src/py/dsl.py`. El RCF global prevalece. Python DEBE constituir una implementación equivalente y DEBE actualizarse hasta plena conformidad, sin precedencia inferior ni superior respecto de los demás lenguajes.

## 2. Runtime y superficie pública

Python 3.11 o superior DEBE ser homologado. La API canónica incluye `hasParserExpression(source: str)`, `resolveDslData(data: Any, path: str, callback: Callable | None)` y `resolveParserExpression(source: str, options: Mapping | None, callback: Callable | None)`. `has_parser_expression`, `resolve_dsl_data` y `resolve_parser_expression` DEBEN permanecer alias heredados compatibles. `main` y ejecución directa PUEDEN recibir el primer argumento o `DSL_INPUT`, y la importación NO DEBE autoejecutarse.

La API DEBE permanecer síncrona y fail-safe. El callback opcional DEBE recibir `(message, type)`. Cada función y método DEBE incluir una cadena de documentación breve conforme `../../RCF.md` §9.

El proveedor `env` opcional DEBE ser un mapa inyectado en `resolve_parser_expression`. La implementación NO DEBE consultar `os.environ` implícitamente para resolver cabeceras. El transporte v2 DEBE aplicar `query`, `GET`/`POST`, cabeceras y cuerpo mediante las APIs nativas de `urllib`.

El perfil v3 DEBE implementar analizador y AST propios para los selectores del RCF global §5.1.1. Las expresiones de filtro NO PUEDEN usar `eval`, `ast.literal_eval` sobre expresión compuesta, XPath externo ni acceso a atributo Python. La selección en mapas DEBE usar únicamente claves propias. Un objeto Python arbitrario no debe exponer métodos, descriptores ni atributos heredados como datos.

## 3. Convergencia obligatoria

La implementación mantiene caché de sesión y dependencia YAML opcional. La caché persistente y el mecanismo alternativo de sockets se eliminaron del núcleo para eliminar efectos y respuestas divergentes. YAML no disponible DEBE ser una capacidad diagnosticable. La tokenización y normalización DEBEN permanecer cubiertas por los vectores comunes.

Los valores predeterminados compartidos DEBEN corresponder al manifiesto y a los vectores comunes. Resultado, error, normalización textual, ordenación, filtros, índices, límites y rechazos DEBEN ser equivalentes a PowerShell, TypeScript y JavaScript.

XML v3 DEBE usar `xml.etree.ElementTree` o analizador seguro equivalente con rechazo previo de `<!DOCTYPE`. Elementos, atributos, texto y nombres expandidos `{uri}local` DEBEN ser preservados. XPath arbitrario mediante `find`, `findall` o predicado proporcionado por el usuario está prohibido. Únicamente los pasos compilados de DSLens pueden seleccionar nodos.

## 4. Distribución

Python DEBE poder usarse por fuente, Git, submódulo y paquete idiomático futuro. Una dependencia de ejecución solo DEBE existir cuando sea necesaria. YAML PUEDE ser un extra opcional. La ruta DEBE partir de `__file__` o configuración explícita, nunca del directorio actual.

## 5. Validación

La validación DEBE ejecutarse en Python 3.11 o superior, usar los vectores offline comunes y cubrir importación, CLI, `DSL_INPUT`, callback, caché, JSON/XML/YAML disponibles e indisponibles, límites, excepciones aisladas y servidor HTTP local. El uso de la API real DEBE seguir siendo opcional.
