# Subcontexto 02 — plugin e delegação FormulaKit

- identidade: `CTX-FT-20260810-001-02`
- ordem: `2/5`
- fase: `implementacao_codigo`
- FT: `FT-20260809-002`
- estado: `em_andamento`
- autorização: FT-20261214001, adendo 02. A descoberta foi integrada em edb8d90. O parser é independente do provedor e não permite aceitar nem executar o FormulaKit enquanto faltar validação positiva.
- objetivo: implementar o plugin documental existente e resolver `$.<nome>()` somente por export público FormulaKit previamente validado.
- dependências: FT-20260810-001 concluída; FT-20260810-002 funcional; autorização pós-norma.
- restrições: FormulaKit opcional; nenhuma cópia/fork/fallback equivalente; parser/núcleo independentes; `ignore|fail`, default `ignore`; fallback configurável; loader sempre encerrado; warn deduplicado.
- entregáveis: runtime TypeScript, builds, exports, manifestos, documentação e testes do plugin.
- validações: presente/ausente; ignore/fail; fallback presente/ausente/customizado; decisão única/múltipla/aninhada; idempotência, DOM, segurança e pacote.
- aceite: ausência nunca afeta avaliações independentes nem produz silenciosamente decisão potencialmente falsa.

## Parser do pipeline em 19 de dezembro de 2026

O job 87a2ab69-1dca-4d83-a799-81d426dd91d2 integrou a análise sintática independente. A árvore imutável distingue chamadas, entradas e literais. Limites internos de 4096 unidades UTF-16 no total, 128 por nome, 12 níveis de chamadas e 12 de valores JSON, 32 chamadas, 16 argumentos por chamada e 256 valores JSON. A presença de um nome nessa árvore não confirma que exista um export válido.

Git determinístico, 16 hashes, patch reverso e cinco derivados reproduzidos. Q8S 10/10. Os 279 casos de sintaxe passaram sem acessar DOM, rede ou FormulaKit. Conferidos 4096 valores JSON, 8192 variantes inválidas e cada unidade UTF-16 em string contra JSON.parse. Passaram as 24 etapas locais e a instalação de 116 arquivos em três perfis. Os testes do parser foram executados em Node. Prosseguir com o host e a configuração. A avaliação por FormulaKit aguarda procedência positiva.

## Host e opções em 19 de dezembro de 2026

O job 08c5124c-777f-4bba-8cf2-058485b650f9 integrou a inspeção de host e slot, as três camadas de opções e o controle de chaves duplicadas. Configuração manual prevalece sobre a do elemento e a global. A opção accessibility é booleana, com anúncio desativado por padrão. O prazo padrão é 30 segundos e o limite é 60. O atributo aceita até 16384 unidades UTF-16 e o texto de fallback até 4096.

O estado Git determinístico coincidiu com nove arquivos modificados e oito novos. Conferidos 20 hashes, patch reverso e reprodução de dez derivados. Passaram 134 casos em Node, 121 comparações de precedência e equivalência, 11 recusas de duplicatas com escapes e quatro limites. A suíte local passou nas 25 etapas. No Chrome, a inspeção preservou nós originais em documento, iframe, fragmento e Shadow DOM. A instalação de 121 arquivos passou nos três perfis. Q8S 10/10. Prosseguir com a renderização, o estado por host e o ciclo de vida sem habilitar a execução do provedor.

## Renderização e reentrada em 19 de dezembro de 2026

O job abf189b2-2dbd-41ea-a81d-7d8abcebcb55 integrou a renderização como texto, preservação dos nós originais e controle do indicador. Após 21 hashes conferidos, a revisão em Chrome revelou que uma fábrica reentrante deixava um indicador mesmo após descarte. Q8S 8/10. A correção 62971c96-bfeb-4ae9-b618-b25e9b5128f4 invalida a inserção anterior e evita chamadas recursivas à fábrica. O indicador personalizado aceita texto, fragmentos e elementos inline passivos. Em caso de falha usa o glifo padrão.

Os dois estados Git determinísticos conferiram nos mesmos nove arquivos. Verificados 22 hashes, patch reverso e cinco derivados reproduzíveis na correção. No Chrome, o documento e o iframe passaram pelas 32 combinações de apresentação e cinco ações de reentrada por contexto. A contagem de indicadores durante a carga, após sucesso e após descarte passou de 2/1/1 a 1/0/0. Preservados atributos externos e eventos originais. Passaram 25 etapas locais e instalação de 126 arquivos em três perfis. Q8S 10/10. Permanecem pendentes controlador, observação, CSS, medição visual e integração pública.

## Concorrência e verificação da CI em 19 de dezembro de 2026

