# RCF global — DSLens

[Português (Brasil)](../../../RCF.md) · [English (US)](../en-US/RCF.md) · **Español**

## 1. Autoridad, alcance y conformidad

Este RCF define el contrato funcional, arquitectónico y público de DSLens. DEBE complementar `./AGENTS.md`. El procesamiento de la IA, las FT, Git y las operaciones del repositorio siguen bajo la norma superior. Los sub-RCF DEBEN especializar solo su ámbito y NO DEBEN debilitar este archivo.

El orden normativo del producto es `./RCF.md` → sub-RCF aplicable → manifiesto canónico publicado → `./README.md`. Toda divergencia entre implementación, compilación, paquete, manifiesto o documentación DEBE tratarse como incumplimiento. El RCF NO DEBE inferirse de una implementación divergente.

Se aplican `./AGENTS.md` §§0.13, 10–14 y `./.ia.rules/core/contracts.md` CT-1–CT-4. El lenguaje normativo sigue `./.ia.rules/core/concepts/microconceitos.md` MN-2119, MN-DENS, MN-PRES, MN-REF y MN-VAL.

### 1.1 Idiomas de la documentación

Solo el README y el RCF completo (índice y módulos) DEBEN estar disponibles en portugués de Brasil (PT-BR), inglés de EE. UU. (EN-US) y español (ES). PT-BR sigue siendo el idioma principal del proyecto y la fuente de autoridad en las rutas originales. La gobernanza queda fuera de este alcance.

Cada documento DEBE ofrecer enlaces directos al mismo documento en los tres idiomas dentro de la misma revisión. En GitHub Pages, la entrada a estos documentos DEBE usar EN-US por defecto y respetar la elección explícita del lector. Las revisiones anteriores a la internacionalización conservan sus idiomas originales.

Toda incorporación, modificación o eliminación DEBE actualizar las tres ediciones en el mismo conjunto de cambios. La revisión DEBE confirmar la equivalencia de significado, fuerza normativa, excepciones, ejemplos y referencias. La validación automática DEBE rechazar antes de publicar las ediciones ausentes, huérfanas, desactualizadas o con estructuras, destinos o ejemplos incompatibles.

## 2. Finalidad y límites

DSLens es una especificación implementable y una familia de bibliotecas para resolver valores de forma declarativa y determinista en datos estructurados. El núcleo DEBE transformar una expresión DSL y una fuente autorizada en texto o un fallo normalizado, sin evaluar código, hacer scraping ni aplicar heurísticas.

El proyecto NO DEBE ser un analizador genérico, selector HTML, motor de automatización imperativa ni lenguaje de ejecución arbitraria. Las operaciones de red del núcleo DEBEN ser de solo lectura por HTTP `GET`. Se prohíben la mutación, la autenticación implícita y los efectos externos no declarados.

El límite de GET anterior corresponde al perfil base v1. El perfil v2 especifica el transporte POST explícito en §5.1. La extensión de metadatos de §15 especializa exclusivamente las solicitudes HEAD con las mismas restricciones de autorización de origen y efectos.

## 3. Taxonomía y raíces

- **Contrato canónico** define la semántica independiente del lenguaje en este RCF y en los esquemas.
- **Implementación** materializa el contrato en un lenguaje.
- **Binding** adapta la API canónica a los usos del lenguaje.
- **Adaptador** aísla la integración con un entorno o recurso externo al núcleo.
- **Wrapper** conserva el contrato y cambia solo la forma de consumo.
- **Hook** es una extensión tipada que se activa en un punto declarado del ciclo de vida.
- **Compilación** es un artefacto derivado para un consumidor y entorno de ejecución determinados.
- **Código generado** es un archivo reproducible con fuente y generador declarados.
- **Paquete** es una unidad distribuible por un canal específico.
- **Protocolo de interoperabilidad** es la representación común de entrada, resultado, fallo y metadatos.

