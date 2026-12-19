# Familia Rust, CLI y ABI

[Português (Brasil)](../../../rcf/rust.md) · [English (US)](../../en-US/rcf/rust.md) · **Español**

## Contrato público

La familia Rust DEBE implementar los mismos perfiles, tres operaciones, tipos lógicos, posiciones de argumentos, callbacks, resultados textuales, ausencia y códigos normalizados definidos en el RCF §§5–7. El núcleo debe aceptar datos estructurados sin red. La resolución de fuentes, callbacks y asincronía se adaptan a la capacidad declarada del entorno. La documentación demuestra la misma consulta, resultado y fallo en Rust, C, C++, Python y Node. Las implementaciones anteriores conservan sus firmas y reglas de obsolescencia. [PENDENTE-CODIGO]

La CLI DEBE exponer las operaciones canónicas por nombre y aceptar una solicitud JSON UTF-8 por stdin con operación y argumentos en orden canónico. Cada ejecución procesa una solicitud y devuelve por stdout un único sobre de §6 con ok, value, error y metadata. La detección usa texto booleano en el sobre y el binding público lo convierte en booleano. Los callbacks locales permanecen en el consumidor. Los diagnósticos opcionales del proceso usan stderr y se sanean. Una entrada inválida debe producir un error seguro antes de los efectos. La salida del proceso distingue éxito (0), error de uso (2) y fallo de resolución (1). Probar y conservar los alias y opciones heredados realmente expuestos por CLI interpretadas cuando corresponda. [PENDENTE-CODIGO]

La biblioteca DEBE usar una interfaz C versionada declarada en una cabecera propia. Las solicitudes y respuestas usan bytes UTF-8 con longitud explícita. Quien llama mantiene vivo el búfer de entrada durante la llamada y libera el de respuesta exactamente una vez con la función exportada del mismo asignador. Declarar tamaño, límites, validez, nulabilidad, alineación, códigos de retorno y comportamiento de liberación para resultados vacíos. Ningún tipo inestable de Rust, referencia a memoria temporal ni desenrollado de panic cruza la ABI. Documentar reentrada, llamadas concurrentes con búferes independientes y responsabilidad de quien llama por la validez de los punteros. Los fallos de protocolo o negocio reciben el mismo sobre en todos los bindings cuando la respuesta es serializable. [PENDENTE-CODIGO]

Cada consumidor de C, C++, Python y Node DEBE recibir una interfaz independiente, instrucciones de instalación y carga y ejemplos ejecutables en modo biblioteca y proceso cuando proceda. Declarar ABI, arquitectura, versión y formato esperados antes de cargar. Preferir el artefacto configurado y validado explícitamente, seguido del distribuido para el destino compatible. Evitar búsquedas implícitas en el directorio actual o en un PATH no fiable. Pasar de biblioteca a proceso requiere modo elegible y equivalencia observable y solo ocurre antes de iniciar la ejecución. El tiempo de espera y la cancelación tienen un plazo total finito y limpian proceso y búferes. Nunca repetir POST ni una operación de efecto incierto. Al agotar las alternativas se conservan causa e intentos elegibles sin exponer el entorno ni los datos. [PENDENTE-CODIGO]

## Matriz de homologación

Cada fila candidata DEBE probarse antes de anunciar soporte, registrando compilador Rust, Cargo.lock, destino, enlazador/SDK, ABI, dependencias nativas y ejecutor. La aceptación incluye ejecutar la CLI y consumir la biblioteca en un entorno compatible, comparar éxito, fallo y tiempo de espera con los vectores interpretados, provocar un fallo controlado de binding/FFI y confirmar versión, formato, arquitectura e integridad de ambos artefactos. La compilación cruzada por sí sola no certifica el uso. [PENDENTE-CODIGO]

| Sistema y herramientas | Destinos por homologar | Artefactos de entrega |
|---|---|---|
| Windows, MSVC y SDK correspondiente | i686-pc-windows-msvc, x86_64-pc-windows-msvc, aarch64-pc-windows-msvc | CLI .exe y biblioteca .dll |
| Linux GNU, enlazador y sysroot compatibles | i686-unknown-linux-gnu, x86_64-unknown-linux-gnu, armv7-unknown-linux-gnueabihf, aarch64-unknown-linux-gnu | CLI sin extensión y biblioteca .so |
| macOS, herramientas Apple y SDK compatible | x86_64-apple-darwin, aarch64-apple-darwin | CLI sin extensión y biblioteca .dylib |
| Android | evaluación condicionada a consumidor, NDK, API mínima, empaquetado y entorno de ejecución verificables | experimental hasta demostrar utilidad y homologación |

La matriz publicada DEBE distinguir candidato, verificado, indisponible e incompatible con motivo y fecha. x64 y amd64 identifican x86_64. El segmento de arquitectura usa x86, x86_64, armv7 o aarch64 seguido de guion y sistema normalizado. No inventar amd32 ni inferir destinos modernos macOS de 32 bits o Windows ARM32. Las herramientas de cada destino siguen el catálogo de la cadena de herramientas fijada. [PENDENTE-CODIGO]

La entrega DEBE distribuir `dslens-<versão>-<arquitetura>-<sistema>[.<extensão>]` con la extensión indicada por la fila de la matriz. Un nombre sin extensión distingue la CLI Unix de la biblioteca. Publicar por separado cabecera, bindings y metadatos con versión, destino completo, tamaño y resumen de cada artefacto. Si hay variantes de ABI para el mismo sistema y arquitectura, distinguirlas sin ambigüedad antes de admitirlas en la misma entrega. Usar módulos de la familia en src, configuración condicional nativa, salidas fuera de la fuente y solo los hooks de entrega heredados. La aceptación final requiere una entrega de prueba autorizada con descargas y consumidores verificados. [PENDENTE-CODIGO]

Las plataformas candidatas siguen el [catálogo oficial de destinos Rust](https://doc.rust-lang.org/rustc/platform-support.html).