O job 3332bc51-a545-45ae-925f-478c730665d5 integrou o controlador por elemento e ativou o Chrome na matriz Node e Python. Em documento e iframe, 320 execuções sobre 64 elementos cancelaram 256 requisições superadas e preservaram os 64 resultados atuais. Conferidos 27 hashes, patch reverso e reprodução de cinco derivados. A revisão mostrou que o verificador aceitava a condição YAML `if: false` numa cópia isolada da etapa de testes. O workflow real estava habilitado. Q8S 9/10.

O job 534e20fd-52e2-47fb-bcb4-5012c873f301 corrigiu o verificador para recusar condições na matriz, nos testes e na instalação. O Git determinístico dos dois jobs coincidiu nos mesmos quatro arquivos modificados e sete novos. Conferidos 33 hashes e patch reverso. O verificador recusou 16 variantes e aceitou quatro controles. A revisão confirmou também expressões falsas, valores zero, nulos e tolerância a erros como texto. Passaram as 25 etapas locais em modo CI com Chrome e a instalação de 131 arquivos em Node, navegador e worker. Q8S 10/10.

Na CI 50485574531 de 1add873 passaram nove perfis e o macOS Intel foi cancelado na instalação do Rust. Prosseguir com a observação do DOM, ciclo de vida, CSS, medição visual e integração pública. A execução de pipelines depende da procedência e dos contratos do provedor.

## Observação, montagem e remoção em 19 de dezembro de 2026

A CI 50486607530 de ea157a8 e a CI 50488077825 de 06da18b passaram nos dez perfis, incluindo seis alvos nativos de Rust. A segunda habilitou o Chrome na matriz Node e Python.

O job 3e8cc6bb-43d9-46de-95b9-ea62385d6578 integrou varredura, observação por raiz, precedência da chamada manual e desconexão. O Git determinístico conferiu nos nove arquivos. Passaram 25 etapas locais e a instalação nos três perfis. A revisão adicional encontrou 192 de 256 requisições ainda ativas após a retirada da raiz ou de seu ancestral. Q8S 8/10.

O job d2b828de-2ed5-4bbc-920a-629d77c68a9f corrigiu a montagem no documento de origem e a remoção de raízes explícitas. A verificação anterior ao build ainda esperava controller.ts sem alteração e interrompeu a segunda etapa. O Git determinístico registrou dez arquivos. Conferidos 40 hashes, o patch reverso, tipos e sintaxe. Q8S 8/10.

O job c9571275-4d1a-464c-9866-2b2cc66e0ab4 retomou apenas a geração e validação. O Git determinístico conferiu em oito arquivos modificados e sete novos. Conferidos 30 hashes, o patch reverso e dez derivados reproduzíveis. No Chrome, as 256 remoções cancelaram todas as requisições sem deixar indicadores. A montagem preservou a resposta sem duplicar a solicitação. A suíte cobriu 385 elementos, inserção manual, DOMContentLoaded, iframe e Shadow DOM fechado e aninhado. Passaram as 25 etapas locais e a instalação de 136 arquivos em três perfis. Q8S 10/10. Seguir com a entrada pública, CSS, medição visual e distribuição. A avaliação pelo FormulaKit permanece condicionada à validação de procedência e contratos.

## Entrada ESM em 19 de dezembro de 2026

O job 576afe46-48f4-4bfb-97bd-034d302088af integrou a entrada tipada `@jeancarloem/dslens/plugin`. Ela observa o documento do navegador, importa a fachada pública browser e expõe funções nomeadas. A importação isolada em Node passou com acessos a window, document, MutationObserver e FormulaKit configurados para lançar erro. A procedência continua indisponível. Não houve execução de funções de provedor.

O Git determinístico coincidiu nos 20 arquivos. Conferidos 39 hashes, patch reverso e 13 derivados reproduzíveis. Três composições com esbuild mantiveram uma cópia do núcleo. A importação exclusiva do núcleo excluiu o plugin. As seis fontes no mapa JavaScript conferiram com a árvore local. O Chrome passou em varredura inicial e dinâmica, iframe explícito, referência manual, fallback, desconexão e ausência de global e CSS injetado. Passaram 25 etapas locais em modo CI e instalação de 143 arquivos em três perfis com tipos. Q8S 10/10. Prosseguir com CSS separado, medição visual, builds globais, manifestos, documentação e integração de procedência.

## CSS separado e métricas em 19 de dezembro de 2026