La raíz del repositorio DEBE contener gobernanza, documentación, manifiestos y automatización transversal. Las implementaciones DEBEN residir en `./src/<família>/`. Los artefactos publicados DEBEN residir en una raíz de distribución declarada y NO DEBEN exponer `./src`, pruebas, caché ni configuración de desarrollo.

## 4. Familias y estado

La sintaxis y su semántica forman el contrato canónico. Los lenguajes, entornos de ejecución y formatos de distribución son implementaciones equivalentes. Ninguno DEBE recibir precedencia funcional. Las familias iniciales son PowerShell, Python, TypeScript y JavaScript. Se DEBEN añadir lenguajes siempre que existan una implementación sostenible, pruebas de conformidad y un canal de distribución aplicable.

Estado documentado al 2026-07-16

| Familia | Estado | Evidencia | Autoridad |
|---|---|---|---|
| PowerShell | existente, convergencia obligatoria | `./src/ps/dsl.ps1` | implementación equivalente |
| Python | existente, convergencia obligatoria | `./src/py/dsl.py` | implementación equivalente |
| TypeScript | implementada y probada | `./src/ts/` | fuente de importación opcional |
| JavaScript | implementada y probada | `./package/dslens/dist/javascript/` | transpilación para cliente y servidor |
| otras | futuras | ausente | sub-RCF futuro obligatorio |

Las funciones futuras NO DEBEN anunciarse como implementadas. PowerShell y Python DEBEN actualizarse hasta cumplir el contrato canónico y los vectores comunes. La compatibilidad pública válida DEBE conservarse durante la convergencia. Ninguna implementación DEBE convertirse en la única referencia semántica.

## 5. Gramática y semántica canónicas

### 5.1 Forma mínima

```ebnf
expression = "${", quote, source, quote, "}", path ;
quote      = "\"" | "'" ;
path       = { member | index | filter } ;
member     = ".", identifier ;
index      = "[", non-negative-integer, "]" ;
filter     = "[@", identifier, "=", quote, literal, quote, "]" ;
request-expression = "${", quote, source, quote, ";", [ "request", "=" ], request-object, "}", path ;
request-object = JSON-object ;
```

El perfil canónico v1 DEBE aceptar exactamente una expresión por entrada. `source` DEBE ser una URL HTTP(S) absoluta. `member` DEBE seleccionar un miembro por nombre literal. `index` DEBE usar base cero. `filter` DEBE seleccionar la primera aparición cuyo atributo o miembro coincida exactamente con el texto. La ausencia, los tipos incompatibles, índices fuera de rango, expresiones mal formadas y fuentes inválidas DEBEN fallar sin recurrir a heurísticas.

El texto sin expresión DEBE devolverse intacto. El texto con apertura `${` mal formada DEBE fallar. El contenido externo combinado con una expresión, las expresiones múltiples, los resultados con una nueva expresión y el encadenamiento recursivo NO DEBEN formar parte del perfil canónico v1.

Las comillas invertidas, fuentes en línea, archivos locales o remotos, `.find()`, interpolación parcial y métodos HTTP distintos de GET/POST siguen fuera del contrato estable. El comodín solo es estable en v3 como paso delimitado `[*]`. Otros patrones de coincidencia, glob o `.find()` NO DEBEN aceptarse como equivalentes.

El perfil v2 añade exactamente un segundo parámetro opcional `request` en las formas equivalentes `; request={...}` y `; {...}`. El segundo parámetro posicional DEBE significar `request`. Cualquier otro parámetro futuro DEBE tener nombre. Combinar las formas posicional y nominal, usar nombres desconocidos, objetos que no sean JSON o parámetros adicionales DEBE producir un fallo. Omitir `request` conserva el perfil v1 completo con `GET`, sin cuerpo ni cabeceras personalizadas.

