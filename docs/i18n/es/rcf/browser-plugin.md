# Sub-RCF — Plugin documental para navegador

[Português (Brasil)](../../../rcf/browser-plugin.md) · [English (US)](../../en-US/rcf/browser-plugin.md) · **Español**

## 1. Alcance, identidad y desacoplamiento

Este archivo especializa `../../RCF.md` para la capa opcional que integra DSLens en documentos HTML/Markdown ejecutados en el navegador. El plugin DEBE depender de la API pública de navegador de la biblioteca, poder distribuirse y versionarse por separado y NO DEBE transferir DOM, marcado, estilos, ciclo de vida documental ni funciones auxiliares al núcleo de DSLens. [PENDENTE-CODIGO]

El plugin DEBE funcionar exclusivamente en navegadores con DOM. La importación en SSR, Node.js, workers o herramientas de compilación PUEDE exponer tipos y funciones puras, pero NO DEBE acceder a `window`, `document`, `MutationObserver`, insertar estilos ni iniciar observación al importar fuera del navegador. [PENDENTE-CODIGO]

El **host** es el elemento marcado explícitamente. Su **ranura de resultado** es el hijo directo sustituible. El **contenido de respaldo** es el contenido original de la ranura. El **marcador de posición** mantiene opcionalmente ese contenido durante la resolución. El **indicador de carga** es temporal. El **flujo `$`** transforma explícitamente el valor tras la resolución de la DSL. Estos conceptos NO DEBEN cambiar la gramática canónica del núcleo. [PENDENTE-CODIGO]

## 2. Encapsulación HTML/Markdown

La notación canónica DEBE usar HTML nativo en línea, utilizable también como HTML sin procesar en Markdown, con un host `span[data-dslens-plugin]`, exactamente un hijo directo `span[data-dslens-result]`, la expresión en `data-dslens-expression` y configuración opcional en JSON estricto en el atributo `data-dslens-options`. El texto parecido a la DSL fuera de ese host NO DEBE detectarse ni procesarse. [PENDENTE-CODIGO]

```html
CPF:
<span
  data-dslens-plugin
  data-dslens-expression='${"https://example.test/customer.json"}.cpf'
  data-dslens-options='{"pipeline":"$.formatCpf(@)"}'
>
  <span data-dslens-result>CPF indisponível</span>
</span>
```

El mismo fragmento DEBE conservar su validez semántica en Markdown que admita HTML en línea. Los procesadores que eliminan HTML sin procesar no reciben sintaxis Markdown propietaria. La integración DEBE realizarse tras el renderizado mediante un adaptador explícito que genere el mismo árbol canónico. [PENDENTE-CODIGO]

El host, la expresión y la ranura DEBEN ser inequívocos. La ausencia del host, una expresión vacía, JSON inválido, cero o varias ranuras directas, un host anidado sin límite propio o una configuración desconocida DEBEN impedir la mutación de ese host, preservar su contenido y generar un diagnóstico estructurado sin lanzar un error global no controlado. [PENDENTE-CODIGO]

El respaldo DEBE ser contenido real de la ranura. Se excluyen pseudoelementos, atributos ocultos, scripts, plantillas y dependencias de JavaScript. Sin plugin, con JavaScript desactivado, CSP incompatible o cualquier fallo, DEBE seguir visible, seleccionable, accesible e integrado en el flujo normal sin mostrar la expresión DSL como texto de la página. [PENDENTE-CODIGO]

`data-dslens-options` DEBE aceptar solo las propiedades versionadas `placeholder`, `loading`, `loadingPosition`, `loader`, `pipeline`, `timeoutMs`, `errorMode`, `observe`, `accessibility`, `formulaKitPolicy` y `formulaKitFallback`. Los valores predeterminados son `placeholder:true`, `loading:true`, `loadingPosition:'after'`, `loader:'default'`, `pipeline:null`, tiempo de espera del adaptador de navegador, `errorMode:'preserve'`, `observe:true`, región dinámica desactivada, `formulaKitPolicy:'ignore'` y `formulaKitFallback:'[error]'`. Una propiedad desconocida, un tipo incorrecto o superar un límite DEBE bloquear el procesamiento del host. La configuración JavaScript tipada PUEDE complementar el atributo según la precedencia ejecución manual → host → global sin modificar objetos recibidos. Las fuentes, anclas y mínimos de confianza de FormulaKit solo PUEDEN configurarse en la API JavaScript, nunca en atributos documentales. [PENDENTE-CODIGO]

