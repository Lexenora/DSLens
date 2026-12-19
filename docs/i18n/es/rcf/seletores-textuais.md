# Selectores de texto y proyección

[Português (Brasil)](../../../rcf/seletores-textuais.md) · [English (US)](../../en-US/rcf/seletores-textuais.md) · **Español**

## Extensión de la gramática

El perfil adicional v4 DEBE conservar todas las expresiones válidas y sus resultados de los perfiles v1–v3. En un filtro `[?(...)]` mantiene existencia y comparadores escalares y añade los predicados cerrados `literal(operando, texto)`, `token(operando, texto)`, `regex(operando, padrão, flags)` y la negación prefija `!`. Los argumentos textuales usan la cadena delimitada del selector. `!` abarca un predicado completo o un grupo entre paréntesis, incluidas la comparación y la prueba de existencia. Las funciones de usuario, la aritmética y la evaluación de código siguen fuera de la gramática. [PENDENTE-CODIGO]

Un operando DEBE ser `@` con ruta relativa (incluso vacía), `name(@caminho)` para el nombre del miembro, atributo o elemento, o `value(@caminho)` para su valor. La referencia conserva el propietario y la identidad del nodo. Un operando multivalor coincide si algún valor elegible satisface el predicado. La negación invierte el resultado final aunque no exista ningún valor. La existencia distingue ausencia, nulo y cadena vacía. Un predicado textual se aplica solo a texto o, en modo token, a miembros textuales de secuencias. Los tipos incompatibles conocidos por la expresión generan un diagnóstico y los valores heterogéneos visitados no sufren coerción. Nombres y valores son direcciones explícitas. [PENDENTE-CODIGO]

## Coincidencia

La comparación literal DEBE buscar la secuencia exacta de caracteres distinguiendo mayúsculas y minúsculas sin normalización Unicode implícita. En modo token los nombres son identificadores completos y las secuencias comparan cada miembro por igualdad tipada. En clases y cadenas los delimitadores son espacio ASCII, tabulación, salto de página, CR y LF. Un término de token es una unidad no vacía sin delimitadores. Puntuación, guiones, dígitos y caracteres Unicode no introducen separadores por inferencia. Cada clase XML delimitada es una unidad. [PENDENTE-CODIGO]

La expresión regular DEBE compilarse una vez antes del recorrido y aplicarse solo al operando elegido. Las opciones portátiles son la cadena vacía y combinaciones sin repetición de `i` y `m`. Cada entorno declara el subconjunto interoperable y rechaza de antemano patrones, opciones o construcciones sin equivalencia demostrada. El ejecutor debe usar un motor nativo con límite efectivo de trabajo o tiempo máximo que permita interrumpir la ejecución. Sin esa garantía el perfil regex queda indisponible con diagnóstico. Consultar el reloj solo tras una llamada bloqueante incumple el contrato. No convertir la expresión regular en literal ni ampliar el ámbito de búsqueda. [PENDENTE-CODIGO]

| Predicado sobre el valor | lume | vagalume | botao lume ativo |
|---|---|---|---|
| literal, término lume | sí | sí | sí |
| token, término lume | sí | no | sí |
| regex, patrón ^lume$ | sí | no | no |

## Proyección y cardinalidad

El filtro DEBE devolver por defecto el elemento candidato. Un paso posterior de la ruta proyecta una propiedad JSON, clave YAML, atributo XML o texto del mismo propietario, por ejemplo `.items[?(token(@.classe,"lume"))].id` y `.livro[?(literal(@.text(),"sol"))].@id`. Las proyecciones explícitas `->item`, `->name` o `->value` justo después del filtro seleccionan respectivamente el propietario, el nombre o el valor de la coincidencia. `->item` admite negación y emite cada candidato una vez. Las proyecciones de ocurrencias requieren un testigo positivo e inequívoco por ocurrencia y rechazan negaciones o predicados sin origen identificable con diagnóstico de compilación. Para proyectar una propiedad con nombre tras una negación, usar el paso relativo del propietario. [PENDENTE-CODIGO]

La evaluación DEBE conservar orden de visita, cardinalidad, valores repetidos de distintas ocurrencias, rutas, profundidad y espacios de nombres. Las identidades ya seleccionadas siguen las reglas del perfil estructural. Una proyección ausente emite cero nodos, nulo es un nodo existente y first/all/count/exists determinan el retorno según §5.1.2. La búsqueda de propiedades nunca asciende a ancestros ni busca homónimos en hermanos. El filtro distingue nombres de etiquetas, atributos, hijos y texto XML. [PENDENTE-CODIGO]

Algunos ejemplos de consultas son `.items[?(literal(name(@.apelido),"lido"))]`, `.items[?(regex(@.nome,"^ana$","i"))].id`, `.items[?(!(@.id=7))]`, `.items[?(!literal(@.classe,"lume"))]`, `.items[?(!token(@.classe,"lume"))]`, `.items[?(!regex(@.nome,"^x",""))]` y `.items[?(!(@.opcional))]`. Una secuencia YAML de mapas se consulta por la misma ruta que el array JSON equivalente. En XML, `.livro[?(token(@.@class,"lume"))].text()` selecciona el texto del propio libro. Seleccionar por valor y añadir `.id` devuelve el id del elemento aunque un descendiente tenga otro id.

Se DEBEN validar dirección, operandos, opciones, proyección y precedencia de las expresiones antes del recorrido. Los contratos v3 de profundidad, rutas, nodos, filtros, resultados y tamaño se extienden a toda la consulta. El tiempo de espera y la cancelación limitan el trabajo total, incluida la expresión regular. Reutilizar el patrón compilado y la tokenización dentro de la consulta y proyectar tras la coincidencia. El diagnóstico indica posición y operación sin revelar datos. Probar vacío/nulo/ausente, caracteres especiales, números sin coerción, subcadena frente a token, nombres completos, homónimos, opciones inválidas y entradas densas sin prometer cobertura para modelos futuros. [PENDENTE-CODIGO]
