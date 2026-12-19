# Seletores textuais e projeção

**Português (Brasil)** · [English (US)](../i18n/en-US/rcf/seletores-textuais.md) · [Español](../i18n/es/rcf/seletores-textuais.md)

## Extensão da gramática

O perfil adicional v4 DEVE preservar cada expressão válida e seus resultados nos perfis v1–v3. Em um filtro `[?(...)]`, conserva existência e comparadores escalares. Acrescenta os predicados fechados `literal(operando, texto)`, `token(operando, texto)`, `regex(operando, padrão, flags)` e a negação prefixa `!`. Os argumentos textuais usam a string delimitada do seletor. `!` abrange um predicado inteiro ou um grupo entre parênteses, inclusive a comparação e o teste de existência. Funções de usuário, aritmética e avaliação de código permanecem fora da gramática. [PENDENTE-CODIGO]

Um operando DEVE ser `@` com caminho relativo (inclusive vazio), `name(@caminho)` para o nome do membro, atributo ou elemento, ou `value(@caminho)` para o seu valor. A referência mantém proprietário e identidade do nó. Um operando multivalorado corresponde se algum valor elegível satisfizer o predicado. Negação inverte o resultado final, inclusive quando nenhum valor existe. Existência distingue ausência, nulo e string vazia. Um predicado textual se aplica apenas a texto ou a membros textuais de sequência no modo token; tipos incompatíveis conhecidos na expressão geram diagnóstico e valores heterogêneos visitados não sofrem coerção. Nomes e valores são direções explícitas. [PENDENTE-CODIGO]

## Correspondência

A comparação literal DEVE procurar a sequência exata de caracteres, sensível a caixa, sem normalização Unicode implícita. No modo token, nomes são identificadores inteiros; sequências comparam cada membro pela igualdade tipada. Em classes e strings, os delimitadores são espaço ASCII, tabulação, form feed, CR e LF. Um termo de token é uma unidade não vazia e sem delimitador. Pontuação, hífen, dígitos e caracteres Unicode não introduzem separador por inferência. Para classes XML, cada classe delimitada é uma unidade. [PENDENTE-CODIGO]

Regex DEVE ser compilada uma vez antes do percurso e aplicada somente ao operando selecionado. Flags portáteis são a string vazia e combinações sem repetição de `i` e `m`. Cada runtime declara o subconjunto interoperável e rejeita antecipadamente padrão, flags ou construção sem equivalência comprovada. O executor deve usar motor nativo sob limite efetivo de trabalho ou timeout preemptivo; quando inexistente tal garantia, o perfil regex fica indisponível com diagnóstico. Verificar relógio somente após uma chamada bloqueante não atende ao contrato. Não reescrever regex como literal nem ampliar o escopo de busca. [PENDENTE-CODIGO]

| Predicado sobre o valor | lume | vagalume | botao lume ativo |
|---|---|---|---|
| literal, termo lume | sim | sim | sim |
| token, termo lume | sim | não | sim |
| regex, padrão ^lume$ | sim | não | não |

## Projeção e cardinalidade

O filtro DEVE devolver por padrão o item candidato. Um passo subsequente de caminho projeta propriedade JSON, chave YAML, atributo XML ou texto do mesmo proprietário, por exemplo `.items[?(token(@.classe,"lume"))].id` e `.livro[?(literal(@.text(),"sol"))].@id`. Uma projeção explícita imediatamente após o filtro, `->item`, `->name` ou `->value`, seleciona respectivamente o proprietário, o nome ou o valor da ocorrência correspondente. `->item` admite predicado negado e emite cada candidato uma vez. Projeções de ocorrência exigem um testemunho positivo e unívoco por ocorrência, rejeitando negação ou predicado sem origem identificável com diagnóstico na compilação. Para projetar propriedade nomeada após negação, usar o passo relativo do proprietário. [PENDENTE-CODIGO]

A avaliação DEVE preservar ordem de visita, cardinalidade, valores repetidos de ocorrências distintas, caminhos, profundidade e namespaces. Identidades já selecionadas seguem as regras do perfil estrutural. A projeção ausente emite zero nós, nulo é nó existente e as funções first/all/count/exists determinam o retorno conforme §5.1.2. Nenhuma busca de propriedade sobe para ancestral ou procura homônimos em irmãos. O filtro preserva as distinções XML entre nome de tag, atributo, filho e texto. [PENDENTE-CODIGO]

Exemplos de consulta incluem `.items[?(literal(name(@.apelido),"lido"))]`, `.items[?(regex(@.nome,"^ana$","i"))].id`, `.items[?(!(@.id=7))]`, `.items[?(!literal(@.classe,"lume"))]`, `.items[?(!token(@.classe,"lume"))]`, `.items[?(!regex(@.nome,"^x",""))]` e `.items[?(!(@.opcional))]`. Uma sequência YAML de mapas é consultada pelo mesmo caminho que o array JSON equivalente. Em XML, `.livro[?(token(@.@class,"lume"))].text()` seleciona o texto no próprio livro. Selecionar por valor e anexar `.id` retorna o id do item, mesmo se um descendente tiver outro id.

Expressões DEVEM ser validadas antes do percurso quanto a direção, operandos, flags, projeção e precedência. Contratos v3 de profundidade, caminhos, nós, filtros, resultados e tamanho se estendem à consulta completa. Timeout e cancelamento limitam o trabalho total, incluindo regex. Reutilizar padrão compilado e tokenização dentro da consulta; projetar após correspondência. Diagnóstico informa posição e operação sem revelar dados. Testar vazio/nulo/ausente, caracteres especiais, números sem coerção, subcadeia versus token, nomes inteiros, homônimos, flags inválidas e entradas densas sem prometer cobertura de futuros modelos de dados. [PENDENTE-CODIGO]