## 3. Ciclo de vida, estado e idempotencia

Al cargarse en el navegador el plugin DEBE instalar la observación antes de esperar eventos y programar una exploración del documento actual. Si `document.readyState` aún es `loading`, también DEBE ejecutar una exploración completa tras `DOMContentLoaded`. Si el evento ya ocurrió, DEBE realizarla de inmediato sin depender de `load` ni de eventos futuros. [PENDENTE-CODIGO]

Un `MutationObserver` DEBE observar inserciones de subárboles y cambios solo en atributos canónicos, agrupar el trabajo en una cola finita y procesar únicamente hosts nuevos o con firma modificada. Las mutaciones del propio plugin DEBEN identificarse e ignorarse para evitar bucles, reentradas y procesamiento duplicado. [PENDENTE-CODIGO]

Cada host DEBE tener estado observable `idle|queued|loading|resolved|error|disposed` en `data-dslens-state` y estado privado en `WeakMap`. La identidad de ejecución DEBE combinar host, expresión, opciones efectivas, identidad de la versión validada de FormulaKit y revisión de los indicadores. Una llamada repetida con la misma identidad DEBE devolver el resultado vigente sin nueva solicitud salvo `force: true` explícito. [PENDENTE-CODIGO]

Una nueva ejecución en el mismo host DEBE cancelar la anterior cuando sea posible y usar un token monótono para evitar que prevalezcan resultados antiguos. Eliminar el host DEBE cancelar los recursos asociados. `disconnect()` DEBE detener observadores y tareas futuras sin borrar resultados ya renderizados. `dispose(target)` DEBE restaurar el respaldo capturado y retirar solo nodos y atributos propios del plugin. [PENDENTE-CODIGO]

El fallo de un host NO DEBE interrumpir los demás. Tiempo de espera agotado, cancelación, error de red, DSL o flujo inválidos, indicador personalizado defectuoso o DOM eliminado DEBEN producir código estructurado, retirada segura del indicador, restauración o conservación según `errorMode` y continuidad de la cola. [PENDENTE-CODIGO]

## 4. API pública e integración

La API TypeScript/JavaScript DEBE exponer `configure(options)`, `scan(root?)`, `process(target, options?)`, `observe(root?)`, `disconnect(root?)`, `dispose(target)`, `registerLoader(name, factory)` y getters inmutables de configuración, indicadores, estado y procedencia de FormulaKit. NO DEBE exponer registro de funciones `$`. Toda llamada `$.<nome>()` pertenece exclusivamente a FormulaKit. `root` DEBE aceptar `Document`, `DocumentFragment`, `ShadowRoot` o `Element`. `target` DEBE aceptar un elemento host o descriptor `{ element, expression?, options? }`. [PENDENTE-CODIGO]

`scan` DEBE devolver `Promise<ScanReport>` con recuentos por estado y diagnósticos. `process` DEBE devolver `Promise<RenderResult>` sin depender de eventos globales. La entrada global IIFE DEBE usar exclusivamente `globalThis.DSLens.browserPlugin`. npm/ESM DEBE usar exportaciones con nombre sin crear una variable global. [PENDENTE-CODIGO]

React y Preact DEBEN integrarse mediante marcado canónico, `ref` y un efecto que llame a `process`/`dispose` sin dependencias entre pares obligatorias ni renderizado paralelo. El plugin NO DEBE asumir el ciclo de vida del framework, reconciliar hijos fuera de la ranura, mantener un DOM virtual propio ni procesar cadenas JSX antes de que sean DOM real. [PENDENTE-CODIGO]

