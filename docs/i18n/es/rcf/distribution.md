# Sub-RCF — Distribución, compilaciones y manifiestos

[Português (Brasil)](../../../rcf/distribution.md) · [English (US)](../../en-US/rcf/distribution.md) · **Español**

## 1. Alcance

Este archivo especializa `../../RCF.md` para canales, artefactos, resolución de rutas, manifiestos y publicación. Los canales NO DEBEN cambiar la semántica.

## 2. Matriz de artefactos

Cada artefacto DEBE declarar `id`, familia, consumidor, entorno de ejecución, formato, extensión, entrada, tipos, dependencias externas, carga, minificación, mapa de código fuente, estabilidad, licencia y presupuesto. A continuación figura la matriz inicial prevista.

| Artefacto | Consumidor | Estado documentado |
|---|---|---|
| script PowerShell | importación/ejecución directa | existente, sin empaquetar |
| fuente Python | importación/ejecución directa | existente, convergencia obligatoria |
| fuente TypeScript | herramientas compatibles, subruta opcional | implementada |
| núcleo ESM | navegador/empaquetador/servidor compatible | implementado |
| cliente ESM | navegador/CDN/empaquetador | implementado |
| worker | Web Worker | implementado |
| servidor ESM | Node.js | implementado |
| CommonJS núcleo/navegador/worker/servidor | Node.js, empaquetador o herramienta compatible | autorizado en esta FT |
| JavaScript minificado | navegador/CDN/local | implementado |
| declaraciones/mapas | herramientas TS/depuración | implementados |
| plugin documental TypeScript/ESM | navegador, CDN y empaquetador | especificado, implementación pendiente |
| CSS separado del plugin | navegador y CMS | especificado, implementación pendiente |
| plugin documental IIFE | script independiente de navegador tras el núcleo | especificado, implementación pendiente |
| IIFE todo en uno con CSS incorporado | script único de navegador | especificado, implementación pendiente |

CommonJS está autorizado por compatibilidad con consumidores npm heredados y DEBE tener una prueba de riesgo de paquete dual en cada entrada publicada. IIFE y UMD NO DEBEN producirse sin consumidor y decisión registrada.

La solicitud `FT-20260809-001` autoriza IIFE solo para los recursos de navegador `dslens.browser.js`, `dslens-plugin.browser.js` y `dslens-all.browser.js` bajo el único espacio de nombres `globalThis.DSLens`. UMD sigue sin autorización. El CSS `dslens-plugin.css` DEBE ser un recurso propio y equivaler semánticamente al CSS incorporado en la versión todo en uno. [PENDENTE-CODIGO]

## 3. Git y submódulos

Git y los submódulos DEBEN admitir checkout en rutas arbitrarias. El código DEBE resolver recursos en relación con el propio módulo (`$PSScriptRoot`, `import.meta.url`, `__file__` o equivalente) o la configuración explícita. NO DEBE presuponer CWD, nombre `DSLens`, profundidad, raíz del consumidor ni ausencia de enlaces simbólicos.

El diagnóstico DEBE distinguir instalación anidada, espacio de trabajo, monorepo, enlace simbólico, submódulo renombrado, recurso ausente, módulo duplicado e importación relativa inválida. Las alternativas NO DEBEN ocultar estructuras inválidas.

## 4. Manifiestos

El manifiesto JSON canónico DEBE usar `./schemas/dslens-manifest.schema.json`, claves en orden lexicográfico y arrays ordenados por `id` cuando no haya orden semántico. NO DEBE incluir ejemplos ni prosa extensa. El Markdown híbrido DEBE derivarse o validarse y PUEDE incluir ejemplos.

Toda API, hook, adaptador, evento, configuración, módulo, subruta, comando, compilación, binding y esquema públicos DEBEN figurar en el manifiesto. Una firma divergente DEBE bloquear el paquete y la entrega.

El plugin DEBE tener manifiesto propio con dependencia compatible del manifiesto del núcleo, opciones, estados, eventos, diagnósticos, indicadores, contrato de integración FormulaKit y matriz de artefactos. El manifiesto NO DEBE duplicar el catálogo ni las firmas de funciones FormulaKit. Registra solo proveedor, política, versión/hash/atestación validados y referencia normativa. La versión todo en uno DEBE remitir a los manifiestos DSLens y demostrar que combina versiones compatibles sin redefinir contratos ni incluir FormulaKit. [PENDENTE-CODIGO]