`request` PUEDE contener `method`, `query`, `headers` y `body`. `method` acepta solo `GET` o `POST` y usa `GET` por defecto. `query` DEBE ser un objeto de escalares serializados de forma determinista. `headers` DEBE ser un objeto de cadenas o referencias `{ "env": "NOME" }`. `Host`, `Content-Length`, `Connection` y equivalentes controlados por el entorno DEBEN rechazarse. `body` solo PUEDE existir en `POST` y declara `encoding` (`json`, `form` o `text`) y `value`. Las referencias de entorno DEBEN resolverse mediante un proveedor inyectado. Los navegadores y workers NO DEBEN leer implícitamente el entorno global. La ausencia de un valor produce un fallo sin exponer nombres ni contenido sensibles. Una cabecera sensible NO DEBE cruzar orígenes al redirigir.

### 5.1.1 Selectores estructurales compatibles

El perfil v3 añade consultas estructurales sobre datos cargados y fuentes v1/v2 sin alterar las rutas válidas anteriores. La sintaxis reutiliza conceptos de JSONPath, XPath y YAMLPath con raíz implícita de DSLens sin copiar esos lenguajes. La forma estable es la siguiente.

```ebnf
selector-expression = result-function, "(", selector-path, ")" | selector-path ;
result-function     = "first" | "all" | "count" | "exists" ;
selector-path       = { step } ;
step                = member | quoted-member | xml-attribute | xml-text | index | wildcard | recursive | filter ;
quoted-member       = ".", "[", quote, literal, quote, "]" ;
xml-attribute       = ".", "@", name-or-expanded-name ;
xml-text            = ".", "text", "(", ")" ;
wildcard            = "[*]" ;
recursive           = "..", ( identifier | "[", quote, literal, quote, "]" | "@", name-or-expanded-name ) ;
filter              = "[?", "(", predicate, ")", "]" | legacy-filter ;
legacy-filter       = "[@", identifier, "=", quote, literal, quote, "]" ;
predicate           = existence | comparison ;
existence           = "@", selector-path ;
comparison          = "@", selector-path, comparator, scalar ;
comparator          = "=" | "!=" | ">" | ">=" | "<" | "<=" ;
scalar              = quoted-string | number | "true" | "false" | "null" ;
```

`member`, `index` y `legacy-filter` conservan toda la semántica de v1. `quoted-member` selecciona nombres de propiedades o elementos con caracteres especiales. Se admiten comillas simples o dobles y solo se reconoce la barra inversa para escapar la propia comilla y la barra inversa. Índices negativos, segmentos, uniones de campos, ordenación y proyecciones transformadoras quedan fuera de v3 por su coste semántico y por conflictos con el retorno textual actual.

`wildcard` expande todos los hijos directos de un mapa, objeto, secuencia o elemento XML en el orden nativo determinista del formato. `recursive` busca en profundidad en preorden desde el nodo actual dentro de los límites de seguridad. El nuevo filtro `?()` opera elemento por elemento en secuencias o conjuntos de nodos y solo admite existencia y comparación escalar. Se prohíben operadores lógicos, llamadas a funciones y expresiones aritméticas.

Las funciones de resultado son explícitas y solo pueden envolver toda la consulta. Tras `${...}`, la selección PUEDE empezar por `.`, `[`, `first(`, `all(`, `count(` o `exists(`. Sin función prevalece la compatibilidad con v1. Un resultado devuelve texto, varios resultados con sintaxis nueva devuelven JSON compacto determinista y un conjunto vacío devuelve ausencia. `first(path)` devuelve el primer elemento en orden de selección o ausencia. `all(path)` siempre materializa una lista JSON compacta. `count(path)` devuelve un recuento decimal. `exists(path)` devuelve `true` o `false`.

### 5.1.2 Modelo de datos de los selectores

La evaluación usa un conjunto ordenado de cero o más nodos. Cada paso recibe y devuelve un conjunto. Los duplicados por identidad de nodo DEBEN eliminarse conservando la primera aparición. La ausencia es un conjunto vacío. `null` es un valor existente que puede materializarse como `null` en `all`, pero devuelve ausencia en modo heredado sin función para preservar v1. Un tipo incompatible en un paso estructural devuelve un conjunto vacío, salvo una consulta mal formada, que falla con `INVALID_EXPRESSION` o `INVALID_PATH`.

