# Sub-RCF — TypeScript, JavaScript y npm

[Português (Brasil)](../../../rcf/typescript-javascript.md) · [English (US)](../../en-US/rcf/typescript-javascript.md) · **Español**

## 1. Alcance y estado

Este archivo especializa `../../RCF.md` para TypeScript, JavaScript, navegadores, workers, Node.js y npm. Un artefacto solo DEBE presentarse como terminado si figura en el manifiesto y cuenta con la validación correspondiente.

## 2. Base de TypeScript

TypeScript DEBE constituir una implementación equivalente y la fuente de transpilación de los artefactos JavaScript de esta familia sin prioridad sobre otros lenguajes. El mínimo normativo es TypeScript 5.8. `strict`, `noImplicitOverride`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `useUnknownInCatchVariables`, `isolatedModules` y la emisión de declaraciones DEBEN seguir activos salvo incompatibilidad objetiva registrada.

La configuración DEBE usar una base compartida y proyectos referenciados por perfil cuando reduzcan compilaciones repetidas. La base versionada DEBE declarar `target: ES2020`, `module: ES2020` y biblioteca ECMAScript `ES2020`. Al comenzar cada compilación, `target` y la biblioteca ECMAScript DEBEN derivarse como `ES(max(2020, ano UTC atual - 5))`, por lo que en 2026 ambos toman el valor `ES2021`. `module` DEBE permanecer en `ES2020` porque representa el formato publicado independientemente de la ventana anual de funciones del lenguaje. DOM y WebWorker solo DEBEN incluirse en proyectos aplicables. La resolución DEBE usar `Bundler` para fuentes destinadas a empaquetadores o navegadores y `NodeNext` solo para adaptadores Node.js.

El destino efectivo DEBE ser idéntico en TypeScript y esbuild, publicarse en metadatos deterministas del artefacto y validarse para años límite y futuros sin depender del reloj real. Un valor anual aún no admitido por las herramientas DEBE detener la compilación con un diagnóstico explícito. Se prohíbe la degradación automática.

Los alias internos DEBEN eliminarse o resolverse en los artefactos. `declaration`, `declarationMap` y `sourceMap` DEBEN generarse para las compilaciones publicadas sin minificar. `.d.ts` DEBE corresponder exactamente a cada módulo JavaScript exportado y NO DEBE exponer tipos internos, rutas privadas ni dependencias de desarrollo.

## 3. Núcleo y API

El núcleo DEBE ser funcional, síncrono y sin E/S para detectar, compilar y validar expresiones, interpretar datos suministrados y navegar. Las clases DEBERÍAN encapsular el analizador compilado, la caché o el ciclo de vida. Las funciones puras PUEDEN tokenizar y navegar.

La API pública DEBE incluir `hasParserExpression(source: string)`, `resolveDslData(data: unknown, path: string, callback?: DslCallback)` y `resolveParserExpression(source: string, options?: ResolveSourceOptions, callback?: DslCallback)` en ese orden además del resultado estructurado. TypeScript DEBE ser importable por subruta explícita y seguir siendo OPCIONAL. JavaScript transpilado DEBE ser la entrada ejecutable predeterminada. Fetch DEBE residir en un adaptador asíncrono. La fachada asíncrona DEBE aceptar `AbortSignal`, tiempo de espera y un proveedor de fetch inyectable.

El perfil v3 DEBE sustituir la tokenización por expresiones regulares por un analizador determinista con AST exportable solo si se declara en el manifiesto. El núcleo DEBE imponer los límites del RCF global §5.1.3, impedir el acceso a `__proto__`, `prototype`, `constructor`, getters, métodos y cadenas de prototipos y materializar múltiples resultados sin depender de un orden no determinista. Los filtros `?()` DEBEN comparar solo escalares materializados sin funciones arbitrarias.

## 4. Navegadores y workers

La entrada `browser` NO DEBE importar `node:*`, `fs`, `path`, `process`, CommonJS, binarios, servicios de servidor ni empaquetadores en el consumidor. DEBE funcionar con ESM nativo, CDN, archivo local y empaquetador. Una compilación por `<script>` PUEDE usar IIFE tras la decisión de `../../RCF.md` §16. Si existe, DEBE exponer un único espacio de nombres estable y configurable sin revelar elementos internos.

La red síncrona en el hilo principal NO DEBE ser obligatoria. La resolución síncrona DEBE operar sobre datos suministrados. La obtención en el navegador DEBE ser asíncrona. Workers y Service Workers DEBEN usar entradas propias sin suponer acceso al DOM. SSR NO DEBE ejecutar efectos de navegador al importar.

El artefacto de cliente altamente optimizado DEBE ser JavaScript sin TypeScript, cargar y ejecutarse en un navegador real, conservar API aplicable y aviso, excluir código Node.js, permitir CDN y uso local y registrar tamaños bruto, minificado, gzip y Brotli. Las dependencias externas DEBEN resolverse o declararse.

El plugin documental DEBE ocupar la entrada `./plugin`, importar solo la API pública de navegador del núcleo y mantener su inicialización DOM fuera de las entradas principales. `./plugin.css` DEBE exponer CSS separado sin inyección automática. `./all-in-one` DEBE combinar núcleo DSLens, plugin e inyección idempotente del mismo CSS sin incluir FormulaKit según `./browser-plugin.md`. El proveedor opcional de FormulaKit solo PUEDE crear o importar el módulo tras validar historial, versión, firma y hash. Se prohíben la importación estática y la aceptación de objetos globales. [PENDENTE-CODIGO]

