# Resolución de metadatos HTTP

[Português (Brasil)](../../../rcf/head.md) · [English (US)](../../en-US/rcf/head.md) · **Español**

## Declaración y transporte

El consumidor DEBE declarar `"method":"HEAD"` en el mismo objeto `request` posicional o nombrado de §5.1 del RCF global. La grafía, validación y codificación de consulta, cabeceras, referencias de entorno y cuerpo siguen v2. GET y POST explícitos mantienen sus contratos, incluido el retorno por cuerpo. El modo lógico HEAD produce solo metadatos. [3242097]

El adaptador DEBE usar el método HTTP HEAD con la query pública cuando el pedido equivale a GET. La presencia de cuerpo, de referencia a secreto o de cabecera identificada como sensible por la política vigente exige POST autorizado para aquel destino. El adaptador reutiliza la clasificación de request y conserva parámetros en el canal original. Un parámetro oculto nunca va a la URL. El transporte explícito de un adaptador solo prevalece cuando es compatible con la clasificación y la intención autorizada. Si falta capacidad o una ambigüedad impide un POST seguro, la operación termina con un diagnóstico. [3242097]

Un endpoint de POST compatible DEBE aceptar el mismo payload del POST correspondiente y producir solo los metadatos, prefiriendo 204 cuando el estado represente el resultado real. Otros códigos, incluidos errores, preservan su significado. La obtención de cabeceras no autoriza repetir POST, cambiar de origen con credencial o convertir datos ocultos en query. Para 405/501 en HEAD, el estado y las cabeceras recibidos quedan disponibles con diagnóstico de capacidad. Ninguna segunda petición es implícita. [3242097]

## Observación y seguridad

Tras recibir las cabeceras, el adaptador DEBE capturar estado, URL final y solo las cabeceras observables según la plataforma, CORS y la política de secreto. La raíz indexable contiene `status` numérico, `url` final sanitizada y `headers` con nombres ASCII minúsculos. `statusText` y `redirected` solo existen cuando son observables. Content-Type, Content-Length y cache son accesibles por los nombres efectivamente expuestos. La representación de valores repetidos sigue la combinación pública del transporte y preserva su orden cuando es observable. Un campo ausente permanece ausente. Los datos controlados por el servidor son valores propios inertes, incluidos con nombres coincidentes con propiedades especiales. Nunca se reconstruyen las cabeceras mal formadas o prohibidas. [3242097]

Los selectores normales DEBEN operar sobre ese objeto sin parser de payload. La propiedad body está ausente, independientemente del estado, contenido sugerido o longitud. Un error HTTP recibido aún permite selección de estado y cabeceras. Un error anterior a las cabeceras se trata como los fallos existentes de transporte o timeout. La telemetría diferencia fallo, ausencia deliberada y cierre tras las cabeceras cuando es observable, con duración y causa sanitizada. La caché separa método, modo y opciones relevantes y respeta la política del RCF §7. [3242097]

El adaptador DEBE preferir HEAD real o endpoint POST que evite generar cuerpo. En respuesta inesperadamente acompañada de datos, cerrar una vez el stream al obtener las cabeceras, por el recurso nativo disponible o por AbortController coordinado con timeout y cancelación externa. Se prohíben la lectura intencional, la retención, la conversión y la exposición del cuerpo. Una interrupción deliberada posterior a la captura no invalida el resultado. Solo HEAD HTTP o backend sin contenido permiten afirmar ausencia de cuerpo en la red. Con cancelación local el transporte puede haber recibido bytes por adelantado. [3242097]

## Ejemplos de conformidad

Con la fuente de fixture `https://example.invalid/items`, la expresión `${"https://example.invalid/items";{"method":"HEAD"}}.status` lee el código. Agregar `"query":{"page":1}` mantiene HEAD y envía la query. El selector `.headers.["content-type"]` lee el tipo expuesto. Agregar `"body":{"encoding":"json","value":{"id":7}}` selecciona POST en el endpoint de prueba compatible. La selección de estado devuelve `204` si ese es el estado enviado.

Los vectores DEBEN incluir los ejemplos anteriores, estado 404 con cabeceras, ausencia de header bloqueado por CORS, 200 con cuerpo enviado por error, stream cancelado sin ninguna llamada de lectura, fallo y timeout antes de las cabeceras, cancelación concurrente y controles de GET/POST en todos los entornos declarados. La documentación del backend explica capacidad, secreto, estado y límites de la garantía física. [3242097]