JSON y YAML comparten semántica para mapas, secuencias y escalares equivalentes. Las propiedades solo acceden a miembros propios. Se prohíben cadenas de prototipos, atributos de clase, métodos, getters y ejecución de código. XML conserva elementos, atributos, texto, espacios de nombres y orden documental cuando el entorno los expone. Los elementos se seleccionan por nombre local o expandido `{uri}local` en `quoted-member`, los atributos con `.@nome` o `.@{uri}nome` y el texto con `.text()`. Se prohíben XPath arbitrario, entidades externas, DTD externas, HTML y conversión de XML a JSON.

### 5.1.3 Límites y seguridad de las consultas

Los límites comunes de referencia de v3 son 2048 caracteres por consulta, 64 pasos sintácticos, 32 niveles de recursión, 10 000 nodos visitados, 1024 resultados materializados, 32 filtros por consulta y 512 caracteres por literal. Una implementación PUEDE reducir un límite por entorno solo si se documenta y prueba. Superarlo produce un fallo seguro y telemetría sin datos sensibles.

Las consultas, filtros y datos externos son entradas no confiables. Durante la selección las implementaciones NO DEBEN usar `eval`, `Invoke-Expression`, compilación dinámica, XPath arbitrario, deserialización insegura, YAML con etiquetas ejecutables ni acceso al entorno, prototipos, métodos o propiedades heredadas. XML DEBE desactivar entidades externas y DTD cuando sea configurable. Si el analizador nativo carece de controles suficientes, toda entrada con `<!DOCTYPE` DEBE rechazarse antes del análisis.

### 5.2 Flujo de procesamiento

El flujo DEBE seguir el orden detección → validación de expresión y fuente → obtención autorizada → interpretación estructural → navegación determinista → normalización textual → resultado. Las implementaciones DEBEN preservar el orden semántico incluso al optimizar etapas internas.

El perfil base certificado DEBE admitir JSON y XML. Un perfil adicional PUEDE incluir YAML si hay un analizador seguro y compatible. Su ausencia DEBE distinguirse en el perfil de capacidades y NO DEBE cambiar silenciosamente la interpretación a otro formato. HTML NO DEBE interpretarse.

## 6. Entradas, salidas, fallos y telemetría

La entrada pública canónica es texto. El éxito DEBE devolver una representación textual determinista del valor terminal. Un fallo previsto DEBE devolver ausencia (`null`, `None` o equivalente idiomático asignado a `null` en el protocolo) y NO DEBE propagar excepciones al consumidor de la fachada segura ante fallos.

Cada implementación DEBE exponer detección de expresiones, resolución síncrona sobre datos estructurados cargados y una fachada de resolución de fuentes según las capacidades del entorno. La superficie canónica multilenguaje DEBE usar `hasParserExpression(source)`, `resolveDslData(data, path, callback?)` y `resolveParserExpression(source, options?, callback?)` en ese orden. `source` y `path` DEBEN ser texto. `data` admite un valor estructurado nativo. `options` DEBE ser un objeto, mapa o tabla hash equivalente. `callback` DEBE ser invocable o ScriptBlock equivalente y opcional. El binding PUEDE conservar un alias idiomático heredado, que NO DEBE sustituir la superficie canónica ni divergir de ella. La asincronía del entorno solo PUEDE cambiar la envoltura del retorno a `Promise` o equivalente declarado.

El protocolo de resultado estructurado para adaptadores, asincronía e interoperabilidad DEBE contener `ok`, `value`, `error` y `metadata`. `value` DEBE ser texto o `null`. `error` DEBE contener código estable, etapa y mensaje seguro. `metadata` PUEDE incluir implementación, versión, caché y duración. Los mensajes NO DEBEN exponer secretos, credenciales, contenido sensible ni rutas locales.

Los códigos mínimos son `INVALID_EXPRESSION`, `INVALID_SOURCE`, `FETCH_FAILED`, `TIMEOUT`, `PARSE_FAILED`, `INVALID_PATH`, `CHAIN_FORBIDDEN`, `BUSY`, `UNSUPPORTED_CAPABILITY` y `INTERNAL_FAILURE`.