El Shadow DOM solo DEBE observarse cuando se pase explícitamente su raíz o se registre en la configuración. NO DEBEN recorrerse iframes ni documentos de otro origen. Un iframe del mismo origen requiere raíz explícita y ciclo de vida propio. [PENDENTE-CODIGO]

## 5. Renderizado en línea y accesibilidad

Antes de resolver, el plugin DEBE capturar los nodos originales de la ranura para restaurarlos exactamente. Durante la resolución `placeholder` controla su visibilidad y `loading` controla de forma independiente la presencia del indicador. Ambos PUEDEN coexistir, ambos PUEDEN desactivarse y `loadingPosition` acepta `before|after` con `after` por defecto. [PENDENTE-CODIGO]

El indicador DEBE insertarse como hermano de la ranura dentro del host y ser el único nodo temporal. El éxito DEBE eliminarlo y sustituir solo el contenido de la ranura por un único `Text` creado mediante serialización segura. Se prohíben `innerHTML`, `insertAdjacentHTML`, evaluación de scripts, URL ejecutables y activación implícita de marcado. [PENDENTE-CODIGO]

El modo de error predeterminado `preserve` DEBE restaurar el respaldo original y eliminar todo estado temporal. Los modos opcionales `message` y `empty` PUEDEN respectivamente escribir un mensaje de texto configurado o vaciar la ranura, nunca interpretar HTML. Los errores de configuración siempre usan `preserve`. [PENDENTE-CODIGO]

Host, ranura, marcador y resultado DEBEN permanecer en línea y heredar fuente, tamaño, peso, `line-height`, dirección, escritura, alineación, color y espaciado. El CSS del plugin NO DEBE imponer al host o resultado fuente, color de fondo, alto de línea, margen, posición, ancho de bloque, tema ni identidad visual. [PENDENTE-CODIGO]

El indicador predeterminado DEBE usar CSS puro, aparecer de inmediato, ser neutro y proporcional, reservar como máximo el avance en línea configurado equivalente a un carácter y no aumentar la caja de línea observada. Su respaldo sin CSS DEBE ser un glifo de texto discreto. Tamaño, color, grosor, opacidad, velocidad, suavizado, separación, alineación y animación DEBEN controlarse con propiedades personalizadas de CSS relativas a `em`/`lh`, nunca con dimensiones fijas en `px`. [PENDENTE-CODIGO]

`prefers-reduced-motion: reduce` DEBE desactivar la rotación continua y mantener un indicador estático comprensible. El indicador predeterminado DEBE usar `aria-hidden="true"` mientras el host usa `aria-busy`. Los anuncios de resultados o errores mediante región dinámica son opcionales para evitar lecturas duplicadas. [PENDENTE-CODIGO]

Los indicadores alternativos DEBEN registrarse por nombre y devolver `Node` o `DocumentFragment`, nunca cadenas HTML. El fallo de un indicador personalizado DEBE usar el respaldo textual mínimo sin cancelar la resolución. La compilación independiente NO DEBE inyectar el CSS separado. La versión todo en uno DEBE inyectar el mismo CSS una sola vez, respetar el `nonce` configurado y mantener un comportamiento seguro si la CSP bloquea la inserción. [PENDENTE-CODIGO]

## 6. Flujo `$`, FormulaKit y fallos

El flujo DEBE residir solo en `options.pipeline` tras la resolución de la DSL y usar gramática propia sin alterar la expresión DSL. `pipeline = call; call = "$.", name, "(", [ argument, { ",", argument } ], ")"; argument = "@" | call | JSON-literal`. `@` representa el valor resuelto. Solo se aceptan llamadas FormulaKit, literales JSON y anidamiento equilibrado. El analizador DEBE generar un AST antes de evaluar e imponer límites conservadores de longitud, profundidad, llamadas, argumentos y valores. Se prohíben `eval`, `Function`, acceso arbitrario, variables globales, operadores, asignación, prototipos y llamadas indirectas. Una expresión regular aislada NO DEBE decidir la multiplicidad cuando anidamiento, escapes, argumentos o composición puedan alterar las rutas. [PENDENTE-CODIGO]

