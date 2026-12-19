# resolve-data

Use `resolveDslData` para selecionar dados já carregados. A função é síncrona, não faz requisições e dispensa dependências de execução em Node.js, browser, worker e bundlers. No navegador, a entrada XML é um elemento do DOM.

```ts
import { resolveDslData } from "@jeancarloem/dslens/components/resolve-data";
import { resolveDslData as resolveBrowserData } from "@jeancarloem/dslens/browser/components/resolve-data";

resolveDslData({ users: [{ name: "Ana", active: true }] }, ".users[?(@.active = true)].name");
// "Ana"
```

- `resolveDslData(data: unknown, path: string, callback?: DslCallback): string | null`
- `toDslResult(value: string | null, code?: string): DslResult`

## Como escolher o resultado

Em `all(.items[?(token(@.classe,"lume"))].id)`, `.items` escolhe a sequência, o filtro examina a classe de cada item e `.id` lê o identificador do item aprovado. O símbolo `@` representa o candidato. O caminho começa na raiz implícita.

```json
{
  "items": [
    {"id":1,"classe":"lume","meta":{"id":101,"tag":"sol"},"nota":null},
    {"id":2,"classe":"vagalume","meta":{"id":102,"tag":"lua"},"nota":""},
    {"id":3,"classe":"botao lume ativo","meta":{"id":103,"tag":"sol"}}
  ]
}
```

A mesma consulta funciona sobre os mapas e a sequência deste YAML depois da leitura pelo parser.

```yaml
items:
  - id: 1
    classe: lume
    meta: {id: 101, tag: sol}
    nota: null
  - id: 2
    classe: vagalume
    meta: {id: 102, tag: lua}
    nota: ""
  - id: 3
    classe: botao lume ativo
    meta: {id: 103, tag: sol}
```

| Modo | Critério | lume | vagalume | botao lume ativo |
| --- | --- | --- | --- | --- |
| `literal` | Contém `lume` | Sim | Sim | Sim |
| `token` | Unidade inteira `lume` | Sim | Não | Sim |
| `regex` | Padrão `^lume$` | Sim | Não | Não |

Use `token` para uma classe. Com `literal`, a classe `vagalume` também passa. Em texto, os separadores são espaço ASCII, tabulação, avanço de página, CR e LF. Hífen e pontuação ficam no token. Em uma sequência, cada string conta como unidade inteira. Para separar palavras dentro de cada string, aplique `[*]` ao operando. Nomes de membros são comparados inteiros em modo token. A comparação literal distingue caixa e não normaliza Unicode.

| Dados | Consulta | Texto devolvido |
| --- | --- | --- |
| JSON/YAML | `all(.items[?(literal(@.classe,"lume"))].id)` | `[1,2,3]` |
| JSON/YAML | `all(.items[?(token(@.classe,"lume"))].id)` | `[1,3]` |
| JSON/YAML | `all(.items[?(regex(@.classe,"^LUME$","i"))].id)` | `[1]` |
| JSON/YAML | `all(.items[?(!literal(@.classe,"vagalume"))].id)` | `[1,3]` |
| JSON/YAML | `all(.items[?(!token(@.classe,"lume"))]->item.id)` | `[2]` |
| JSON/YAML | `all(.items[?(!regex(@.classe,"^lume$",""))].id)` | `[2,3]` |
| JSON/YAML | `all(.items[?(!(@.id=2))].id)` | `[1,3]` |
| JSON/YAML | `all(.items[?(@.id="2")].id)` | `[]` |
| JSON/YAML | `all(.items[?(@.meta.id=101)].id)` | `[1]` |
| JSON/YAML | `all(.items[?(token(name(@.meta[*]),"tag"))]->value)` | `["sol","lua","sol"]` |
| JSON/YAML | `all(.items[?(token(name(@.meta[*]),"ta"))]->value)` | `[]` |
| JSON/YAML | `all(.items[?(literal(value(@.meta.tag),"sol"))]->name)` | `["tag","tag"]` |
| JSON/YAML | `all(.items[?(@.nota=null)].id)` | `[1]` |
| JSON/YAML | `all(.items[?(@.nota="")].id)` | `[2]` |
| JSON/YAML | `all(.items[?(!(@.nota))].id)` | `[3]` |
| JSON/YAML | `all(.items[?(@.id=3)].nota)` | `[]` |
| JSON/YAML | `all(.items[?(@.id=1)]->item)` | `[{"classe":"lume","id":1,"meta":{"id":101,"tag":"sol"},"nota":null}]` |
| JSON/YAML | `first(.items[*].classe)` | `lume` |
| JSON/YAML | `count(.items[?(@.nota)])` | `2` |
| JSON/YAML | `exists(.items[?(@.id=3)].nota)` | `false` |