La telemetría opcional DEBE recibir un mensaje y una gravedad estable. Los bindings PUEDEN conservar las gravedades heredadas `t`, `l`, `i`, `w`, `e`. El protocolo común DEBE asignarlas a `step`, `log`, `info`, `warning`, `error`. Los fallos del callback NO DEBEN alterar el resultado de la resolución.

## 7. Sincronía, estado, caché y límites

La API síncrona DEBE seguir siendo canónica cuando el entorno permita la obtención síncrona. Los entornos que prohíban red síncrona, incluido el hilo principal del navegador, DEBEN separar la obtención asíncrona de la resolución síncrona. El núcleo síncrono DEBE aceptar datos ya obtenidos. La fachada asíncrona PUEDE obtenerlos e invocar el mismo núcleo. NO SE DEBE obligar al consumidor síncrono a usar `Promise`, callbacks o workers.

La fachada asíncrona DEBE preservar valor, error, metadatos y orden. DEBE declarar tiempo de espera, cancelación, concurrencia, reentrada y efectos. NO DEBE sustituir ni alterar la API síncrona. Un worker PUEDE encapsular una operación sin cambiar su semántica.

La caché DEBE ser opcional, limitada, invalidable y semánticamente transparente. La clave DEBE cubrir la fuente normalizada, la ruta y toda opción que altere el resultado. PUEDE existir caché negativa con TTL declarado. La caché persistente NO DEBE ser requisito del núcleo y DEBE permanecer en un adaptador con privacidad, aislamiento y política de caducidad. Los límites y valores predeterminados publicados DEBEN figurar en el manifiesto. NO DEBEN relajarse en silencio.

## 8. Extensibilidad y entornos

El núcleo DEBE permanecer independiente de DOM, Node.js, frameworks, workers, sistemas de archivos, procesos, binarios, servicios externos y detección heurística del entorno. Las dependencias del entorno DEBEN entrar por binding, adaptador, hook, subruta o condición de exportación.

Cada hook DEBE declarar nombre, versión, ciclo, orden, entrada congelada, retorno estructurado, sincronía, reentrada, cancelación, aislamiento, errores y estabilidad. La ausencia de hooks opcionales NO DEBE impedir el funcionamiento del núcleo. Los hooks NO DEBEN modificar el estado gestionado fuera de una acción autorizada ni absorber fallos contractuales. Se aplican `./.ia.rules/core/contracts.md` CT-2 y CT-3.

Los perfiles previstos son `core`, `browser`, `worker`, `node`, `server`, `ssr`, `build` y `test`. Cada compilación DEBE declarar exactamente los perfiles incluidos. Importar `browser` NO DEBE cargar código de Node.js ni de servidor.

Las clases DEBERÍAN representar estado, ciclo de vida o estrategias sustituibles. La composición e inyección DEBERÍAN prevalecer sobre la herencia rígida. Las funciones puras DEBEN seguir permitidas cuando reduzcan el estado y el tamaño del paquete. La orientación a objetos NO DEBE introducir abstracciones sin función, estado global, herencia profunda ni pérdida desproporcionada de eliminación de código sin uso.

La integración de DSLens con HTML/Markdown DEBE permanecer en un plugin opcional y desacoplado del navegador, dependiente de la API pública de la biblioteca y regido por `./docs/rcf/browser-plugin.md`. El núcleo NO DEBE descubrir el DOM, interpretar texto documental, renderizar marcado, cargar CSS, observar el ciclo de vida de la página ni incorporar funciones auxiliares `$`. FormulaKit es la única autoridad e implementación de cada función `$.<nome>()`, con nombre público exacto, integración opcional, política de ausencia `ignore|fail` (por defecto `ignore`) y procedencia validada antes de la ejecución. DSLens NO DEBE mantener un catálogo, alias, copia, bifurcación ni sustituto local. [PENDENTE-CODIGO]

## 9. Superficie pública y documentación del código

