# DSLens

[Português (Brasil)](../../../README.md) · [English (US)](../en-US/README.md) · **Español**

[![Lenguajes](https://img.shields.io/badge/linguagens-PowerShell%20%7C%20Python%20%7C%20TypeScript%20%7C%20JavaScript%20%7C%20Rust-3178c6)](RCF.md)
[![Runtimes](https://img.shields.io/badge/runtimes-PowerShell%205.1%2B%20%7C%20Python%203.11%2B%20%7C%20Node.js%2020.19%2B-43853d)](RCF.md)
[![Entornos](https://img.shields.io/badge/ambientes-Windows%20%7C%20Linux%20%7C%20macOS%20%7C%20Browser%20%7C%20Worker-blue)](rcf/typescript-javascript.md)
[![Licencia](https://img.shields.io/badge/licen%C3%A7a-MPL--2.0-brightgreen)](../../../LICENSE)
[![Pruebas en dev](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml/badge.svg?branch=dev)](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml?query=branch%3Adev)

> Biblioteca multilenguaje para resolver de forma declarativa endpoints y valores dinámicos mediante un DSL de navegación sobre datos remotos estructurados.

DSLens es una especificación y una familia de bibliotecas para localizar valores en JSON, XML y YAML mediante una expresión declarativa. Funciona como un selector para API estructuradas, con una entrada explícita, navegación predecible y resultados semánticamente equivalentes en cada lenguaje certificado.

```text
${"https://api.example.com/data"}.items[0].download.url
```

El proyecto está en desarrollo. PowerShell, Python, TypeScript y JavaScript implementan el contrato común. Se puede importar TypeScript directamente o utilizar los artefactos JavaScript que se generan al transpilarlo para cliente y servidor.

## Uso por lenguaje

Los ejemplos leen `.name` y devuelven `DSLens`. Para los archivos locales, use el código fuente de la misma versión y ejecute desde la raíz del repositorio. Verifique los hashes antes de cargar binarios.

### Con npm

Instale desde el registro o guarde el paquete de la versión como `dslens.tgz` y use `npm install ./dslens.tgz`. Use un módulo ESM.

```sh
npm install @jeancarloem/dslens
```

JavaScript

```js
import { resolveDslData } from "@jeancarloem/dslens";
console.log(resolveDslData({ name: "DSLens" }, ".name"));
```

TypeScript

```ts
import { resolveDslData } from "@jeancarloem/dslens";
const data: { name: string } = { name: "DSLens" };
console.log(resolveDslData(data, ".name"));
```

### Sin npm

En el navegador, coloque `dslens.browser.min.js` de la versión junto a la página HTML. En Node.js también puede importar el módulo ESM local directamente.

```html
<script src="./dslens.browser.min.js"></script>
<script>
  console.log(DSLens.resolveDslData({ name: "DSLens" }, ".name"));
</script>
```

```js
import { resolveDslData } from "./package/dslens/dist/javascript/browser.js";
console.log(resolveDslData({ name: "DSLens" }, ".name"));
```

PowerShell

```powershell
. ./src/ps/dsl.ps1
resolveDslData @{ name = "DSLens" } ".name"
```

Python

```python
from src.py.dsl import resolveDslData
print(resolveDslData({"name": "DSLens"}, ".name"))
```

Use la crate `dslens` de `src/rust` con `serde_json` 1. Para C y C++, use las cabeceras de los bindings y enlace la biblioteca dinámica de la misma plataforma y versión.

Rust

```rust
fn main() {
    let data = serde_json::json!({"name": "DSLens"});
    println!("{}", dslens::resolveDslData(&data, ".name", None).unwrap());
}
```

C

```c
#include "dslens_client.h"
#include <stdio.h>
#define VIEW(s) dslens_view((s), sizeof(s) - 1)
int main(void) {
    DslensBuffer out = {NULL, 0};
    DslensObserver quiet = {NULL, NULL};
    int rc = resolveDslData(VIEW("{\"name\":\"DSLens\"}"), VIEW(".name"), quiet, &out);
    if (rc == 0 && out.data) fwrite(out.data, 1, out.len, stdout);
    dslens_free_v1(&out);
    return rc;
}
```

C++

```cpp
#include "dslens_client.hpp"
#include <iostream>
int main() {
    auto name = dslens::resolveDslData(R"({"name":"DSLens"})", ".name");
    if (name) std::cout << *name;
}
```

### Consultar su URL

Pegue la expresión en la [demo de URL](https://dslens.jcem.pro/demos/url.html) o introduzca una URL HTTPS y un selector. Sustituya la dirección de ejemplo por una fuente pública con CORS. El navegador ejecuta GET sin credenciales y lee hasta 1 MiB. La página usa DSLens para JSON y XML y convierte YAML sencillo en datos JSON bajo demanda. No expande alias.

```text
${"https://api.example.com/data"}.items[0].download.url
```

## Qué está disponible hoy

- PowerShell 5.1 y 7.4+ admiten [src/ps/dsl.ps1](../../../src/ps/dsl.ps1), con detección, solicitudes HTTP(S) por GET y POST, consultas de metadatos en modo HEAD, compatibilidad condicional con JSON/XML/YAML, navegación, caché en memoria y retorno seguro ante fallos.
- [Prueba de PowerShell que requiere conexión a la red](../../../src/ps/dsl.test.ps1).
- La implementación de Python [src/py/dsl.py](../../../src/py/dsl.py) presenta diferencias que se corregirán con los mismos vectores de conformidad que se aplican a los demás lenguajes.
- Los [vectores de conformidad](../../../tests/conformance) cubren los perfiles estructurales, de texto y de transporte. Los [resultados históricos](../../../tests/expected.json) son parciales.

El paquete npm `@jeancarloem/dslens` se genera en `package/dslens` a partir del manifiesto raíz. Incluye TypeScript importable, JavaScript ESM y CommonJS para navegadores, workers y servidores, declaraciones, mapas de código fuente, una compilación minificada y un manifiesto público. Los archivos de gobernanza y las dependencias de desarrollo quedan fuera del paquete de consumo.

La configuración versionada de TypeScript mantiene `target`, `module` y la biblioteca base en `ES2020`. En cada compilación, `target` y la biblioteca ECMAScript se calculan automáticamente como `ES(max(2020, ano UTC atual - 5))`, mientras que `module` permanece en `ES2020`. En 2026 el destino efectivo es `ES2021`. La subruta `@jeancarloem/dslens/build-target` proporciona los metadatos resueltos.

## Instalación e importaciones

Descarga el archivo `.tgz` de la [última versión](https://github.com/Lexenora/DSLens/releases/latest) para usar la versión de GitHub. Verifica el SHA-256 con el `index.json` de esa versión, guarda el paquete como `dslens.tgz` en la carpeta de la aplicación y ejecuta `npm install ./dslens.tgz`.

Para la CLI y la biblioteca experimentales de Rust, selecciona el informe JSON del sistema y de la arquitectura en la misma versión. Consulta la [guía de instalación y clientes](https://github.com/Lexenora/DSLens/blob/main/docs/rust.md).

El siguiente comando instala la versión del registro npm, que puede ser anterior a la de GitHub.

```bash
npm install @jeancarloem/dslens
```

Entradas principales

```ts
import { resolveDslData } from '@jeancarloem/dslens';
import { resolveParserExpression } from '@jeancarloem/dslens/browser';
```

Componentes individuales

```ts
import { hasParserExpression } from '@jeancarloem/dslens/components/detect';
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';
import { resolveParserExpression } from '@jeancarloem/dslens/components/resolve-source';
```

Entradas de navegador por componente

```html
<script type="module">
  import { resolveParserExpression } from '@jeancarloem/dslens/browser/components/resolve-source';
</script>
```

El paquete distribuye JavaScript compilado en ESM y CommonJS, declaraciones `.d.ts`, mapas de código fuente aprobados, `browser.min.js`, manifiestos públicos y el código TypeScript solo por la subruta explícita `./typescript`. La compilación local declara los efectos de carga del plugin, la hoja de estilos y la entrada combinada. Las importaciones por componente permiten eliminar código sin uso.

<!-- Inicio de la sección redactada con ayuda de IA -->
## Uso

### Consultar datos sin cargar el plugin

Una vez instalado el núcleo, el mismo módulo funciona en JavaScript y TypeScript. Esta consulta devuelve el texto `Recife` sin acceder a la red.

```js
import { resolveDslData } from '@jeancarloem/dslens/browser';

const cidade = resolveDslData({ local: { cidade: 'Recife' } }, '.local.cidade');
console.log(cidade);
```

### Mostrar resultados en HTML o Markdown

El paquete `.tgz` incluye el plugin experimental. Las consultas directas funcionan sin FormulaKit. Las transformaciones opcionales conservan el texto de reserva hasta que se pueda verificar la procedencia.

Para probar el código local, ejecuta `npm ci --ignore-scripts` y `npm run build:dslens` en la raíz de DSLens. En la aplicación de prueba, ejecuta `npm install /caminho/para/DSLens/package/dslens`.

El ejemplo requiere un servidor que devuelva `{"cidade":"Recife"}` en `/dados.json`. Sustituye la URL por la dirección real y habilita CORS si el origen es distinto. El mismo fragmento funciona en Markdown que conserve HTML y los atributos `data-*`.

```html
<span id="cidade" data-dslens-plugin
  data-dslens-expression='${"https://example.org/dados.json"}.cidade'
  data-dslens-options='{"placeholder":true,"loading":true,"loadingPosition":"after"}'><span data-dslens-result>Local indisponível</span></span>
```

Sin JavaScript se ve el texto original. Durante la consulta, `placeholder` conserva el texto y `loading` muestra un indicador a continuación. El resultado sustituye solo el contenido de `data-dslens-result` como texto. En caso de error se conserva el original de forma predeterminada.

En un proyecto con un empaquetador que admita CSS, las dos importaciones siguientes activan la exploración inicial y el seguimiento de los elementos añadidos después. El ejemplo también registra un indicador y solicita una actualización manual.

```js
import '@jeancarloem/dslens/plugin.css';
import * as plugin from '@jeancarloem/dslens/plugin';

plugin.registerLoader('pontos', doc => doc.createTextNode('…'));
const host = document.getElementById('cidade');
if (host) await plugin.process(host, { loader: 'pontos', force: true });
```

Para controlar una región, usa `await plugin.scan(raiz)` o `plugin.observe(raiz)` y, al terminar, `plugin.disconnect(raiz)`. La opción `"observe":false` del elemento reserva el procesamiento para llamadas explícitas. En una raíz de sombra abierta, pasa `elemento.shadowRoot`.

El campo `pipeline` acepta composiciones como `$.externa($.interna(@))`. Estos nombres ilustran la sintaxis. DSLens no ofrece funciones `$` locales. Sin procedencia validada de FormulaKit, el ejemplo conserva el texto original incluso si `formulaKitPolicy` vale `ignore`. Si no hay texto, utiliza `formulaKitFallback` (por defecto `[error]`).

### Elegir el método de carga

- Para incluir el estilo en el mismo módulo, sustituye ambas importaciones del ejemplo por `import * as plugin from '@jeancarloem/dslens/all-in-one';`. El nombre `plugin` mantiene válidas las llamadas a `registerLoader` y `process`. La política de estilos de la página debe permitir la inserción.
- Sin empaquetador, sirve los archivos de `dist/javascript` y `dist/css` del paquete. Carga `dslens-plugin.css` y luego, en orden, `dslens.browser.min.js` y `dslens-plugin.browser.min.js` con `defer`. La API está en `globalThis.DSLens.browserPlugin`.
- Para un único script con CSS, usa `dslens-all.browser.min.js`. El script acepta `nonce`. Si la política prohíbe estilos incorporados, usa la hoja aparte.

El manifiesto `@jeancarloem/dslens/manifests/plugin` registra las firmas, las opciones predeterminadas, los límites y los hashes de la compilación.

### React y Preact

El componente recibe la expresión completa en `expressao`. La referencia apunta al elemento montado. El efecto inicia la consulta y la limpieza cancela el trabajo al cambiar la expresión o desmontar el componente. Carga la hoja de estilos del plugin una vez en la aplicación.

```js
import { createElement as h, useEffect, useRef } from 'react';
import { process as resolver, dispose } from '@jeancarloem/dslens/plugin';

export function Cidade({ expressao }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    void resolver(host);
    return () => dispose(host);
  }, [expressao]);
  return h('span', {
    ref,
    'data-dslens-plugin': '',
    'data-dslens-expression': expressao,
    'data-dslens-options': '{"observe":false}'
  }, h('span', { 'data-dslens-result': '' }, 'Local indisponível'));
}
```

En Preact, sustituye la primera importación por las dos siguientes. La aplicación consumidora proporciona los frameworks.

```js
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
```
<!-- Fin de la sección redactada con ayuda de IA -->

## Manifiestos por componente

El índice compacto se encuentra en [manifests/components/index.json](../../../manifests/components/index.json). Cada componente incluye un manifiesto para máquinas y un documento para personas.

- [detect](../../../docs/components/detect.md) se encarga del análisis y la detección.
- [resolve-data](../../../docs/components/resolve-data.md) realiza la selección local sin E/S.
- [resolve-source](../../../docs/components/resolve-source.md) consulta JSON y, con `DOMParser`, XML en el cliente.

Uso por máquinas e IA

```js
const index = await import(
  '@jeancarloem/dslens/manifests/components',
  {
    with: { type: 'json' },
  }
);
const target = index.default.components.find(
  (item) => item.id === 'resolve-data',
);
const manifest = await import(
  `@jeancarloem/dslens/manifests/components/${target.id}`,
  {
    with: { type: 'json' },
  }
);
```

El índice omite los contratos completos. Carga solo el manifiesto del componente necesario.

## Sintaxis estable documentada

El perfil canónico v1 usa exactamente una expresión con una fuente HTTP(S).

```text
${"SOURCE"}.field.items[0].assets[@name="release"].url
```

Operadores documentados

- `.field` accede a un miembro literal.
- `[0]` usa un índice de base cero.
- `[@name="release"]` selecciona la primera coincidencia textual exacta.

El perfil histórico acepta comillas simples y dobles. El texto sin DSL se conserva. Las expresiones mal formadas, rutas ausentes, tipos incompatibles, expresiones múltiples o resultados anidados producen un fallo normalizado.

El perfil v2 acepta un `request` opcional con nombre o como segundo argumento posicional equivalente.

```text
${"https://api.example.com"; request={"method":"POST","headers":{"Authorization":{"env":"TOKEN"}},"body":{"encoding":"json","value":{"id":1}}}}.result
${"https://api.example.com"; {"method":"POST","body":{"encoding":"json","value":{"id":1}}}}.result
```

Sin el segundo argumento se mantiene `GET` sin cuerpo ni cabeceras personalizadas. Cualquier parámetro futuro distinto de `request` requerirá un nombre explícito.

### Consultar metadatos HTTP

Declara `"method":"HEAD"` para seleccionar el estado, la URL final saneada o una cabecera. Los parámetros públicos de consulta acompañan a HTTP HEAD. Un cuerpo, una cabecera sensible o una cabecera obtenida de `env` seleccionan POST. Usa una ruta autorizada para ese POST e indica el valor de entorno en las opciones de la fachada.

```text
${"https://api.example.com/items";{"method":"HEAD"}}.status
${"https://api.example.com/items";{"method":"HEAD","query":{"page":2}}}.headers.["content-type"]
${"https://api.example.com/items";request={"method":"HEAD","headers":{"X-Key":{"env":"KEY"}},"body":{"encoding":"json","value":{"id":7}}}}.status
```

En el primer ejemplo, un recurso inexistente puede devolver `404` y aun así exponer cabeceras. En el tercero, un endpoint que termina con `204 No Content` devuelve `204` para `.status`. Seleccionar `.body` no produce ningún valor. En el navegador, la aplicación solo ve las cabeceras expuestas por Fetch y CORS. En consultas entre orígenes el servidor puede exponer una cabecera propia con `Access-Control-Expose-Headers`.

**Contrato del backend.** La ruta de metadatos recibe la misma autenticación y carga útil que el POST correspondiente. Comprueba la autorización, calcula solo los metadatos necesarios, envía las cabeceras y termina la respuesta. Usa 204 para indicar éxito sin contenido cuando corresponda. Conserva el estado real de error. Mantén las credenciales en las cabeceras y los datos privados en el cuerpo. Un 405 o 501 recibido por HEAD se puede consultar y genera un diagnóstico de capacidad.

Si el servidor empieza a transmitir un cuerpo, el adaptador cierra la respuesta en cuanto recibe las cabeceras. El transporte puede haber recibido ya algunos bytes. Para evitar el envío del cuerpo en origen, implementa HTTP HEAD o un POST que termine tras las cabeceras. La URL que recibe el selector omite las credenciales, la consulta y el fragmento.

La documentación histórica menciona comillas invertidas, contenido en línea, archivos, `.find()` e interpolación parcial. Para los parámetros de solicitud, usa el objeto `request` descrito arriba. La sección siguiente explica los comodines de v3.

## Selectores estructurales

El perfil v3 amplía las rutas y conserva la sintaxis válida anterior. La raíz es implícita. Omite `$` en las rutas de DSLens.

Operadores disponibles

- `.name` selecciona una propiedad o elemento.
- `.["display.name"]` selecciona una propiedad delimitada.
- `[0]` usa un índice positivo.
- `[*]` selecciona todos los elementos directos.
- `..email` realiza una búsqueda recursiva limitada.
- `[?(@.active = true)]` aplica un filtro escalar seguro.
- `.@id` selecciona un atributo XML.
- `.text()` selecciona texto XML.
- `first(...)`, `all(...)`, `count(...)`, `exists(...)` especifican la cardinalidad.

Ejemplo JSON

```json
{
  "users": [
    { "name": "Ana", "active": true },
    { "name": "Bruno", "active": false }
  ]
}
```

```text
.users[?(@.active = true)].name
```

Resultado

```text
Ana
```

Ejemplo YAML equivalente

```yaml
users:
  - name: Ana
    active: true
  - name: Bruno
    active: false
```

```text
.users[?(@.active = true)].name
```

Resultado

```text
Ana
```

El resultado usa JSON compacto cuando la consulta produce más de un elemento o utiliza `all(...)`.

```text
all(.users[*].name)
```

```json
["Ana", "Bruno"]
```

La ausencia devuelve `null`, `None` o `$null` en el enlace del lenguaje. La existencia se comprueba de forma explícita.

```text
exists(.users[?(@.active = true)].name)
```

```text
true
```

Ejemplo XML

```xml
<catalog xmlns:x="urn:test">
  <book id="b1"><title>Ana</title></book>
  <x:book id="b2">Bruno</x:book>
</catalog>
```

```text
first(.book.@id)
.book.title.text()
.["{urn:test}book"].text()
```

Resultados

```text
b1
Ana
Bruno
```

El uso con URL o API conserva la expresión de origen.

```text
${"http://127.0.0.1:3000/users"}.users[?(@.active = true)].name
${"http://127.0.0.1:3000/users"; {"query":{"page":1}}}all(.users[*].name)
```

En las pruebas, un servidor local determinista simula la API remota. Los endpoints externos solo se usan en el perfil `test:real`.

El perfil v3 limita las consultas a 2048 caracteres, 64 pasos, 32 niveles de recursión, 10 000 nodos visitados, 1024 resultados, 32 filtros y 512 caracteres por literal. Rechaza índices negativos, segmentos, unión de campos, ordenación, proyecciones transformadoras, `.find()`, XPath arbitrario, HTML y XML con `DOCTYPE`.

## Selectores de texto y proyección

El perfil v4 conserva los operadores estructurales y añade búsquedas por subcadena, token, expresión regular y nombre de miembro. Usa `token` para encontrar una clase completa y `literal` para localizar también una subcadena dentro de otra palabra.

```js
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';

const data = { items: [{ id: 1, classe: "botao lume" }, { id: 2, classe: "vagalume" }] };
resolveDslData(data, 'all(.items[?(token(@.classe,"lume"))].id)'); // "[1]"
resolveDslData(data, 'all(.items[?(literal(@.classe,"lume"))].id)'); // "[1,2]"
```

El filtro selecciona el elemento. El paso `.id` devuelve su propiedad. Para obtener el nombre o el valor de cada coincidencia positiva, usa `->name` o `->value`. Consulta la [guía de consultas y resultados](../../../docs/components/resolve-data.md) y la [gramática del perfil v4](rcf/seletores-textuais.md).

## Uso actual en PowerShell

Importación

```powershell
. ./src/ps/dsl.ps1
$value = resolveParserExpression '${"https://api.github.com"}.current_user_url'
```

Ejecución directa

```powershell
pwsh -File ./src/ps/dsl.ps1 '${"https://api.github.com"}.current_user_url'
```

La variable de entorno `DSL_INPUT` también puede proporcionar la entrada si no hay argumento. La resolución es síncrona y devuelve texto o `$null`. El callback opcional recibe un mensaje y su tipo.

```powershell
$callback = { param($message, $type) Write-Host "[$type] $message" }
resolveParserExpression '${"https://api.github.com"}.current_user_url' @{} $callback
```

Todos los lenguajes comparten los nombres canónicos `hasParserExpression(source)`, `resolveDslData(data, path, callback?)` y `resolveParserExpression(source, options?, callback?)`. Los nombres históricos en snake_case de PowerShell y Python se mantienen como alias compatibles.

Los ejemplos de red dependen del servicio remoto y no sustituyen a los [vectores de conformidad sin conexión](../../../tests/conformance).

## Modos síncrono y asíncrono previstos

El contrato síncrono seguirá siendo canónico para analizar y recorrer datos ya disponibles. El navegador no requerirá solicitudes síncronas. Una fachada asíncrona obtendrá los datos y reutilizará el núcleo síncrono. Esta separación permitirá uso directo, `Promise`, cancelación y workers sin exigir asincronía a los consumidores síncronos.

## Arquitectura prevista

- Núcleo independiente del lenguaje y del entorno
- Enlaces idiomáticos para cada lenguaje
- Adaptadores separados para navegador, worker, Node.js y servidor
- Hooks opcionales con tipos
- Contrato público en un manifiesto validado por esquema
- Vectores comunes para comparar resultados y fallos
- Compilaciones solo para consumidores comprobados

La sintaxis y la semántica son canónicas. Ningún lenguaje de programación tiene prioridad. TypeScript será una implementación de importación opcional y la fuente para transpilar los artefactos JavaScript de esta familia. La importación del núcleo del navegador no dependerá de Node.js, DOM, empaquetadores ni servicios externos. El paquete ofrecerá JavaScript ejecutable, tipos y código TypeScript por subruta explícita.

## Distribución

Los canales implementados incluyen Git, submódulos Git, un paquete npm compilable, importación ESM, TypeScript explícito y un archivo JavaScript para cliente/CDN. El submódulo se puede clonar en cualquier ruta. Las implementaciones son independientes del nombre de carpeta y del directorio actual.

Los artefactos incluyen ESM y CommonJS para núcleo, navegador, worker y servidor, declaraciones, mapas de código fuente y JavaScript optimizado para el cliente. La compilación de desarrollo también genera scripts IIFE para el navegador. UMD sigue fuera de la distribución.

## Demo, sitio y ejemplos

Para usar la [demo local](../../../demo/offline/index.html), ejecuta `npm run build:dslens` y luego `npm run site:preview -- --offline` desde la raíz del proyecto. Abre la dirección que aparece en la terminal. La vista previa escucha en `127.0.0.1` y sirve solo la demo, sus fuentes de datos y los archivos necesarios de la biblioteca. Reinicia la vista previa después de modificar esos archivos.

Al abrir la demo, el plugin ESM consulta el JSON local para obtener los usuarios activos. El catálogo [demo/shared/demo-core.js](../../../demo/shared/demo-core.js) también alimenta el sitio generado por `npm run site:build`. En ese sitio, usa `demos/json.html` para editar un selector o `demos/github.html` para consultar la licencia.

En `demos/head.html`, pulsa Enter con `.status` para consultar el estado HTTP de `users.json`. Usa `.headers.["content-type"]` para leer el tipo de contenido. El plugin envía HEAD. Si el servidor responde con 405, el plugin muestra ese estado sin repetir la consulta con GET. En la demo local, elige **Status HTTP com HEAD**.

- `live` consulta `https://api.github.com/repos/Lexenora/DSLens` solo tras una acción del visitante. Abrir el enlace antiguo de la licencia no inicia la solicitud.
- `offline` usa datos versionados en [demo/offline/fixtures](../../../demo/offline/fixtures). El plugin lee `users.json` y `catalog.xml` por HTTP local. Use `.book.title.text()` para leer el título y `.book.@id` para consultar el atributo.
- `documental` explica la limitación de YAML en el navegador sin simular una respuesta.

Las consultas del plugin muestran la fuente, el HTML ejecutado y el resultado o diagnóstico. Selecciona otro ejemplo en la demo local para cancelar una consulta en curso.

En el sitio, abre **Diagnóstico e HTML enviado ao plugin** para consultar el estado o código devuelto por el plugin y el marcado de la consulta. Cierra el panel para ver solo el resultado. Abrir o cerrar el panel no repite la consulta.

Antes de ejecutar `npm test` o generar el sitio, instala el compilador SCSS con `npm ci --prefix site --ignore-scripts --no-audit --no-fund` desde la raíz del repositorio. Repite el paso cuando cambie `site/package-lock.json`.

Genera el sitio público en `site/dist` con estos comandos.

```bash
npm run site:build
npm run site:preview
```

La publicación de contenido y Pages utiliza el espacio de nombres `publish`. El espacio `release` se reserva para versiones de software.

```bash
npm run publish:check
npm run publish:build
npm run publish:dry-run
npm run publish:verify
npm run publish:pages
```

`npm run publish` ejecuta el flujo completo de Pages. `npm run site:publish` sigue siendo un alias temporal de `publish:pages` sin iniciar una versión de software. El flujo personalizado de [Pages](../../../.github/workflows/pages.yml) se activa manualmente con `workflow_dispatch`. Un `push` no publica el sitio. La publicación local busca primero `GH_TOKEN`/`GITHUB_TOKEN` y luego el token HTTPS del gestor de credenciales de Git local o GitHub CLI con sesión iniciada (`gh auth login`). La autenticación de Git por SSH no expone un token de API para `workflow_dispatch`.

## Versiones, paquete y publicación

Comandos locales seguros

```bash
npm run release:check
npm run release:prepare
npm run release:build
npm run release:pack
npm run release:test
npm run release:dry-run
npm run release:verify
npm run npm:verify
```

`release:dry-run` valida la rama, los manifiestos, la compilación, el sitio, el mapa de distribución, el tarball y las pruebas sin crear etiquetas, versiones, paquetes npm ni despliegues de Pages. Las versiones de software usan `release` y la publicación de contenido y Pages usa `publish`. Los comandos habituales como `build`, `test`, `prepare`, `site:build` y abrir la demo no publican nada.

## Contratos y manifiestos

- [RCF global](RCF.md) cubre semántica, invariantes, compatibilidad y decisiones.
- [PowerShell](rcf/powershell.md) documenta el enlace histórico y las diferencias conocidas.
- [Python](rcf/python.md) aborda el entorno de ejecución, la distribución y la convergencia con el contrato común.
- [TypeScript/JavaScript](rcf/typescript-javascript.md) cubre navegadores, workers, Node.js y npm.
- Consulta el [plugin de navegador](rcf/browser-plugin.md) y el [manifiesto del plugin](../../../manifests/plugin.json) para comprobar el contrato experimental.
- [Distribución](rcf/distribution.md) cubre artefactos, rutas y publicación.
- El [esquema del manifiesto](../../../schemas/dslens-manifest.schema.json) describe el formato público para máquinas.
- [Implementaciones en curso](../../../handoff.md) es una vista generada de la memoria operativa canónica.

El [manifiesto público](../../../manifests/dslens.json) identifica los perfiles por entorno y los límites de consulta. La validación comprueba los perfiles y la copia distribuida en el paquete. Para YAML sin procesar, Python usa PyYAML y PowerShell usa `ConvertFrom-Yaml`. Ambos son opcionales. JavaScript recibe mapas y secuencias ya cargados.

## Compatibilidad y seguridad

El núcleo prohíbe HTML, scraping, `eval`, ejecución arbitraria, heurísticas y mutaciones remotas. La fachada de fuentes ofrece GET, POST y consultas de metadatos en modo HEAD según el entorno. Los fallos previstos devuelven ausencia y telemetría segura. Los diagnósticos nunca deben revelar secretos.

La paridad es obligatoria en resultados, errores, normalización, ordenación, valores predeterminados, sincronía y efectos. La sintaxis y la semántica del RCF tienen autoridad. Ningún lenguaje constituye por sí solo una prueba suficiente.

## Desarrollo y contribuciones

Antes de cambiar el comportamiento, lee [AGENTS.md](../../../AGENTS.md), [RCF.md](RCF.md) y el sub-RCF aplicable. Los cambios públicos deben sincronizar contrato, implementación, manifiesto, documentación y pruebas. Las nuevas funciones requieren vectores comunes y no pueden introducir heurísticas ni diferencias silenciosas entre lenguajes.

La memoria operativa canónica mantiene las tareas de convergencia e implementación (FT) que rigen el trabajo incremental.

Al añadir, modificar o eliminar contenido del README o del RCF, actualiza PT-BR, EN-US y ES a la vez, incluidos los módulos de `docs/rcf`. Las traducciones están en `docs/i18n`. Comprueba el significado, los requisitos y las excepciones en las tres ediciones antes de registrar la revisión con `npm run docs:check -- --reviewed`. Ejecuta `npm run build:dslens` para actualizar los README del paquete y `npm run docs:check` para verificar el conjunto. El portal abre estos documentos en inglés por defecto.

## Pruebas e integración continua

`npm test` es el punto de entrada único para comprobar tipos, compilación, pruebas unitarias, conformidad entre lenguajes, esquemas, presupuestos y pruebas de extremo a extremo. El perfil determinista utiliza simulaciones y datos de prueba locales generados. `npm run test:real` añade una API pública real sin exigirla en CI.

Para comprobar el ejemplo mínimo en el navegador, ejecuta `npm run build:dslens` y `node scripts/test/serve-browser.mjs` en la raíz. Abre `http://127.0.0.1:4173/` y comprueba que aparezca `PASS`. El servidor carga la página y sus dos módulos al iniciarse. Detén el servidor con Ctrl+C y reinícialo después de volver a compilar. Este ejemplo comprueba una consulta local. Usa `npm test` para la suite.

Para repetir los ejemplos de React y Preact en Chrome, ejecuta `npm ci --ignore-scripts --no-audit --no-fund` en `tests/conformance/frameworks`. En la raíz, asigna a `DSLENS_BROWSER_EXECUTABLE` la ruta de Chrome y establece `DSLENS_FRAMEWORKS=1` antes de ejecutar `npm test`. Las dependencias de los ejemplos quedan fuera del paquete de DSLens.

Para medir las consultas JSON, XML y HEAD, ejecuta `npm run site:build`, asigna a `DSLENS_BROWSER_EXECUTABLE` la ruta de Chrome y ejecuta `node tests/conformance/query-performance.mjs` en la raíz. La prueba usa datos locales sin caché. En 320 y 390 píxeles, simula 2G con 800 ms de latencia, 150 kbit/s de descarga, 50 kbit/s de subida y una CPU 4× más lenta. En 1280 píxeles, no aplica límites. Cada medición indica los bytes transferidos, el tiempo hasta el primer resultado y la duración de la consulta en milisegundos, la memoria de JavaScript en bytes y el tiempo estimado de CPU de los procesos de Chrome aún activos. Compara muestras con los mismos datos, equipo y perfil. La prueba también comprueba el foco, la navegación por teclado, el ancho y la recuperación tras un fallo de red.

En la página `pipeline`, `firstState` indica que la transformación no está disponible. La medición inicial termina cuando el plugin conserva el texto original e informa del diagnóstico. Después de simular un fallo de red, la prueba selecciona «Sem transformação» (sin transformación) con el teclado y registra en `directMs` la duración de la consulta directa.

Antes de la primera etapa, la línea `RUN` registra el identificador, la hora UTC, la revisión de Git, el estado inicial del árbol de trabajo y los perfiles solicitados de navegador y API. `tree=dirty` indica cambios locales y `tree=unknown` indica que no se pudo confirmar la revisión o el estado. Para asociar una ejecución al commit, comprueba `tree=clean`, la revisión y el `RESULT` de la misma ejecución. La cabecera no acredita el éxito ni incluye la matriz de Rust de la CI.

En el sitio, elige **Ler um registro de testes** para abrir `suite.html`. Pega la salida sin colores de `npm test` desde `RUN` hasta `RESULT`. Si falta el final, el lector muestra las etapas disponibles e indica que el registro está incompleto. El navegador procesa el texto localmente. La página no inicia la ejecución, no autentica el registro ni verifica los perfiles de Rust.

En la matriz, elige **Comparar a revisão** para abrir el lector con el SHA seleccionado. Pega el bloque de `RUN` a `RESULT`, sin prefijos o con la marca de tiempo UTC del registro original de GitHub Actions en cada línea. El lector compara el SHA e indica cambios locales. La coincidencia no identifica el intento ni autentica el registro.

En `ci.html`, elige **Consultar GitHub** para ver la última ejecución de Tests en `dev`. Cada consulta usa la API pública de GitHub sin credenciales. Comprueba la revisión y el intento. Una repetición puede incluir solo algunos perfiles. La página muestra los pasos del flujo y no inicia pruebas.

Para seguir una ejecución concreta, introduce el número después de `/runs/` en la URL de GitHub y el intento (inicialmente 1). Si dejas ambos campos vacíos, se selecciona la última ejecución. La página conserva el intento y la revisión hasta que cambies la selección. El seguimiento opcional se actualiza cada 75 segundos, hasta 20 veces, y se detiene al finalizar o ante un error. Cancelar la consulta no interrumpe las pruebas. Para iniciar una ejecución con permisos de escritura, abre Tests en GitHub, comprueba si ya hay una ejecución manual y usa **Run workflow** en `dev`. Las ejecuciones manuales y las de push usan colas separadas por referencia. Un nuevo push puede cancelar las pruebas del push anterior. Una nueva ejecución manual puede sustituir a otra que aún esté en cola.

**Operador local de Tests.** Desde la raíz del repositorio, con las dependencias instaladas y GitHub CLI autenticado con permisos de escritura, ejecuta `npm run test:operator`. Abre la dirección privada de la terminal en un plazo de cinco minutos. No compartas el enlace. Comprueba el SHA remoto de `dev` y elige **Executar suíte no GitHub**. Cada sesión permite iniciar una ejecución. Si la cola está ocupada, la revisión cambia o falta la confirmación, consulta el historial en GitHub antes de abrir otra sesión.

Tras la confirmación, abre el enlace público del operador para seguir el mismo intento en `ci.html`. El panel recibe solo el número de ejecución, el intento y la revisión esperada. Selecciona **Consultar GitHub** para verificar la revisión y cargar los resultados. Usa **Limpar seleção** para seguir otra ejecución.

Elige **Atualizar progresso** para comprobar el primer intento. Cuando terminen los cuatro perfiles de Node, elige **Consultar etapas** para ver la duración, el código de salida y la causa de los fallos de `npm test`. Puedes hacer hasta tres consultas mediante GitHub CLI. En los perfiles de Rust que hayan terminado, comprueba los casos de Cargo y el estado de las etapas de integración. Si la ejecución se interrumpe, el resultado puede ser parcial. SKIP indica que la etapa no se ejecutó. Abre el perfil en GitHub para consultar el registro completo. El servidor local deja de escuchar a los 35 minutos. Detenerlo con Ctrl+C no cancela las pruebas.

El panel muestra la instalación del paquete por separado. Comprueba los resultados de Node, navegador y worker y el identificador del paquete. Al actualizar, comprueba si el panel aún muestra registros de la consulta anterior.

El indicador **Pruebas en dev** sigue el flujo de la rama de desarrollo. El ejecutor muestra `START` al iniciar cada etapa y `PASS` o `FAIL` al terminar. El campo `profile` identifica el entorno probado y `durationMs` mide el tiempo en milisegundos. Si hay un fallo, `cause` identifica la causa sin reproducir la salida bruta de los subprocesos. `RESULT` indica el número de etapas aprobadas y el código de salida. El primer fallo prevalece en etapas anidadas.

La salida en terminal local es compacta, legible y con colores cuando se admiten. En CI se desactivan los colores y se mantiene una estructura estable para automatizaciones y agentes. El flujo de pruebas se ejecuta al cambiar el runtime o la configuración, admite activación manual y omite commits exclusivamente documentales.

## Licencia y autoría

Licencia [Mozilla Public License 2.0](../../../LICENSE). El autor principal es [JeanCarloEM](https://jeancarloem.com). Consulta el repositorio [Lexenora/DSLens](https://github.com/Lexenora/DSLens).