Cada componente público DEBE tener un manifiesto individual en `./manifests/components/<id>.json`, documentación para personas en `./docs/components/<id>.md` y referencia en el índice compacto `./manifests/components/index.json`. El paquete npm DEBE distribuir estos manifiestos en `./dist/manifests/components/` y exponer subrutas JSON solo para lectura selectiva. El índice NO DEBE repetir contratos completos.

## 5. Reproducibilidad y publicación

Las compilaciones DEBEN partir de un checkout limpio, archivo de bloqueo aprobado y herramientas de versión fija. Las marcas temporales y rutas locales NO DEBEN afectar a los bytes salvo que formen parte de metadatos normativos. Se DEBEN registrar hashes. Los mapas públicos DEBEN usar rutas portátiles y excluir secretos y fuentes ajenas a la distribución.

La publicación DEBE validar el paquete montado además del árbol fuente. Para npm, `npm pack --dry-run`, un tarball real, instalación limpia e importación de todas las exportaciones DEBEN preceder a la entrega. La CDN DEBE servir el artefacto versionado y verificable exacto. La entrega DEBE seguir `./.ia.rules/scenarios/release/scenario.md` solo tras autorización.

Una versión de GitHub en estado `published` DEBE activar la publicación npm solo cuando la etiqueta coincida exactamente con la versión del paquete. CI DEBE usar OIDC/provenance y `NPM_TOKEN` secreto sin exponer credenciales. La publicación local inicial DEBE autenticar por navegador con PKI/2FA. Un fallo `401`/`403` DEBE orientar sobre cómo vincular un token de automatización al repositorio y al ámbito npm. Una versión ya publicada DEBE terminar sin reintentos destructivos.

GitHub Pages DEBE usar un flujo personalizado, manual y explícito con permisos mínimos, instalación reproducible, compilación de la biblioteca y el plugin distribuido, validación de manifiestos, compilación del sitio y carga oficial del artefacto. El sitio DEBE ser estático, funcionar bajo el dominio o subruta configurados y nunca publicarse por `push`. La publicación Pages corresponde a `publish`/`publish:*`. `release:*` NO DEBE activarla y `site:publish` solo PUEDE delegar en `publish:pages`. El estado `built` sin `index.html` navegable, la falta del flujo en la rama publicada o una URL pública con 404 invalidan la publicación. [PENDENTE-CODIGO]

La página de inicio pública DEBE identificar el producto y ofrecer acceso inequívoco a **Demo/Demos**. La sección utiliza varias páginas organizadas por funciones o casos reales, con categorías, subcategorías y navegación clara. Se prohíbe concentrar artificialmente todos los casos en una sola página. La taxonomía deriva del inventario real sin jerarquías rígidas innecesarias. [PENDENTE-CODIGO]

Las demos en línea y sin conexión DEBEN compartir infraestructura visual y documental. Cada ejemplo ejecuta el plugin distribuido y el analizador real exclusivamente mediante la API del plugin. Se prohíben simulaciones funcionales, analizadores especiales, implementaciones paralelas, llamadas directas al analizador para evitar el plugin y resultados precalculados o fijos. `live` ejecuta una solicitud real del cliente. `offline` usa datos locales declarados. `documental` solo describe una limitación sin simular resultados. [PENDENTE-CODIGO]

Cada ejemplo muestra juntos el caso funcional, el código correspondiente con resaltado de sintaxis y el resultado de la ejecución. Siempre que sea posible, el bloque resaltado deriva directamente del mismo elemento, plantilla o código ejecutado. El resaltado, componente documental y navegación NO DEBEN interferir en el ejemplo ni implementar parte del analizador. [PENDENTE-CODIGO]

Para JSON, YAML, XML u otro formato admitido, la página ofrece un enlace o botón a la fuente exacta consumida. Solo se aceptan transformaciones de compilación identificadas, deterministas y trazables. La cadena fuente real → HTML/configuración real → plugin/analizador real → resultado mostrado DEBE ser verificable al inspeccionar la página y los artefactos publicados. [PENDENTE-CODIGO]

La sección cubre varios usos reales y comportamientos principales sin sustituir las pruebas automatizadas, incluidos ejemplos representativos de `$.<nome>()` y degradación sin FormulaKit. Una demo con FormulaKit real aplica todos los controles de procedencia, no confía en un objeto, manifiesto u origen aislado ni debilita los requisitos de firma y hash para funcionar. [PENDENTE-CODIGO]

## 6. Presupuestos

La línea base DEBE medir archivos individuales y paquete distinguiendo fuente, entorno de ejecución, tipos y mapas. Las regresiones DEBEN registrar valor anterior, nuevo, diferencia y causa. El presupuesto inicial sigue pendiente hasta que exista un artefacto real. La falta de línea base no autoriza publicar la compilación optimizada.