### 6.1 Autoridad, nombres y desacoplamiento

FormulaKit, proyecto público canónico `jcempro/FormulaKit`, es la única autoridad sobre implementación, cálculo, nombres, firmas, tipos y semántica de cada función presentada por el plugin como `$.<nome>()`. `<nome>` DEBE coincidir exactamente, incluidas las mayúsculas, con el nombre público documentado y exportado por la versión validada de FormulaKit. DSLens NO DEBE mantener catálogo normativo, alias, cambio de nombre, envoltorio semántico, copia, bifurcación, sustituto, polyfill, registro personalizado en el espacio `$` ni lógica equivalente. La documentación local remite a la API de FormulaKit sin reproducir la lista. [PENDENTE-CODIGO]

La API FormulaKit 0.1.0 observada el 2026-08-10 exporta funciones por espacios de nombres en el módulo raíz y documenta su superficie en `docs/API.md`. `globalThis.FormulaKit.manifests` contiene firmas estructurales de artefactos y no expone ni autentica funciones. El adaptador DEBE resolver solo propiedades propias e invocables de los espacios públicos del módulo validado, rechazar nombres ausentes o ambiguos e invocar directamente la función correspondiente sin reinterpretar argumentos ni resultados. Los cambios futuros provienen de la autoridad validada sin una lista local. [PENDENTE-CODIGO]

FormulaKit es estrictamente opcional. El núcleo, analizador DSL, marcado, ciclo de vida, resolución sin flujo y evaluaciones independientes DEBEN cargar y funcionar sin paquete, repositorio, objeto global, red ni artefacto de FormulaKit. FormulaKit solo entra mediante un proveedor que valida la procedencia y devuelve un identificador opaco del módulo. Un objeto bruto, manifiesto global, endpoint, paquete instalado u origen de descarga no constituye un identificador validado. La compilación de DSLens NO DEBE incluir FormulaKit, obtener su repositorio ni declararlo dependencia obligatoria de ejecución. [PENDENTE-CODIGO]

### 6.2 Modos de ausencia `ignore` y `fail`

`formulaKitPolicy` acepta solo `ignore|fail` con `ignore` por defecto. La indisponibilidad incluye ausencia física, procedencia no validada, falta de ancla de confianza, versión incompatible, nombre inexistente, ambigüedad o fallo de carga. La evaluación afectada siempre DEBE finalizar `loading` y retirar el indicador y `aria-busy` sin lanzar un error global ni interrumpir la página, el analizador, la cola o evaluaciones independientes. El fallo de la propia función tras una invocación válida sigue siendo un error del flujo y no se considera ausencia. [PENDENTE-CODIGO]

En `fail` la evaluación falla en silencio. Restaura y muestra el respaldo original declarado en la ranura si hay contenido. En caso contrario escribe `formulaKitFallback`, cuyo valor predeterminado es `[error]` y cuya personalización sigue siendo texto seguro. No emite `console.error`, no propaga rechazos sin controlar ni altera otros hosts. El código y el estado estructurados siguen disponibles por la API. [PENDENTE-CODIGO]

En `ignore` el AST completo y los contratos públicos validados DEBEN demostrar un resultado único. Condicionales, cortocircuitos, selección, lógica equivalente a `IF/ELSE`, `AND`, `XOR` o `OR`, varias apariciones de `@`, alternativas literales, argumentos que compiten semánticamente o cualquier duda implican rutas múltiples y obligan a aplicar `fail`. Los metadatos semánticos insuficientes también activan `fail`. Se prohíbe la inferencia permisiva por nombre, expresión regular o categoría. [PENDENTE-CODIGO]

Solo si eliminar la llamada ausente no puede elegir, descartar, combinar ni fabricar un resultado, el plugin devuelve el valor puro que la atraviesa sin coerción, serialización intermedia, formato ni tratamiento. Las llamadas restantes solo se ejecutan si el orden y la entrada siguen siendo inequívocos. Un `console.warn` breve informa de código, nombre e indisponibilidad sin datos remotos. Se deduplican los avisos idénticos por documento, nombre e identidad de versión o intento de confianza. [PENDENTE-CODIGO]