Toda entidad pública DEBE figurar en el manifiesto canónico con nombre, categoría, lenguaje, entorno de ejecución, firma, parámetros, retorno, efectos, errores, sincronía, estabilidad, importación, compatibilidad, extensión y referencia normativa aplicables. Las exportaciones accidentales NO DEBEN adquirir estabilidad.

Los métodos y funciones públicos e internos DEBEN tener documentación breve e idiomática que cubra su finalidad y, cuando corresponda, parámetros, retorno, efectos, errores, precondiciones, poscondiciones, sincronía, mutabilidad, estabilidad y hooks. Los comentarios NO DEBERÍAN limitarse a repetir el código. La documentación generada DEBERÍA derivarse de la fuente o validarse contra ella.

## 10. Distribución, rutas y versiones

Cada familia DEBE admitir Git y los canales idiomáticos aprobados. TypeScript/JavaScript DEBE admitir npm con el nombre en minúsculas `@jeancarloem/dslens`, fuente TypeScript explícita, JavaScript ejecutable ESM y CommonJS, tipos, compilación de cliente, CDN e importación directa. El consumidor NO DEBE necesitar herramientas de desarrollo, entornos ajenos, módulos sin uso ni rutas internas.

El uso como submódulo Git DEBE admitir directorios configurables, monorepos, espacios de trabajo y enlaces simbólicos. La resolución DEBE partir de la ubicación del módulo o de la configuración explícita, nunca de nombres o profundidades fijos ni del directorio actual. Un fallo estructural DEBE producir un diagnóstico útil y NO DEBE ocultarse mediante una alternativa.

El proyecto DEBE usar versionado semántico. Los cambios incompatibles de gramática, resultados, errores, ordenación, valores predeterminados, exportaciones públicas o tipos DEBEN ser major. Las adiciones compatibles DEBEN ser minor. Las correcciones que conserven el contrato DEBEN ser patch. Las familias publicadas DEBEN usar una versión coordinada del contrato y declarar la versión del artefacto cuando difiera.

El plugin documental del navegador DEBE distribuirse en TypeScript, JavaScript y CSS separado sin convertirse en dependencia obligatoria de la biblioteca principal. Cada versión DEBE ofrecer compilaciones JavaScript independientes de la biblioteca y el plugin, CSS aparte y una opción todo en uno con ambos y CSS incorporado según `./docs/rcf/browser-plugin.md` y `./docs/rcf/distribution.md`. [PENDENTE-CODIGO]

## 11. Compilaciones, dependencias y cadena de suministro

Cada compilación DEBE declarar consumidor, entorno de ejecución, formato, punto de entrada, tipos, dependencias externas, carga, compatibilidad, minificación, mapa de código fuente y estabilidad. Las compilaciones NO DEBEN divergir semánticamente. Ningún formato DEBE existir solo por tradición.

La compilación TypeScript/JavaScript DEBE resolver cada año la compatibilidad ECMAScript restando cinco al año natural UTC de ejecución, con ES2020 como mínimo. El destino del compilador, la biblioteca de tipos ECMAScript y el destino del transpilador DEBEN usar el mismo valor calculado. El formato de módulo DEBE seguir en ES2020 mientras sea la modalidad publicada. La configuración base versionada DEBE conservar ES2020. Cada compilación DEBE generar configuración derivada y metadatos deterministas con año, fórmula y valor efectivo. Un destino que las herramientas aún no reconozcan DEBE fallar explícitamente sin degradación silenciosa.

La optimización DEBE conservar comportamiento, efectos necesarios, nombres públicos, tipos, mapas y licencia. DEBE favorecer determinismo, tree shaking, eliminación de código muerto, deduplicación y ausencia de dependencias accidentales. `sideEffects` DEBE reflejar módulos puros, registro de hooks, inicialización, estilos y orden real.

Las dependencias DEBEN clasificarse por uso. Los archivos de bloqueo, licencias, vulnerabilidades, scripts de instalación, procedencia y origen DEBEN ser auditables. Las compilaciones NO DEBEN depender de recursos remotos sin versión fijada. Los secretos NO DEBEN figurar en fuentes, compilaciones, mapas, manifiestos, paquetes, registros ni datos de prueba publicados.

