# resolve-source

Componente assíncrono para obter fonte HTTP(S) em JSON ou XML com `fetch` e aplicar o núcleo de seleção estrutural.

Importação:

```ts
import { resolveParserExpression } from "@jeancarloem/dslens/components/resolve-source";
import { resolveParserExpression as resolveBrowserSource } from "@jeancarloem/dslens/browser/components/resolve-source";
```

Ambiente: browser com CORS compatível, Node.js com `fetch` global ou bundler equivalente. Efeitos colaterais: requisição HTTP de leitura. Dependências: `fetch`.

API:

- `resolveParserExpression(source: string, options?: ResolveSourceOptions, callback?: DslCallback): Promise<string | null>`

Opções: `signal`, `timeoutMs`, `fetcher` e `env` injetado para cabeçalhos declarados por referência. O browser não lê ambiente global.

GET e POST usam JSON por padrão. Para XML em UTF-8, a fonte deve responder com `Content-Type` igual a `application/xml` ou `text/xml`, com parâmetros opcionais. Se a fonte negociar o formato, informe `Accept` no pedido. O seletor começa no elemento raiz. Por exemplo, em `<catalog><book id="b1"/></catalog>`, use `.book.@id`. O adaptador preserva o DOM e os namespaces, sem converter XML em JSON.

O ambiente precisa de `DOMParser` para XML. A resolução retorna `null` se o parser estiver ausente, se houver declaração de tipo de documento, erro de sintaxe, elemento reservado `parsererror` ou raiz HTML. O adaptador rejeita a declaração antes de chamar o parser. HEAD consulta apenas metadados. Classifique fontes bloqueadas por CORS como documentais ou use uma fonte local.

Exemplo mínimo:

```ts
await resolveParserExpression('${"https://api.github.com/repos/jcempro/DSLens"}.license.spdx_id');
```

Relacionado: [manifest](../../manifests/components/resolve-source.json), [RCF](../../RCF.md#7-sincronismo-estado-cache-e-limites).