### 6.3 Propiedades independientes de procedencia

La integración DEBE distinguir por separado descubrimiento, autenticidad del historial de claves, continuidad histórica de confianza, autenticidad de la versión e integridad de los bytes. Una propiedad no implica otra. HTTPS, GitHub, npm, una etiqueta, endpoint, nombre, `keyId`, manifiesto u objeto global son vías o pruebas parciales y por sí solos no demuestran autoría ni constituyen anclas de confianza. [PENDENTE-CODIGO]

La obtención usa HTTPS, tiempo de espera explícito, cancelación, límite de tamaño y fuentes configuradas. El contenido permanece `discovered-unvalidated` hasta completar la validación. Solo se PUEDE reutilizar caché previamente validada sujeta a mínimos monótonos. Indisponibilidad, invalidez y discrepancias tienen resultados deterministas sin elegir en silencio una copia más nueva, cómoda o alojada en un servicio percibido como fiable. [PENDENTE-CODIGO]

### 6.4 Ancla de confianza y `FormulaKitKeyHistory/v1`

Solo se acepta un historial a partir de un ancla pública conocida previamente por un canal independiente y suministrada mediante configuración versionada con `keyId`, algoritmo, clave, ámbito, origen independiente registrado y mínimos de historial, política y versión. Mientras no exista ese origen DEBEN existir infraestructura y pruebas negativas, pero ninguna clave descubierta adquiere confianza. Recuperar o cambiar el ancla exige un procedimiento humano explícito, auditable y separado sin reducir en silencio los mínimos. [PENDENTE-CODIGO]

El verificador DEBE comprobar conjuntamente la compatibilidad exacta del esquema con `FormulaKitKeyHistory/v1`, la canonicalización y firma, la pertenencia del firmante a la cadena de confianza, la continuidad de solo anexado, la rotación o firma conjunta o ambas, las revocaciones, la vigencia para la versión de destino, la ausencia de truncamiento o reescritura y que no se reduzcan historial, clave, entrega, política ni versión mínima. Un contenido firmado auténtico inferior a un mínimo ya aceptado supone un retroceso y se rechaza. [PENDENTE-CODIGO]

Se conservan todos los `keyId` históricos necesarios para las versiones admitidas. Una nueva clave requiere firma de otra ya fiable, firma conjunta conforme al modelo validado o recuperación explícita. La revocación conserva el historial para versiones pasadas admitidas, pero bloquea usos incompatibles con periodo, finalidad y motivo. Una clave desconocida nunca se acepta solo por figurar en el documento. [PENDENTE-CODIGO]

### 6.5 Versión, artefacto y ejecución

Antes de ejecutar bytes de FormulaKit, integrar un módulo o aceptar una exportación, el proveedor identifica el `keyId`, selecciona la clave del historial validado, comprueba vigencia y revocación, valida la firma del manifiesto o la atestación, calcula y compara el hash de los bytes reales y confirma los mínimos. Solo entonces crea un identificador opaco y ejecuta el módulo. Una firma sin hash coincidente y un hash sin cadena fiable son insuficientes. [PENDENTE-CODIGO]

El estado fiable vincula de forma inseparable entrega y versión, hash, manifiesto o atestación, `keyId`, revisión del historial, ancla de confianza y política. La importación estática, `<script src>`, la ejecución previa por el consumidor o un objeto global no satisfacen el control. Un entorno incapaz de validar los bytes antes de ejecutarlos mantiene FormulaKit indisponible y aplica `formulaKitPolicy` sin degradar DSLens. [PENDENTE-CODIGO]

### 6.6 Fuentes, caché, protección contra retrocesos y secretos

Una URL canónica, subruta npm, recurso de GitHub Release, etiqueta o repositorio firmado y caché validada PUEDEN proporcionar el mismo historial solo como vías de descubrimiento. Todos pasan controles de esquema, canonicalización, firma, continuidad, validez y protección contra retrocesos. Se comparan las copias equivalentes por esquema, contenido canónico, firma y hash. Una discrepancia material invalida la obtención hasta que una cadena fiable la resuelva sin ambigüedad. [PENDENTE-CODIGO]