El uso opcional de FormulaKit DEBE separar descubrimiento, autenticidad del historial, continuidad de confianza, autenticidad de la versión e integridad del artefacto, usar un ancla de confianza pública obtenida por un canal independiente, validar `FormulaKitKeyHistory/v1`, continuidad de solo anexado, rotación y firma conjunta, revocación, vigencia, firma y hash antes de ejecutar o aceptar exportaciones, mantener caché validada y mínimos contra retrocesos, comparar fuentes alternativas y prohibir todo material privado. Una URL, HTTPS, GitHub, npm, un manifiesto o un objeto global por sí solos no establecen confianza. [PENDENTE-CODIGO]

Los artefactos relevantes DEBEN contar con mediciones reproducibles de tamaño bruto, minificado, gzip y Brotli y una línea base. El presupuesto de la compilación optimizada para cliente DEBE fijarse tras aprobar la primera línea base real. Cambiar el límite exige causa, cuantificación, alternativas y decisión explícita.

## 12. Manifiestos y esquemas

El manifiesto canónico DEBE ser JSON UTF-8 en orden canónico, sin ejemplos y validado por `./schemas/dslens-manifest.schema.json`. Se adopta JSON por el soporte nativo en navegador y Node.js, un esquema consolidado y la ausencia de analizadores adicionales. Queda pendiente comparar la tokenización con YAML/TOML antes de la primera publicación.

El manifiesto híbrido Markdown DEBE derivarse del JSON o validarse contra él y priorizar contratos, importación, compatibilidad, personalización y ejemplos mínimos. La información normativa NO DEBE mantenerse manualmente en dos fuentes independientes.

El futuro flujo DEBE detectar exportaciones sin contrato, contratos sin exportación, firmas, rutas, tipos o compilaciones ausentes, discrepancias entre lenguajes y referencias rotas. Se prohíbe publicar con inconsistencias.

## 13. Encabezados y licencia

Las fuentes y artefactos textuales que admitan comentarios DEBEN llevar solo el encabezado de autoría y licencia según `./AGENTS.md` §12 con datos comprobados del repositorio. La compilación minificada DEBE conservar un aviso muy breve. Los formatos sin comentarios DEBEN usar metadatos propios o un archivo adjunto. Los archivos generados DEBEN indicar fuente, generador y prohibición de edición manual.

El proyecto usa Mozilla Public License 2.0 según `./LICENSE`. Se comprobaron el autor principal JeanCarloEM, el origen `https://github.com/jcempro/DSLens` y el sitio `https://jeancarloem.com`. No se encontraron correo ni autor secundario y NO DEBEN inferirse.

## 14. Paridad y validación

La matriz de capacidades DEBE clasificar cada elemento como `required`, `supported`, `optional`, `experimental`, `unavailable` o `environment-incompatible`. Los contratos compartidos DEBEN tener vectores comunes sin conexión con entrada, datos, resultado, error y orden deterministas.

La validación DEBE comparar resultados, fallos, normalización, ordenación, valores predeterminados, sincronía y efectos. También DEBE cubrir esquemas, exportaciones, declaraciones, navegador real, worker, Node.js, tree shaking, cabeceras, tamaño, compilación reproducible, tarball, CDN, submódulo renombrado, monorepo, enlace simbólico, ejecución fuera de la raíz, licencias y secretos según corresponda. Las pruebas no ejecutadas NO DEBEN declararse ejecutadas.

PowerShell, Python, TypeScript y JavaScript DEBEN demostrar la misma semántica con los vectores comunes. Toda discrepancia DEBE corregirse en la implementación divergente. Ningún lenguaje DEBE servir como única prueba del contrato.

Las capacidades exclusivas del plugin documental quedan fuera de la paridad PowerShell/Python del núcleo. Su conformidad DEBE demostrarse en el navegador mediante contrato funcional, DOM dinámico, alternativa sin JavaScript, seguridad textual, composición `$` delegada a FormulaKit, políticas de ausencia, procedencia criptográfica, integración por API y conservación visual en línea. [PENDENTE-CODIGO]