As CIs 50489233311 de 00f8b82 e 50489920687 de bcc00ce passaram nos dez perfis. O job 3df40257-f28b-4062-844f-5ff78d6219b8 integrou o subcaminho `./plugin.css`, com indicador proporcional e movimento reduzido. O estado Git determinístico coincidiu nos nove arquivos, incluindo um único CSS novo em dist/css. Conferidos 42 hashes, patch reverso e três derivados reproduzíveis. Quatro composições com esbuild confirmaram a inclusão opcional e sem duplicação da folha.

Em Chrome, a matriz local de 1536 combinações passou no perfil padrão e com movimento reduzido explícito. Tolerância de 0,25 pixel CSS e avanço limitado a um caractere. As capturas de 740 por 520 pixels sem script e após resolver os quatro exemplos com o mesmo texto foram idênticas. Passaram as 25 etapas locais em modo CI e instalação de 145 arquivos nos três perfis com tipos. Q8S 10/10. Permanecem pendentes as entradas globais, all-in-one, manifestos, documentação, procedência e distribuição.

## Scripts globais e all-in-one em 19 de dezembro de 2026

A CI 50490659087 de 2e5bf98 passou nos dez perfis. O job a2c89e51-807b-4afe-83dc-6383d385d5b5 integrou os scripts IIFE normais e minificados do núcleo, plugin e conjunto com CSS, a fábrica compartilhada e o subcaminho ESM `./all-in-one`. O comando testar_all parou após o build por erro de sintaxe no teste Node fornecido no despacho. O comando corrigido passou na revisão das duas saídas ESM sem DOM. O job original permanece encerrado como WORKER_INCOMPLETE. Q8S 9/10.

O Git determinístico coincidiu nos 55 arquivos. Conferidos 48 hashes, patch reverso, 43 derivados reproduzíveis e os seis mapas IIFE. O plugin separado não contém o núcleo. A versão combinada contém uma cópia do núcleo, do controlador e da folha. Tamanho inicial do plugin global minificado de 16885 bytes, 6243 com gzip e 5653 com Brotli. O conjunto minificado mede 32251 bytes, 11838 com gzip e 10804 com Brotli.

Passaram 14 cenários globais em Chrome, incluindo recuperação pelo evento dslens:init, conflitos de namespace, CSP, nonce e repetição. A suíte local em modo CI passou nas 25 etapas e a instalação do pacote de 180 arquivos passou em três perfis com tipos. Prosseguir com manifestos, orçamentos, documentação, exemplos e distribuição. A aprovação funcional do provedor continua pendente.

## Manifesto público do plugin em 19 de dezembro de 2026

A CI 50491521827 de f185e17 passou nos dez perfis, incluindo os seis destinos Rust. O job e4330adf-2d75-4f6c-8660-1193e442213e integrou o subcaminho `./manifests/plugin`, os exports da raiz e a conferência de 12 assinaturas e nove artefatos contra o pacote gerado. Os limites em bytes foram fixados a partir de f185e17. A conferência exata dos tamanhos comprimidos depende da mesma versão de cada compressor. A procedência FormulaKit permanece indisponível.

O Git determinístico coincidiu nos 13 arquivos. Conferidos 58 hashes, patch reverso, três derivados reproduzíveis e 25 divergências rejeitadas. Passaram 26 etapas locais em modo CI e instalação do tarball de 181 arquivos em três perfis com TypeScript. Q8S 10/10. Seguir com Modo de uso, exemplos de ciclo de vida em React e Preact, procedência e distribuição.

## Modo de uso e clientes de teste em 19 de dezembro de 2026

A CI 50492622139 de 2cb4998 passou nos dez perfis. O job 43571f58-062e-486b-b7da-6f5896a5f689 integrou a documentação e a prova dos blocos do README em Chrome. A revisão reproduziu ReferenceError ao trocar os imports pela alternativa combinada sem declarar plugin. Q8S 8/10. A correção af4fc6ce-023d-4a78-8796-60063c9c761d preservou os nove arquivos e estendeu o teste à entrada combinada. Q8S 10/10.

Os dois registros Git coincidiram com a árvore de dev. Na revisão da correção, conferidos 64 hashes, patch reverso, 33 links relativos na raiz e reprodução do README do pacote. A importação alternativa expôs registerLoader e process. React 19.2.4 e Preact 10.28.3 passaram com CSS separado e com all-in-one. A prova cobre texto seguro, restauração, montagem, alteração da expressão, desmontagem e uma única folha incorporada. As quatro dependências MIT de teste tiveram instalação offline por lock sem scripts, isoladas do produto. Passaram 26 etapas locais em modo CI e instalação do tarball de 181 arquivos nos três perfis com TypeScript.

Permanecem pendentes a qualificação global, a confiança no provedor, o aceite das Demos, a rastreabilidade e a publicação. Prosseguir com o executor de validação da FT-20261214009 no escopo independente.