O filtro devolve o item por padrão. Na saída JSON do cliente, as chaves do objeto aparecem em ordem canônica. `->item` explicita essa escolha e emite o candidato uma vez. Procurar `@.meta.id=101` e anexar `.id` devolve o identificador externo 1. Use `.meta.id` depois do filtro para obter 101. Uma projeção ausente não busca a propriedade em ancestrais ou irmãos. O número 2 e o texto `"2"` são distintos.

`->name` e `->value` projetam o membro que satisfez o teste positivo. A ordem e as repetições de ocorrências distintas são preservadas. Em caminhos estruturais comuns, vale a deduplicação do [perfil v3](../../RCF.md#512-modelo-de-dados-dos-seletores). `first` devolve o primeiro resultado, `all` serializa a coleção em JSON, `count` conta os resultados e `exists` testa presença. Uma coleção vazia produz `[]`, `0` ou `false` nos três últimos modos. Um nulo presente pode ser materializado em `all`.

## XML

Use o elemento raiz do [catálogo de livros dos testes](../../tests/conformance/selectors-v4-xml.json). O livro `a` contém dois títulos com o texto `sol`. O livro `b` tem um filho `class` com texto `lume` e um atributo `class` com valor `vagalume`. O livro `c` usa um namespace. O caminho `.livro` usa o nome local e `.Livro` distingue caixa.

| Dados | Consulta | Texto devolvido |
| --- | --- | --- |
| XML | `all(.livro[?(token(@.@class,"lume"))].@id)` | `["a","c"]` |
| XML | `all(.livro[?(@.class)].@id)` | `["b"]` |
| XML | `all(.livro[?(literal(@.titulo.text(),"sol"))]->value)` | `["sol","sol","sol"]` |
| XML | `all(.livro[?(literal(@.titulo.text(),"sol"))].@id)` | `["a","c"]` |
| XML | `all(.["{https://example.test/ns}livro"].@id)` | `["c"]` |
| XML | `all(.livro.@{https://example.test/ns}id)` | `["ns-c"]` |

Python aceita elementos do ElementTree e PowerShell usa o DOM XML. JavaScript precisa de um DOM com `Element` para esse perfil. A leitura de YAML bruto pela fachada de fontes depende de `yaml.safe_load` em Python ou `ConvertFrom-Yaml` em PowerShell. Se os formatos base falharem e o adaptador faltar, o callback recebe `YAML_UNAVAILABLE` no aviso. Em JavaScript entregue os dados já decodificados.

## Erros e custo da consulta

- `!` inverte o predicado inteiro. Em uma coleção, basta um membro satisfazer a condição para o teste positivo passar. A negação passa quando nenhum satisfaz, inclusive na ausência do campo. Escreva `!(@.id=2)`. A forma `(!@.id)=2` é inválida.
- Uma negação não identifica uma ocorrência positiva para `->value` ou `->name`. Projete um campo do candidato depois do filtro. Uma projeção dentro do predicado é inválida.
- Em `regex`, `.` aceita um caractere e `^` indica início. Para procurar os símbolos como texto, use `literal`. As flags aceitas são `""`, `i`, `m`, `im` e `mi`. Um padrão inválido ou uma flag repetida falha antes da seleção.
- Uma consulta inválida devolve ausência no binding (`null`, `None` ou `$null`). Consulte o callback para distinguir falha e resultado vazio. Os exemplos abaixo indicam o valor de falha em JavaScript.

| Dados | Consulta | Falha |
| --- | --- | --- |
| Erro | `all(.items[?((!@.id)=2)])` | `null` |
| Erro | `all(.items[?(!token(@.classe,"lume"))]->value)` | `null` |
| Erro | `all(.items[?(@.meta->name)])` | `null` |
| Erro | `all(.items[?(regex(@.classe,"[","i"))])` | `null` |
| Erro | `all(.items[?(regex(@.classe,"lume","ii"))])` | `null` |

Prefira caminhos diretos a buscas recursivas em dados densos. O motor reutiliza a tokenização e os padrões compilados durante a consulta. O [manifesto](../../manifests/dslens.json) registra os limites estruturais, de filtros e de resultados. Para regex, o prazo de consulta é de 45 s. PowerShell limita cada correspondência a 100 ms. Python e JavaScript estimam o custo antes da busca e encerram a consulta se o orçamento de 8 milhões de unidades for excedido. Nesses dois ambientes, use no máximo seis operadores `?` ou `|` somados e uma repetição `*` ou `+`. Com repetição, evite grupos e `?`. A contagem é conservadora, inclusive dentro de classes e em caracteres escapados. Evite repetições contadas, referências a grupos e opções internas para manter a portabilidade.

HTML, XPath arbitrário, `eval`, índices negativos, fatias e projeções transformacionais ficam fora do perfil. Os exemplos cobrem os usos identificados até agora. Ao adotar outro modelo de dados, confira a [gramática](../rcf/seletores-textuais.md), identifique lacunas e acrescente vetores de conformidade.

Consulte também o [manifesto do componente](../../manifests/components/resolve-data.json) e os [seletores estruturais](../../RCF.md#511-seletores-estruturais-compatíveis).