La caché almacena solo material público y metadatos mínimos, distingue lo obtenido de lo validado criptográficamente e identifica el mayor historial, versión y política de confianza y el ancla usada. La persistencia no valida contenidos. Se rechaza la caché inválida, antigua, incompatible o inferior a los mínimos. El estado monótono se actualiza de forma atómica tras la validación y resiste repeticiones concurrentes. [PENDENTE-CODIGO]

Se prohíbe almacenar, solicitar, transmitir innecesariamente, registrar, publicar, incluir o persistir claves privadas, tokens, credenciales o secretos en clientes, compilaciones o artefactos. Implementación, datos de prueba, registros y demos usan solo material público. Ningún canal individual se convierte en la única fuente de confianza. [PENDENTE-CODIGO]

La siguiente ubicación canónica futura es solo una vía de descubrimiento y por sí sola no constituye una fuente ni un ancla de confianza.

[https://raw.githubusercontent.com/jcempro/FormulaKit/main/provenance/keys/v1.json](https://raw.githubusercontent.com/jcempro/FormulaKit/main/provenance/keys/v1.json)

El 2026-08-10 esta ubicación aún no existía en `main`. Esto no autoriza inventar un esquema concreto más allá de `FormulaKitKeyHistory/v1`, ancla, clave, firma ni confianza. La validación positiva queda bloqueada hasta disponer de material compatible y un ancla independiente configurada. [PENDENTE-CODIGO]

## 7. Distribución y compatibilidad

El paquete npm DEBE publicar fuente TypeScript tipada y JavaScript ESM del plugin en `./plugin`, CSS separado en `./plugin.css` y la versión todo en uno en `./all-in-one`, manteniendo la biblioteca principal importable sin el plugin. El plugin ESM DEBE declarar DSLens como dependencia interna mediante exportación pública sin copiar el núcleo. FormulaKit sigue siendo un proveedor externo opcional, nunca incluido en la versión todo en uno y ejecutado solo tras comprobar su procedencia. La versión todo en uno PUEDE combinar el núcleo de DSLens y el plugin, pero las fuentes siguen siendo módulos independientes. [PENDENTE-CODIGO]

Cada versión DEBE ofrecer `dslens.browser.js`, `dslens-plugin.browser.js`, `dslens-plugin.css` y `dslens-all.browser.js` con variantes minificadas cuando el flujo vigente las genere. Los dos primeros JavaScript DEBEN ser archivos independientes y el plugin separado requiere la biblioteca cargada. La versión todo en uno DEBE contener ambos e incorporar exactamente el CSS versionado del archivo separado. [PENDENTE-CODIGO]

Las compilaciones globales autorizadas por esta solicitud DEBEN usar IIFE y un único espacio de nombres `globalThis.DSLens`. El plugin separado registra `DSLens.browserPlugin` solo tras validar versión y API compatibles del núcleo. La ausencia o incompatibilidad de la biblioteca DEBE preservar el documento, emitir un diagnóstico y permitir la reinicialización manual cuando exista la dependencia. [PENDENTE-CODIGO]

Todo JavaScript DEBE cumplir la fórmula ECMAScript anual vigente del proyecto. CSS y JS DEBEN tener avisos, hashes, tamaños bruto/minificado/gzip/Brotli, mapas de código aplicables e inclusión explícita en el manifiesto. La primera línea base real de la FT de implementación DEBE fijar el presupuesto del plugin y de la versión todo en uno, separando el coste incremental del plugin sin duplicar el núcleo. [PENDENTE-CODIGO]

La compilación todo en uno DEBE demostrar equivalencia funcional con la combinación de artefactos independientes. Los paquetes y versiones NO DEBEN contener React, Preact, frameworks, polyfills globales, analizadores HTML externos ni entornos CSS-in-JS obligatorios. [PENDENTE-CODIGO]

## 8. Validación y documentación

Las pruebas automatizadas DEBEN combinar fuentes, tamaños, pesos, `line-height`, dirección y alineaciones, textos breves, largos y multilínea, DSL al inicio, en medio y al final, varios hosts, cuatro combinaciones de marcador y carga y dos posiciones, respuestas inmediatas, lentas, concurrentes, canceladas y con error, documentos sin JavaScript, DOM ya cargado, inserciones AJAX/SPA, HTML y Markdown renderizado, Shadow DOM explícito y ejemplos React/Preact sin añadir dependencias de ejecución al plugin. [PENDENTE-CODIGO]

La validación visual DEBE comparar la misma línea antes y después, con y sin plugin, mediante `getBoundingClientRect`, `Range.getClientRects`, línea base de referencia, desplazamiento y capturas. Altura de línea, línea base, avance en línea, espaciado, saltos, alineación y ausencia de desbordamiento DEBEN respetar tolerancias fijadas antes de probar. Solo se admite una excepción si el texto resultante cambia de forma natural el ancho o el salto de línea. [PENDENTE-CODIGO]

Las pruebas de seguridad DEBEN cubrir texto con etiquetas/scripts, atributos maliciosos, JSON o flujos inválidos, contaminación de prototipos, profundidad o tamaño excesivos, indicador defectuoso, CSP sin estilos en línea, host retirado, respuesta obsoleta y contenido dinámico recursivo. También DEBEN cubrir presencia de FormulaKit, ausencia con `ignore|fail`, respaldo original, `[error]` y personalizado, flujo único y rutas múltiples anidadas, `loading` finalizado, avisos deduplicados, historial/esquema/firma/keyId/rotación/revocación/vigencia, firma y hash, retroceso, fuentes/cachés/discrepancias, falta de ancla y ausencia de secretos. El resultado siempre DEBE ser texto y el respaldo debe sobrevivir a un fallo total. [PENDENTE-CODIGO]

Los README del proyecto y del paquete DEBEN incluir una sección **Uso** breve y ejecutable para núcleo y plugin con instalación e importación TS/JS, encapsulación HTML/Markdown, respaldo sin JavaScript, marcador y carga, llamada manual, contenido dinámico, personalización, composición `$`, React/Preact y uso independiente o todo en uno. Las funciones solo DEBEN describirse como disponibles cuando existan los artefactos y pruebas correspondientes. [PENDENTE-CODIGO]

## 9. Códigos y aceptación

Los diagnósticos públicos DEBEN usar las familias `DSLENS_PLUGIN_MARKUP_*`, `DSLENS_PLUGIN_CONFIG_*`, `DSLENS_PLUGIN_LIFECYCLE_*`, `DSLENS_PLUGIN_RESOLVE_*`, `DSLENS_PLUGIN_PIPE_*`, `DSLENS_PLUGIN_RENDER_*` y `DSLENS_PLUGIN_DEPENDENCY_*` con host/correlationId saneados y omitir por defecto expresiones, secretos, cabeceras y contenido remoto íntegro. [PENDENTE-CODIGO]

La conformidad exige instalación separada de biblioteca y plugin y funcionamiento de ambos sin FormulaKit, respaldo sin JavaScript, exploración inicial y dinámica idempotente, API manual para raíz/descriptor/elemento, resultados de texto seguro, ausencia de funciones `$` locales, ejecución de FormulaKit solo tras validar cadena, firma y hash, ausencia de resultados falsos silenciosos en rutas múltiples, CSS separado y combinado equivalentes y aprobación de todas las pruebas funcionales, criptográficas, visuales, de paquete y compilación anual. [PENDENTE-CODIGO]

## 10. Autoridad externa versionada

Los nombres, contratos, exportaciones y semántica de `$.<nome>()` DEBEN consultarse en la documentación y versión de FormulaKit realmente validadas. DSLens registra solo identidad/versión/hash/atestación consumidos y el enlace a la API normativa. No copia la lista ni mantiene contratos alternativos. La referencia documental conocida es [jcempro/FormulaKit](https://github.com/jcempro/FormulaKit), cuya disponibilidad por sí sola no demuestra autoría ni integridad. [PENDENTE-CODIGO]
