# DSLens

**Português (Brasil)** · [English (US)](docs/i18n/en-US/README.md) · [Español](docs/i18n/es/README.md)

[![Linguagens](https://img.shields.io/badge/linguagens-PowerShell%20%7C%20Python%20%7C%20TypeScript%20%7C%20JavaScript%20%7C%20Rust-3178c6)](RCF.md)
[![Runtimes](https://img.shields.io/badge/runtimes-PowerShell%205.1%2B%20%7C%20Python%203.11%2B%20%7C%20Node.js%2020.19%2B-43853d)](RCF.md)
[![Ambientes](https://img.shields.io/badge/ambientes-Windows%20%7C%20Linux%20%7C%20macOS%20%7C%20Browser%20%7C%20Worker-blue)](docs/rcf/typescript-javascript.md)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MPL--2.0-brightgreen)](LICENSE)
[![Tests em dev](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml/badge.svg?branch=dev)](https://github.com/Lexenora/DSLens/actions/workflows/tests.yml?query=branch%3Adev)

> A Cross-language library for declaratively resolving dynamic endpoints and values through a navigation DSL over structured remote data.

DSLens é uma especificação e uma família de bibliotecas para localizar valores em JSON, XML e YAML por meio de uma expressão declarativa. A proposta se parece com um seletor para APIs estruturadas: entrada explícita, navegação previsível e o mesmo resultado semântico em cada linguagem certificada.

```text
${"https://api.example.com/data"}.items[0].download.url
```

O projeto está em desenvolvimento. PowerShell, Python, TypeScript e JavaScript implementam o contrato comum. TypeScript é importável opcionalmente e origina por transpilação os artefatos JavaScript destinados a cliente e servidor.

## Uso por linguagem

Os exemplos leem o campo `.name` e retornam `DSLens`. Para os exemplos com arquivos locais, use o código-fonte da mesma release e execute a partir da raiz. Confira os hashes antes de carregar binários.

### Com npm

Instale o pacote do registro ou salve o tarball da release como `dslens.tgz` e use `npm install ./dslens.tgz`. Use um módulo ESM.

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

### Sem npm

No navegador, coloque `dslens.browser.min.js` da release ao lado da página HTML. Em Node.js, o módulo ESM também funciona diretamente pelo caminho local.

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

Use a crate `dslens` de `src/rust` com `serde_json` 1. Para C e C++, use os cabeçalhos de bindings e vincule a biblioteca dinâmica da mesma plataforma e versão.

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

### Consultar sua URL

Cole a expressão na [demo de URL](https://dslens.jcem.pro/demos/url.html) ou informe uma URL HTTPS e um seletor. Substitua o endereço de exemplo pela sua fonte pública com CORS. O navegador executa GET sem credenciais, até 1 MiB. A página usa o DSLens para JSON e XML e converte YAML simples em dados JSON sob demanda. Não expande aliases.

```text
${"https://api.example.com/data"}.items[0].download.url
```

## O que existe hoje

- PowerShell 5.1 e 7.4+: [src/ps/dsl.ps1](src/ps/dsl.ps1), com detecção, fetch HTTP(S) por GET e POST e consulta de metadados em modo HEAD, JSON/XML/YAML condicionado, navegação, cache em memória e retorno fail-safe.
- Teste PowerShell dependente de rede: [src/ps/dsl.test.ps1](src/ps/dsl.test.ps1).
- Python: [src/py/dsl.py](src/py/dsl.py), atualmente com diferenças que serão corrigidas pelos mesmos vetores de conformidade aplicados às demais linguagens.
- [Vetores de conformidade](tests/conformance) para os perfis estruturais, textuais e de transporte. Os [resultados históricos](tests/expected.json) são parciais.

O pacote npm `@jeancarloem/dslens` é montado em `package/dslens` a partir do manifesto raiz. Ele inclui TypeScript importável, JavaScript ESM e CommonJS para browser, worker e servidor, declarações, source maps, build minificado e manifesto público, sem levar a governança ou dependências de desenvolvimento ao consumidor.

A configuração TypeScript versionada mantém `target`, `module` e biblioteca-base em `ES2020`. A cada build, `target` e biblioteca ECMAScript são derivados automaticamente como `ES(max(2020, ano UTC atual - 5))`, enquanto `module` permanece `ES2020`; em 2026, o target efetivo é `ES2021`. O metadado resolvido é distribuído pelo subpath `@jeancarloem/dslens/build-target`.

## Instalação e imports

Baixe o arquivo `.tgz` da [última release](https://github.com/Lexenora/DSLens/releases/latest) para usar a mesma versão do GitHub. Confira o SHA-256 no `index.json` dessa release, salve o pacote como `dslens.tgz` na pasta da aplicação e execute `npm install ./dslens.tgz`.

Para a CLI e a biblioteca Rust experimentais, escolha o relatório JSON do sistema e da arquitetura na mesma release. Consulte o [guia de instalação e clientes](https://github.com/Lexenora/DSLens/blob/main/docs/rust.md).

O comando abaixo instala a versão do registro npm, que pode ser anterior à do GitHub.

```bash
npm install @jeancarloem/dslens
```

Entradas principais:

```ts
import { resolveDslData } from '@jeancarloem/dslens';
import { resolveParserExpression } from '@jeancarloem/dslens/browser';
```

Componentes individualizados:

```ts
import { hasParserExpression } from '@jeancarloem/dslens/components/detect';
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';
import { resolveParserExpression } from '@jeancarloem/dslens/components/resolve-source';
```

Browser por componente:

```html
<script type="module">
  import { resolveParserExpression } from '@jeancarloem/dslens/browser/components/resolve-source';
</script>
```

O pacote publica JavaScript compilado ESM e CommonJS, declarações `.d.ts`, source maps aprovados, `browser.min.js`, manifests públicos e a fonte TypeScript apenas pelo subpath explícito `./typescript`. O build local declara efeitos de carregamento para o plugin, a folha de estilos e a entrada combinada. Imports por componente permitem eliminar código sem uso.

<!-- Início da seção redigida com assistência de IA -->
## Modo de uso

### Consultar dados sem carregar o plugin

Com o núcleo instalado, o mesmo módulo funciona em JavaScript e TypeScript. A consulta abaixo devolve o texto `Recife` sem acessar a rede.

```js
import { resolveDslData } from '@jeancarloem/dslens/browser';

const cidade = resolveDslData({ local: { cidade: 'Recife' } }, '.local.cidade');
console.log(cidade);
```

### Exibir o resultado em HTML ou Markdown

O plugin experimental acompanha o pacote `.tgz`. As consultas diretas funcionam sem FormulaKit. As transformações opcionais preservam o texto de reserva enquanto a procedência não puder ser validada.

Para testar o código local, execute `npm ci --ignore-scripts` e `npm run build:dslens` na raiz do DSLens. Na aplicação de teste, execute `npm install /caminho/para/DSLens/package/dslens`.

O exemplo espera um servidor que devolva `{"cidade":"Recife"}` em `/dados.json`. Substitua a URL pelo endereço real, com CORS habilitado se a origem for diferente. O mesmo trecho funciona em Markdown que preserve HTML e atributos `data-*`.

```html
<span id="cidade" data-dslens-plugin
  data-dslens-expression='${"https://example.org/dados.json"}.cidade'
  data-dslens-options='{"placeholder":true,"loading":true,"loadingPosition":"after"}'><span data-dslens-result>Local indisponível</span></span>
```

Sem JavaScript, o texto original permanece visível. Durante a consulta, `placeholder` mantém esse texto e `loading` mostra um indicador depois dele. O resultado substitui somente o conteúdo de `data-dslens-result`, como texto. A falha preserva o original por padrão.

Num projeto com bundler que aceite CSS, as duas importações abaixo ativam a varredura inicial e o acompanhamento dos elementos inseridos depois dela. O exemplo também registra um indicador e solicita uma atualização manual.

```js
import '@jeancarloem/dslens/plugin.css';
import * as plugin from '@jeancarloem/dslens/plugin';

plugin.registerLoader('pontos', doc => doc.createTextNode('…'));
const host = document.getElementById('cidade');
if (host) await plugin.process(host, { loader: 'pontos', force: true });
```

Para controlar uma região, use `await plugin.scan(raiz)` ou `plugin.observe(raiz)` e, ao final, `plugin.disconnect(raiz)`. A opção `"observe":false` no elemento reserva o processamento para chamadas explícitas. Em uma raiz de sombra aberta, passe `elemento.shadowRoot`.

O campo `pipeline` aceita composições como `$.externa($.interna(@))`. Esses nomes ilustram a sintaxe. O DSLens não fornece funções `$` locais. Sem procedência validada do FormulaKit, o exemplo preserva o texto original mesmo com `formulaKitPolicy` igual a `ignore`. Sem texto, usa `formulaKitFallback` (por padrão `[error]`).

### Escolher a forma de carregamento

- Para incluir o estilo no mesmo módulo, substitua as duas importações do exemplo por `import * as plugin from '@jeancarloem/dslens/all-in-one';`. O nome `plugin` mantém as chamadas a `registerLoader` e `process` válidas. A política de estilos da página precisa permitir a inserção.
- Sem bundler, sirva os arquivos de `dist/javascript` e `dist/css` do pacote. Carregue `dslens-plugin.css` e, em ordem, `dslens.browser.min.js` e `dslens-plugin.browser.min.js` com `defer`. A API fica em `globalThis.DSLens.browserPlugin`.
- Para um único script com CSS, use `dslens-all.browser.min.js`. O script aceita `nonce`. Quando a política proíbe estilos incorporados, prefira a folha separada.

O manifesto `@jeancarloem/dslens/manifests/plugin` registra as assinaturas, as opções padrão, os limites e os hashes do build.

### React e Preact

O componente recebe a expressão completa em `expressao`. A referência aponta para o elemento já montado. O efeito inicia a consulta e a limpeza cancela o trabalho ao trocar a expressão ou desmontar o componente. Carregue a folha do plugin uma vez na aplicação.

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

Em Preact, substitua a primeira importação pelas duas seguintes. Os frameworks ficam na aplicação consumidora.

```js
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
```
<!-- Fim da seção redigida com assistência de IA -->

## Manifests por componente

O índice compacto fica em [manifests/components/index.json](manifests/components/index.json). Cada componente possui manifest de máquina e documento humano:

- [detect](docs/components/detect.md): parser e detecção;
- [resolve-data](docs/components/resolve-data.md): seleção local sem I/O;
- [resolve-source](docs/components/resolve-source.md) consulta JSON e, com `DOMParser`, XML no cliente.

Uso por IA/máquina:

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

O índice não replica contratos completos; carregue somente o manifest do componente necessário.

## Sintaxe estável documentada

O perfil canônico v1 usa exatamente uma expressão com fonte HTTP(S):

```text
${"SOURCE"}.field.items[0].assets[@name="release"].url
```

Operadores documentados:

- `.field`: acesso literal a membro;
- `[0]`: índice base zero;
- `[@name="release"]`: primeira ocorrência com igualdade textual exata.

Aspas simples e duplas são aceitas no perfil histórico. Texto sem DSL é preservado. Expressão malformada, path ausente, tipo incompatível, múltiplas expressões ou resultado aninhado produzem falha normalizada.

O perfil v2 aceita um `request` opcional, nomeado ou como segundo parâmetro posicional equivalente:

```text
${"https://api.example.com"; request={"method":"POST","headers":{"Authorization":{"env":"TOKEN"}},"body":{"encoding":"json","value":{"id":1}}}}.result
${"https://api.example.com"; {"method":"POST","body":{"encoding":"json","value":{"id":1}}}}.result
```

Sem o segundo parâmetro, permanece `GET` sem body nem cabeçalho customizado. Parâmetro futuro diferente de `request` precisará ser nomeado explicitamente.

### Consultar metadados HTTP

Declare `"method":"HEAD"` para selecionar o status, a URL final sanitizada ou um header. A query pública acompanha o método HTTP HEAD. Um body, um header sensível ou um header obtido de `env` seleciona POST. Use uma rota autorizada para esse POST e forneça o valor de ambiente nas opções da fachada.

```text
${"https://api.example.com/items";{"method":"HEAD"}}.status
${"https://api.example.com/items";{"method":"HEAD","query":{"page":2}}}.headers.["content-type"]
${"https://api.example.com/items";request={"method":"HEAD","headers":{"X-Key":{"env":"KEY"}},"body":{"encoding":"json","value":{"id":7}}}}.status
```

No primeiro exemplo, um recurso inexistente pode retornar `404` e ainda expor headers. No terceiro, um endpoint que conclui com `204 No Content` retorna `204` para `.status`. A seleção de `.body` resulta em ausência. No navegador, a aplicação só vê os headers expostos por Fetch e CORS. Em consulta entre origens, o servidor pode expor um header próprio com `Access-Control-Expose-Headers`.

**Contrato do backend.** A rota de metadados recebe a mesma autenticação e o mesmo payload do POST correspondente. Valide a autorização, calcule apenas os metadados necessários, envie os headers e encerre a resposta. Use 204 para sucesso sem conteúdo quando esse status representar o resultado. Preserve o status de erro real. Mantenha credenciais nos headers e dados privados no body. Um 405 ou 501 recebido por HEAD continua consultável e gera diagnóstico de capacidade.

Se o servidor começar a transmitir um corpo, o adaptador encerra a resposta assim que obtém os headers. O transporte pode já ter recebido bytes. Para evitar a transferência do corpo na origem, implemente HEAD HTTP ou um POST que encerre nos headers. A URL apresentada ao seletor omite credenciais, query e fragmento.

Crases, conteúdo inline, arquivos, `.find()` e interpolação parcial aparecem na documentação histórica. Para parâmetros de requisição, use o objeto `request` descrito acima. Os wildcards do perfil v3 estão descritos na seção seguinte.

## Seletores estruturais

O perfil v3 amplia o path sem mudar a sintaxe válida anterior. A raiz é implícita; não use `$` no path DSLens.

Operadores disponíveis:

- `.name`: propriedade ou elemento;
- `.["display.name"]`: propriedade delimitada;
- `[0]`: índice positivo;
- `[*]`: todos os itens diretos;
- `..email`: busca recursiva limitada;
- `[?(@.active = true)]`: filtro escalar seguro;
- `.@id`: atributo XML;
- `.text()`: texto XML;
- `first(...)`, `all(...)`, `count(...)`, `exists(...)`: cardinalidade explícita.

Exemplo JSON:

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

Resultado:

```text
Ana
```

Exemplo YAML equivalente:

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

Resultado:

```text
Ana
```

Múltiplos resultados são JSON compacto quando a consulta produz mais de um item ou quando `all(...)` é usado:

```text
all(.users[*].name)
```

```json
["Ana", "Bruno"]
```

Ausência retorna `null`/`None`/`$null` no binding. Existência é explícita:

```text
exists(.users[?(@.active = true)].name)
```

```text
true
```

Exemplo XML:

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

Resultados:

```text
b1
Ana
Bruno
```

Uso com URL ou API preserva a expressão de fonte:

```text
${"http://127.0.0.1:3000/users"}.users[?(@.active = true)].name
${"http://127.0.0.1:3000/users"; {"query":{"page":1}}}all(.users[*].name)
```

Nos testes, API remota é simulada por servidor local determinístico; endpoints externos permanecem apenas no perfil `test:real`.

Limites de segurança do perfil v3: consulta até 2048 caracteres, 64 passos, recursão até 32 níveis, 10000 nós visitados, 1024 resultados, 32 filtros e literais até 512 caracteres. Índice negativo, fatias, união de campos, ordenação, projeção transformacional, `.find()`, XPath arbitrário, HTML e XML com `DOCTYPE` não são aceitos.

## Seletores de texto e projeção

O perfil v4 preserva os operadores estruturais e acrescenta busca por trecho, token, expressão regular e nome de membro. Use `token` para encontrar uma classe inteira e `literal` para localizar também um trecho dentro de outra palavra.

```js
import { resolveDslData } from '@jeancarloem/dslens/components/resolve-data';

const data = { items: [{ id: 1, classe: "botao lume" }, { id: 2, classe: "vagalume" }] };
resolveDslData(data, 'all(.items[?(token(@.classe,"lume"))].id)'); // "[1]"
resolveDslData(data, 'all(.items[?(literal(@.classe,"lume"))].id)'); // "[1,2]"
```

O filtro seleciona o item. O passo `.id` devolve sua propriedade. Para recuperar o nome ou o valor de cada ocorrência positiva, use `->name` ou `->value`. Veja o [guia com consultas e resultados](docs/components/resolve-data.md) e a [gramática do perfil v4](docs/rcf/seletores-textuais.md).

## Uso atual em PowerShell

Importação:

```powershell
. ./src/ps/dsl.ps1
$value = resolveParserExpression '${"https://api.github.com"}.current_user_url'
```

Execução direta:

```powershell
pwsh -File ./src/ps/dsl.ps1 '${"https://api.github.com"}.current_user_url'
```

A variável de ambiente `DSL_INPUT` também pode fornecer a entrada quando não há argumento. A resolução é síncrona e retorna texto ou `$null`. O callback opcional recebe mensagem e tipo:

```powershell
$callback = { param($message, $type) Write-Host "[$type] $message" }
resolveParserExpression '${"https://api.github.com"}.current_user_url' @{} $callback
```

Os nomes canônicos são idênticos em todas as linguagens: `hasParserExpression(source)`, `resolveDslData(data, path, callback?)` e `resolveParserExpression(source, options?, callback?)`. Os nomes snake_case históricos de PowerShell e Python permanecem aliases compatíveis.

Os exemplos de rede dependem do serviço remoto e não substituem os [vetores offline de conformidade](tests/conformance).

## Modos síncrono e assíncrono planejados

O contrato síncrono continuará canônico para parsing e navegação sobre dados já disponíveis. No browser, fetch síncrono não será exigido: uma fachada assíncrona obterá os dados e reutilizará o mesmo núcleo síncrono. Essa separação permitirá uso direto, `Promise`, cancelamento e workers sem obrigar consumidores síncronos a adotar assincronia.

## Arquitetura planejada

- núcleo independente de linguagem e de ambiente;
- bindings idiomáticos por linguagem;
- adaptadores separados para browser, worker, Node.js e servidor;
- hooks tipados e opcionais;
- contrato público manifestado e validado por schema;
- vetores comuns para comparar resultados e falhas;
- builds produzidos somente para consumidores comprovados.

Nenhuma linguagem é principal: a sintaxe e a semântica são canônicas. TypeScript será uma implementação importável opcionalmente e a fonte de transpilação dos artefatos JavaScript dessa família. O núcleo browser não dependerá de Node.js, DOM, bundler ou serviço externo para ser importado. O pacote oferecerá JavaScript executável, tipos e fonte TypeScript por subpath explícito.

## Distribuição

Os canais implementados são Git, submódulo Git, pacote npm montável, importação ESM, TypeScript explícito e arquivo JavaScript para cliente/CDN. O checkout como submódulo pode ocupar path arbitrário; nenhuma implementação depende do nome da pasta ou do diretório corrente.

Os artefatos incluem ESM e CommonJS para core, browser, worker e servidor, declarações, source maps e JavaScript client-side otimizado. O build de desenvolvimento também gera scripts IIFE para o navegador. UMD continua fora da distribuição.

## Demo, site e exemplos

Para usar a [demo local](demo/offline/index.html), execute `npm run build:dslens` e depois `npm run site:preview -- --offline` na raiz do projeto. Abra o endereço impresso no terminal. A prévia escuta em `127.0.0.1` e serve apenas a demo, as fontes de dados e os arquivos da biblioteca necessários. Reinicie a prévia após mudanças nesses arquivos.

A abertura consulta os usuários ativos do JSON local pelo plugin ESM. O catálogo [demo/shared/demo-core.js](demo/shared/demo-core.js) também alimenta o site gerado por `npm run site:build`. No site, use `demos/json.html` para editar um seletor ou `demos/github.html` para consultar a licença.

Em `demos/head.html`, pressione Enter com `.status` para consultar o status HTTP de `users.json`. Para ler o tipo de conteúdo, use `.headers.["content-type"]`. O plugin envia HEAD e, se o servidor responder 405, exibe esse status sem repetir a consulta com GET. Na demo local, escolha **Status HTTP com HEAD**.

- `live` consulta `https://api.github.com/repos/Lexenora/DSLens` somente após uma ação do visitante. Abrir o link antigo de licença não inicia o pedido.
- `offline` usa dados versionados em [demo/offline/fixtures](demo/offline/fixtures). O plugin lê `users.json` e `catalog.xml` por HTTP local. Use `.book.title.text()` para ler o título e `.book.@id` para consultar o atributo.
- `documental` explica a limitação do YAML no navegador sem simular uma resposta.

As consultas pelo plugin exibem a fonte, o HTML executado e o resultado ou diagnóstico. Selecione outro exemplo na demo local para interromper uma consulta em andamento.

No site, abra **Diagnóstico e HTML enviado ao plugin** para conferir o estado ou o código retornado pelo plugin e a marcação da consulta. Feche o painel para ver só o resultado. Abrir ou fechar o painel não repete a consulta.

Antes de executar `npm test` ou gerar o site, instale o compilador SCSS com `npm ci --prefix site --ignore-scripts --no-audit --no-fund` na raiz. Repita após alterações em `site/package-lock.json`.

O site público é gerado em `site/dist` por:

```bash
npm run site:build
npm run site:preview
```

Publicação de conteúdo/Pages usa o namespace `publish`, não `release`:

```bash
npm run publish:check
npm run publish:build
npm run publish:dry-run
npm run publish:verify
npm run publish:pages
```

`npm run publish` é o all-in-one para Pages. `npm run site:publish` permanece alias transitório para `publish:pages`, sem acionar release. O workflow [Pages](.github/workflows/pages.yml) é customizado e acionado manualmente por `workflow_dispatch`; ele não publica por `push`. Publicação local usa, nesta ordem, `GH_TOKEN`/`GITHUB_TOKEN`, token HTTPS disponível no credential helper do Git local ou GitHub CLI autenticado (`gh auth login`). Autenticação Git por SSH não expõe token de API para `workflow_dispatch`.

## Release, pacote e publicação

Comandos locais seguros:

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

`release:dry-run` valida branch, manifests, build, site, mapa de distribuição, tarball e testes sem criar tag, release, pacote npm ou Pages. Release de software fica no namespace `release`; publicação de conteúdo/Pages fica no namespace `publish`. Comandos comuns como `build`, `test`, `prepare`, `site:build` e abertura da demo não publicam nada.

## Contratos e manifestos

- [RCF global](RCF.md): semântica, invariantes, compatibilidade e decisões.
- [PowerShell](docs/rcf/powershell.md): binding histórico e divergências conhecidas.
- [Python](docs/rcf/python.md): runtime, distribuição e convergência ao contrato comum.
- [TypeScript/JavaScript](docs/rcf/typescript-javascript.md): browser, workers, Node.js e npm.
- [Plugin para navegador](docs/rcf/browser-plugin.md) e [manifesto do plugin](manifests/plugin.json) para conferir o contrato experimental.
- [Distribuição](docs/rcf/distribution.md): artefatos, paths e publicação.
- [Schema do manifesto](schemas/dslens-manifest.schema.json): formato público voltado a máquinas.
- [Implementações em andamento](handoff.md): projeção gerada da memória operacional canônica.

O [manifesto público](manifests/dslens.json) identifica os perfis por ambiente e os limites de consulta. A validação confere os perfis e a cópia distribuída no pacote. Para YAML bruto, Python usa PyYAML e PowerShell usa `ConvertFrom-Yaml`, ambos opcionais. O componente JavaScript recebe mapas e sequências já carregados.

## Compatibilidade e segurança

O núcleo proíbe HTML, scraping, `eval`, execução arbitrária, heurística e mutação remota. A fachada de fontes oferece GET, POST e consulta de metadados em modo HEAD conforme o ambiente. Falhas esperadas retornam ausência e telemetria segura; nenhum diagnóstico deve expor segredo.

A paridade obrigatória abrange resultado, erro, normalização, ordenação, defaults, sincronismo e efeitos. A sintaxe e a semântica do RCF são a autoridade; nenhuma linguagem constitui evidência exclusiva.

## Desenvolvimento e contribuição

Antes de alterar comportamento, leia [AGENTS.md](AGENTS.md), [RCF.md](RCF.md) e o sub-RCF aplicável. Mudança pública deve sincronizar contrato, implementação, manifesto, documentação e testes. Recursos novos precisam de vetores comuns e não podem introduzir heurística ou divergência silenciosa entre linguagens.

As FTs de convergência e implementação são mantidas na memória operacional canônica e governam a execução incremental.

Ao incluir, alterar ou remover conteúdo do README ou do RCF, atualize PT-BR, EN-US e ES juntos, inclusive os módulos em `docs/rcf`. As traduções ficam em `docs/i18n`. Confira o sentido, os requisitos e as exceções nas três edições antes de registrar a revisão com `npm run docs:check -- --reviewed`. Execute `npm run build:dslens` para atualizar os READMEs do pacote e `npm run docs:check` para verificar o conjunto. O portal abre esses documentos em inglês por padrão.

## Testes e integração contínua

`npm test` é o ponto único para typecheck, build, unidades, conformidade multilinguagem, schema, orçamento e E2E. O perfil determinístico usa mocks e fixtures locais geradas; `npm run test:real` acrescenta API pública real sem torná-la requisito do CI.

Para conferir o exemplo mínimo no navegador, rode `npm run build:dslens` e `node scripts/test/serve-browser.mjs` na raiz. Abra `http://127.0.0.1:4173/` e confira `PASS`. O servidor lê a página e seus dois módulos ao iniciar. Encerre com Ctrl+C e reinicie depois de recompilar. Esse exemplo verifica uma consulta local. Use `npm test` para a suíte.

Para repetir os exemplos de React e Preact no Chrome, execute `npm ci --ignore-scripts --no-audit --no-fund` em `tests/conformance/frameworks`. Na raiz, defina `DSLENS_BROWSER_EXECUTABLE` com o caminho do Chrome e `DSLENS_FRAMEWORKS=1` antes de executar `npm test`. As dependências dos exemplos ficam fora do pacote do DSLens.

Para medir as consultas JSON, XML e HEAD, execute `npm run site:build`, aponte `DSLENS_BROWSER_EXECUTABLE` para o Chrome e rode `node tests/conformance/query-performance.mjs` na raiz. O teste usa dados locais sem cache. Em 320 e 390 pixels, simula 2G com 800 ms de latência, 150 kbit/s de download, 50 kbit/s de upload e CPU 4× mais lenta. Em 1280 pixels, não aplica limites. Cada linha de medição informa bytes transferidos, tempos em milissegundos até o primeiro resultado e durante a consulta, memória do JavaScript em bytes e uma estimativa do tempo de CPU dos processos do Chrome ainda ativos. Compare amostras com os mesmos dados, equipamento e perfil. O teste também confere foco, teclado, largura e recuperação após falha de rede.

Na rota `pipeline`, `firstState` identifica a indisponibilidade da transformação. O tempo inicial mede até o plugin preservar o texto original e informar o diagnóstico. Depois de simular uma falha de rede, o teste seleciona “Sem transformação” pelo teclado e registra em `directMs` a duração da consulta direta.

Antes da primeira etapa, a linha `RUN` registra o identificador, a hora UTC, a revisão Git, a situação inicial da árvore e os perfis solicitados de navegador e API. `tree=dirty` indica alterações locais e `tree=unknown` indica que a revisão ou o estado não pôde ser confirmado. Para associar uma execução ao commit, confira `tree=clean`, a revisão e o `RESULT` da mesma execução. O cabeçalho não comprova aprovação nem inclui a matriz Rust da CI.

No site, use **Ler um registro de testes** em `suite.html`. Cole a saída sem cores de `npm test` desde `RUN` até `RESULT`. Se faltar o final, o leitor mostra as etapas disponíveis e indica registro incompleto. O texto é processado no navegador. A página não dispara a suíte, não autentica o registro nem comprova os perfis Rust.

Na matriz, escolha **Comparar a revisão** para abrir o leitor com o SHA selecionado. Cole o bloco de `RUN` até `RESULT`, sem prefixos ou com o horário UTC do log bruto do GitHub Actions em todas as linhas. O leitor compara o SHA e indica alterações locais. A coincidência não identifica a tentativa nem autentica o registro.

Em `ci.html`, escolha **Consultar GitHub** para ler a última execução de Tests em `dev`. Cada consulta acessa a API pública do GitHub sem credenciais. Confira a revisão e a tentativa. Uma reexecução pode incluir apenas alguns perfis. O painel mostra as etapas do workflow e não inicia testes.

Para acompanhar uma execução específica, informe o número após `/runs/` na URL do GitHub e a tentativa (inicialmente 1). Sem esses números, a consulta seleciona a execução mais recente. A página mantém a tentativa e a revisão até mudar a seleção. O acompanhamento opcional faz até 20 atualizações a cada 75 segundos e para ao concluir ou falhar. Cancelar a consulta não interrompe os testes. Para iniciar uma execução com permissão de escrita, abra Tests no GitHub, verifique se já há uma execução manual e use **Run workflow** em `dev`. Os testes manuais e de push usam filas separadas por referência. Um novo push pode cancelar os testes do push anterior. Um novo disparo manual pode substituir outro que ainda está na fila.

**Operador local de Tests.** Na raiz do repositório, com as dependências instaladas e o GitHub CLI autenticado com permissão de escrita, rode `npm run test:operator`. Abra o endereço privado do terminal em até cinco minutos. Não compartilhe o link. Confira o SHA remoto de `dev` e escolha **Executar suíte no GitHub**. A sessão permite um disparo. Se a fila estiver ocupada, a revisão mudar ou faltar confirmação, confira o histórico no GitHub antes de abrir outra sessão.

Após a confirmação, abra o link público do operador para acompanhar a mesma tentativa em `ci.html`. O painel recebe apenas o número da execução, a tentativa e a revisão esperada. Clique em **Consultar GitHub** para conferir a revisão e carregar os resultados. Use **Limpar seleção** para acompanhar outra execução.

Use **Atualizar progresso** para conferir a primeira tentativa. Quando os quatro perfis Node terminarem, escolha **Consultar etapas** para ver a duração, o código de saída e a causa de falhas de `npm test`. São até três consultas pelo GitHub CLI. Nos perfis Rust concluídos, confira os casos Cargo e o estado das etapas de integração. Se a execução for interrompida, o resultado pode ser parcial. SKIP indica uma etapa não executada. Abra o perfil no GitHub para conferir o registro completo. O servidor local encerra a escuta após 35 minutos. Encerrar com Ctrl+C não cancela os testes.

O painel mostra a instalação do pacote separadamente. Confira os resultados de Node, navegador e worker e a identificação do pacote. Ao atualizar, verifique se o painel ainda mostra registros da consulta anterior.

O indicador **Tests em dev** acompanha o workflow da branch de desenvolvimento. O executor mostra `START` ao iniciar cada etapa e `PASS` ou `FAIL` quando ela termina. O campo `profile` identifica o ambiente exercitado e `durationMs` mede o tempo em milissegundos. Em caso de falha, `cause` identifica a causa sem reproduzir o conteúdo bruto dos subprocessos. `RESULT` informa o número de etapas aprovadas e o código de saída. O código da primeira falha prevalece quando uma etapa chama outra.

Em terminal local, a saída é compacta, colorida quando suportada e legível por pessoas. Em CI, cores são desativadas e o mesmo resultado mantém estrutura estável para parsing por automações e agentes. O workflow executa em mudanças de runtime ou configuração, aceita acionamento manual e ignora commits exclusivamente documentais.

## Licença e autoria

Licenciado sob [Mozilla Public License 2.0](LICENSE). Autor primário: [JeanCarloEM](https://jeancarloem.com). Repositório: [Lexenora/DSLens](https://github.com/Lexenora/DSLens).