Tras el perfil de solicitudes v2 la base minificada era de 4510 bytes con un presupuesto anterior de 5120 bytes. Los selectores estructurales v3 midieron 11 180 bytes el 2026-07-22. El nuevo presupuesto es de 12 288 bytes. El incremento cubre el analizador propio, AST, filtros seguros, comodines, recursión limitada, cardinalidad explícita, materialización determinista y bloqueo de prototipos sin dependencias externas. La carga dinámica sigue descartada porque impide el uso directo y sin conexión.

## 5. Node.js

JavaScript de servidor DEBE publicarse por subruta y condición propias. El mínimo es Node.js 20.19.0. El código de servidor NO DEBE formar parte del núcleo o navegador. CommonJS DEBE publicarse para consumidores npm que usen `require` en un archivo `.cjs` separado y probado frente a los riesgos de paquetes duales. ESM DEBE seguir siendo la opción predeterminada.

## 6. npm y exportaciones

El manifiesto raíz DEBE identificar el producto y conservar los scripts operativos exigidos por `../../AGENTS.md`. El área de preparación publicable en `../../package/dslens/` DEBE ser derivada, contener solo archivos y metadatos del consumidor y excluir gobernanza, dependencias de desarrollo y automatización interna.

El `package.json` DEBE declarar nombre `@jeancarloem/dslens`, versión `0.0.1`, licencia MPL-2.0, autoría y URL aprobadas, descripción concisa, `main: README.md`, `types`, `exports`, `files`, `engines`, `sideEffects` y scripts aplicables. `module`, `browser`, `imports`, `bin` y `workspaces` solo DEBEN existir cuando haya un consumidor o una función comprobados.

`exports` DEBE cerrar las rutas internas, declarar `types` antes de las condiciones de ejecución y dirigir `browser`, `worker`, `node`, `import`, `require` y `default` sin heurísticas. Las subrutas mínimas son `.`, `./browser`, `./worker`, `./server`, `./plugin`, `./plugin.css`, `./all-in-one`, `./components/detect`, `./components/resolve-data`, `./components/resolve-source`, `./browser/components/detect`, `./browser/components/resolve-data`, `./browser/components/resolve-source`, `./typescript`, `./typescript/plugin`, `./manifest`, `./manifests/components` y `./build-target`. Solo DEBEN publicarse las generadas. La fuente TypeScript PUEDE exponerse por subruta experimental explícita y NO DEBE ser la entrada predeterminada. [PENDENTE-CODIGO]

JavaScript compilado DEBE ser la entrada predeterminada. El consumidor DEBE poder instalar el tarball e importar cada entrada sin TypeScript, empaquetador ni dependencias de desarrollo. `files` DEBE incluir solo entorno de ejecución, tipos, mapas aprobados, licencia, README y manifiestos públicos.

Los componentes individuales representan funciones públicas estables y excluyen alias promocionales. `detect` cubre `hasParserExpression`/`parseDslExpression`. `resolve-data` cubre `resolveDslData`/`toDslResult`. `resolve-source` cubre `resolveParserExpression` asíncrono con `fetch`. Cada componente DEBE tener ESM, CommonJS, declaración `.d.ts`, subruta equivalente de navegador, manifiesto para máquinas y documento para personas.

## 7. Scripts y dependencias

Los futuros scripts npm DEBEN componer los comandos `agent:*` aplicables sin cambiar sus nombres. La comprobación de tipos, lint, pruebas, compilación, validación de exportaciones, esquema, tamaño, empaquetado simulado y entrega DEBEN tener comandos deterministas. Los comandos extensos DEBERÍAN residir en archivos reutilizables.

El núcleo en ejecución DEBERÍA tener cero dependencias. Solo se PUEDE adoptar un analizador YAML o XML o auxiliar de fetch tras verificar licencia, mantenimiento, tamaño y compatibilidad con navegadores. La ausencia de una dependencia opcional DEBE tener comportamiento definido. El núcleo JavaScript NO DEBE añadir un analizador XML o YAML obligatorio al navegador para v3. La selección v3 sobre datos cargados debe funcionar con objetos, arrays, escalares y objetos XML adaptados explícitamente.

React y Preact NO DEBEN ser dependencias obligatorias ni dependencias entre pares obligatorias del plugin. FormulaKit tampoco DEBE ser dependencia obligatoria de ejecución, condición de carga del analizador ni contenido incorporado. Los metadatos npm de integración DEBEN marcarlo como opcional y no autorizan la ejecución sin procedencia. Tipos DOM, descriptor manual, marcado por `data-*` y ejemplos con `ref`/efecto DEBEN formar la integración compartida. [PENDENTE-CODIGO]

## 8. Validación futura

La validación DEBE cubrir TypeScript, JavaScript emitido, declaraciones, mapas, ESM, navegador real, worker, Node.js, asincronía y cancelación, tree shaking, efectos secundarios, importación aislada, CDN y uso local, tamaño, encabezados, `npm pack`, contenido del tarball e instalación en un proyecto limpio. Ninguna compilación DEBE publicarse antes de alcanzar paridad con los vectores canónicos.

El ejecutor de pruebas npm DEBE combinar niveles unitario, integración, conformidad y extremo a extremo. Las simulaciones y datos de prueba generados DEBEN ser reproducibles. Las API reales DEBEN ser opcionales. La salida local PUEDE usar ANSI sin alterar la semántica. CI DEBE emitir texto estable sin ANSI. Las dependencias visuales solo PUEDEN adoptarse si son proporcionales y se aíslan en desarrollo.