### 14.1 Pruebas automatizadas y CI

`npm test` DEBE coordinar pruebas unitarias, de integración, conformidad multilenguaje y extremo a extremo. La suite determinista obligatoria DEBE usar simulaciones y datos de prueba locales generados. Las pruebas con API reales DEBEN usar un perfil separado de activación voluntaria. Los fallos externos NO DEBEN invalidar la suite determinista sin diagnóstico de causa local.

El ejecutor DEBE detectar CI mediante una señal explícita del entorno. La ejecución local DEBE ofrecer salida compacta, legible y en color cuando el terminal admita ANSI. En CI se DEBEN desactivar color y animación. Ambas DEBEN conservar estructura estable, gravedad, caso, lenguaje, duración y error sin exceso de registros, para lectura humana y análisis por IA.

El flujo de pruebas DEBE ejecutarse en `push` al cambiar el entorno de ejecución, pruebas, datos de prueba, manifiestos, dependencias, configuración lógica o el propio flujo. Los cambios exclusivamente documentales NO DEBEN activarlo. `workflow_dispatch` DEBE permitir la ejecución manual. La matriz DEBE validar los entornos homologados y publicar solo estados derivados de ejecuciones reales.

## 15. Especializaciones

Los módulos permanecen en `docs/rcf/` para conservar las rutas públicas usadas por la biblioteca, el README, los manifiestos y el historial documental. Estas extensiones especifican capacidades futuras hasta su homologación en los entornos anunciados. El perfil v4 añade predicados cerrados y proyecciones explícitas a v3. La prohibición de funciones y proyecciones transformadoras de v3 y las expresiones heredadas siguen vigentes en ese perfil.

- [PowerShell](rcf/powershell.md) — API, entorno y conformidad.
- [Python](rcf/python.md) — API, entorno y conformidad.
- [TypeScript y JavaScript](rcf/typescript-javascript.md) — npm y entornos JS.
- [Distribución](rcf/distribution.md) — compilaciones, manifiestos y demos.
- [Plugin documental](rcf/browser-plugin.md) — integración opcional de navegador.
- [HEAD lógico](rcf/head.md) — perfil de respuesta por metadatos.
- [Selectores de texto](rcf/seletores-textuais.md) — extensión v4 de coincidencia y proyección.
- [Familia Rust](rcf/rust.md) — CLI, ABI, interoperabilidad y destinos candidatos.
- [Validación, sitio y portal](rcf/validacao-portal.md) — suite integrada, datos, documentación versionada y demo.

## 16. Decisiones pendientes

Antes de la implementación se DEBEN resolver mediante decisión humana los siguientes puntos.

1. **Gramática ampliada** — Mantener v1 estricta, añadir contenido en línea o archivo, o añadir opciones, comodines y `.find`. Afecta a seguridad, análisis y paridad. Se recomienda implementar y certificar v1 antes de las extensiones.
2. **Artefacto global del núcleo heredado** — El plugin documental demuestra un consumidor IIFE de navegador para los cuatro recursos definidos en `./docs/rcf/browser-plugin.md` sin autorizar UMD ni otro global. Los demás artefactos globales siguen sujetos a un consumidor comprobado.
3. **Presupuesto de cliente** — Las opciones dependen de la línea base real y afectan a la compilación y las dependencias. Se recomienda fijar el límite en la FT de la primera compilación sin estimación documental.
4. **Tokenización del manifiesto** — Las opciones JSON, YAML y TOML afectan a la IA y las herramientas. Se recomienda mantener JSON por interoperabilidad y medir antes de la primera publicación.
5. **Condición de ejecución para worker** — `worker` sigue siendo una condición personalizada que algunos resolutores npm no activan automáticamente. Una importación desde la raíz PUEDE resolverse en el núcleo neutro. Se recomienda mantener `./worker` como subruta normativa, probar `--conditions=worker` y seguir la estandarización sin heurísticas de entorno.
