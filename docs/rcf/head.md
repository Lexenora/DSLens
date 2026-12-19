# Resolução de metadados HTTP

**Português (Brasil)** · [English (US)](../i18n/en-US/rcf/head.md) · [Español](../i18n/es/rcf/head.md)

## Declaração e transporte

O consumidor DEVE declarar `"method":"HEAD"` no mesmo objeto `request` posicional ou nomeado de §5.1 do RCF global. A grafia, validação e codificação de query, headers, referências de ambiente e body seguem v2. GET e POST explícitos mantêm seus contratos, inclusive o retorno por corpo. O modo lógico HEAD produz só metadados. [3242097]

O adaptador DEVE usar o método HTTP HEAD com a query pública quando o pedido equivale a GET. A presença de body, de referência a segredo ou de cabeçalho identificado como sensível pela política vigente exige POST autorizado para aquele destino. O adaptador reutiliza a classificação de request e conserva parâmetros no canal original. Parâmetro oculto nunca vai para a URL. Transporte explícito de um adaptador somente prevalece quando compatível com a classificação e a intenção autorizada. Falta de capacidade ou ambiguidade que impeça POST seguro encerra a operação com diagnóstico. [3242097]

Um endpoint de POST compatível DEVE aceitar o mesmo payload do POST correspondente e produzir só os metadados, preferindo 204 quando o status representar o resultado real. Outros códigos, inclusive erros, preservam seu significado. A obtenção de headers não autoriza repetir POST, trocar de origem com credencial ou converter dados ocultos em query. Para 405/501 em HEAD, o status e os headers recebidos ficam disponíveis com diagnóstico de capacidade. Nenhuma segunda requisição é implícita. [3242097]

## Observação e segurança

Após receber os headers, o adaptador DEVE capturar status, URL final e apenas os headers observáveis segundo a plataforma, CORS e a política de sigilo. A raiz indexável contém `status` numérico, `url` final sanitizada e `headers` com nomes ASCII minúsculos. `statusText` e `redirected` somente existem quando observáveis. Content-Type, Content-Length e cache são acessíveis pelos nomes efetivamente expostos. A representação de valores repetidos segue a combinação pública do transporte e preserva sua ordem quando observável. Um campo ausente permanece ausente. Dados controlados pelo servidor são valores próprios inertes, inclusive com nomes coincidentes com propriedades especiais. Headers malformados ou proibidos nunca são reconstruídos. [3242097]

Os seletores normais DEVEM operar sobre esse objeto sem parser de payload. A propriedade body é ausente, independentemente de status, conteúdo sugerido ou comprimento. Um erro HTTP recebido ainda permite seleção de status e headers. Erro antes dos headers segue as falhas existentes de transporte ou timeout. A telemetria diferencia falha, ausência deliberada e encerramento após headers quando observável, com duração e causa sanitizadas. Cache separa método, modo e opções relevantes e respeita a política do RCF §7. [3242097]

O adaptador DEVE preferir HEAD real ou endpoint POST que evite gerar corpo. Em resposta inesperadamente acompanhada de dados, encerrar uma vez o stream ao obter os headers, pelo recurso nativo disponível ou por AbortController coordenado com timeout e cancelamento externo. São vedados leitura intencional, retenção, conversão e exposição do corpo. Uma interrupção deliberada posterior à captura não invalida o resultado. Só HEAD HTTP ou backend sem conteúdo permitem afirmar ausência de corpo na rede. Cancelamento local admite antecipação de bytes pelo transporte. [3242097]

## Exemplos de conformidade

Com a origem de fixture `https://example.invalid/items`, a expressão `${"https://example.invalid/items";{"method":"HEAD"}}.status` lê o código. Adicionar `"query":{"page":1}` mantém HEAD e envia a query. O seletor `.headers.["content-type"]` lê o tipo exposto. Adicionar `"body":{"encoding":"json","value":{"id":7}}` seleciona POST no endpoint de teste compatível; a seleção de status retorna `204` se esse for o status enviado.

Os vetores DEVEM incluir os exemplos acima, status 404 com headers, ausência de header bloqueado por CORS, 200 com corpo enviado por engano, stream cancelado sem qualquer chamada de leitura, falha e timeout antes dos headers, cancelamento concorrente e controles de GET/POST em todos os ambientes declarados. A documentação do backend explicita capacidade, sigilo, status e limites da garantia física. [3242097]
