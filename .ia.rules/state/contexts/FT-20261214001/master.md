# Plano integrado do DSLens

Origem em `.ia.rules/state/requests/FT-20261214001/request.md` (SHA-256 b43319798c1aa1fd7dd104b34ef607655e13d492543c1c74de5f82afd1072bd1). Solicitação de 14 de dezembro de 2026. O usuário pediu execução com LocalWorker e esclareceu que o chat dispensa designação como Supervisor. A configuração do anfitrião pertence a outra raiz.

## Inventário e linha de base

- Git local limpo inicialmente em `dev`, `c55c35df3257a1d10b14d7332cafe511931e916f`, acompanhando o mesmo commit de origin/dev. A API resolveu o remoto configurado jcempro/DSLens para Lexenora/DSLens. A primária main estava em `cbbf3045ef94b4e2566b7e69e37d411d6e9902d2`, três commits exclusivos alterando somente a TODO. A branch dev tinha 27 commits exclusivos. Não é preciso mesclar as branches para preservar os pedidos.
- Duas issues abertas na paginação completa, zero fechadas, zero PRs no inventário, zero comentários, timelines vazias, zero dependências registradas em blocked_by, zero releases. A referência de governança [#20](https://github.com/Axiotrel/agents.md/issues/20) está encerrada, com seis comentários e entrega relatada na v0.1.19. O consumidor já possui os cenários e o gerador de portal correspondentes.
- Em dev, a fila local continha apenas governança. A TODO da primária (blob `aed456d3c2a62f69d28b4ef1eb9c578973fcf9d1`) contém exatamente dois blocos. Os registros 002/003 preservam seus bytes. O índice local de recusas está ausente. Não há candidato registrado para estas demandas.

| Origem | Situação e evidência | Contrato / código |
|---|---|---|
| main, TODO 1 | Acionável. O RCF §5.1 e o parser de request em src/ts/core.ts aceitam GET/POST. HEAD lógico exige extensão compatível. | 002 / 006 |
| main, TODO 2 | Parcial. v3 oferece predicado escalar, wildcard e navegação. A gramática não admite os novos operadores, e há vedação de projeção transformacional em v3. | 003 / 007 |
| [#1](https://github.com/Lexenora/DSLens/issues/1) | Acionável. Não há Cargo.toml ou fonte Rust versionada. As três funções públicas e os vetores v1/v2/v3 já são compartilháveis. Cargo/rustc/rustup não foram encontrados no PATH. | 004 / 008 |
| [#2](https://github.com/Lexenora/DSLens/issues/2) | Parcial. site/src, demo/offline, demo/shared, scripts/test e workflow tests.yml existem. O badge usa o workflow de main. Faltam evidências da execução visual integral, de integração com o portal por releases e das medições requisitadas. | 005 / 009 |

Os números curtos da tabela correspondem ao sufixo de FT-20261214NNN. Corpos de #1 e #2 foram capturados nas versões atualizadas em 2026-12-10T19:27:45Z e 2026-12-11T16:56:57Z respectivamente. O registrador oficial guarda cada original. Contexto e FTs são locais ao DSLens.

## Ordem e critérios de integração

1. Separar norma e código de cada frente. Transporte e seletor mudam contratos públicos distintos. A ABI, o portal e a suíte têm consumidores e critérios próprios. O mesmo catálogo de vetores cobre todos os runtimes, a CI e a demo. Planejar primeiro todos os contratos e validar sua compatibilidade.
2. Implementar após autorização os perfis incrementais de transporte e consulta nas famílias existentes. Exercer paridade v1–v3 antes de acoplar esses perfis à família Rust. Usar vetores compartilhados como contrato independente da linguagem. Proteger as fronteiras de HTTP, regex e FFI.
3. Integrar a nova família à matriz; validar artefatos por alvo em ambiente compatível. Ausência de rustc no ambiente atual é limitação de verificação. Ausência de releases reais exige ensaios de histórico em fixtures Git e futuro aceite de publicação autorizada.
4. Na frente #2, preparar dados e executor oficial, depois site, portal e demo. Reutilizar FT-20260810-003 para Demos e suas dependências de plugin/procedência. A interface de execução da suíte consome o mesmo executor e revisão. Reaproveitar hooks e geração documental já entregues pela governança. Publicação e release são atos posteriores com autorização própria.

## Verificações anteriores às mudanças

PowerShell aprovou 38 casos reportados; Python registrou divergência no E2E de loopback na sandbox e aprovou o mesmo teste fora dela (11 casos no contador do executor). O rastreador oficial parou em RCF.md:5 antes de qualquer edição. scripts/test/run.mjs:131 referencia npm-release.yml ausente. A memória anterior registra falhas no wrapper e no runner; sua repetição requer mudança causal ou evidência nova. As FTs antigas de FormulaKit continuam com suas precedências próprias. O job de leitura do LocalWorker é a097053d-34d9-4cf9-8120-55044039e356.

## Verificação do marco normativo

Base aprovada do produto em c55c35d, captura e conciliação em ffabea2. O índice conserva as cinco especializações anteriores e vincula quatro módulos adicionais em docs/rcf. O gerador oficial reconhece os nove módulos com config/documentation.json. Um único módulo por assunto permite ao leitor do transporte consultar 4.427 bytes sem carregar os 16.309 bytes das outras três especializações (tamanhos em UTF-8/LF). O crescimento corresponde a requisitos novos e a exemplos de aceitação. Os contratos de linguagem, distribuição e plugin vigentes conservam seus bytes.

| Demanda | Cobertura no RCF | Evidência exigida na fase de código |
|---|---|---|
| HEAD, blocos de escopo, transporte, backend, cliente, retorno, segurança e aceite | head.md, declaração e transporte, observação e segurança, exemplos | Verificar bytes/stream, status/headers inclusive em erro, sigilo, inferência e regressão GET/POST. |
| Consulta, blocos de comparação, direções, projeção, tipos, segurança e aceite | seletores-textuais.md, gramática, correspondência, cardinalidade e exemplos | Executar tabela lume, nomes/valores, negativos, ausência, repetição, limites, regex e três formatos nos vetores comuns. |
| #1, requisitos 1–5 e aceite | rust.md, semântica de CLI, ABI e bindings, matriz candidata, fallbacks e release | CLI e biblioteca por alvo efetivo, testes de consumidores e artefato de release autorizado. |
| #2, requisitos 1–7 e aceite | validacao-portal.md, suíte e dados, site, histórico, execução isolada, medição e hooks | Validar dados licenciados, paridade da suíte em CLI/CI/UI, latest e ZIP reais, navegador e custo 2G, publicação autorizada. |

O módulo oficial de rastreabilidade preparou 30 entradas pendentes (7 + 7 + 7 + 9). A verificação focada comparou IDs, hashes, linhas, marcadores e FT a cada unidade, preservou as 79 entradas anteriores e confirmou os cinco originais contra o commit de captura. O leitor oficial resolveu todos os links do RCF. Foram exercitados em memória o layout legado, o módulo órfão, o link quebrado e a exceção de diretório do DSLens.

O npm test atual passou pela verificação de consumidor e falhou ao procurar test/documentation-policy.test.js. Esse resultado substitui para a suíte a antiga hipótese de TSCONFIG_AUSENTE. O rastreador global continua apontando RCF.md:5 antes e depois. Esses resultados impedem afirmar aceite global do produto. Código, suíte visual completa, qualificação multiplataforma e efeitos remotos continuam pendentes.

## Continuidade autorizada em 19 de dezembro de 2026

Os pedidos desta conversa foram preservados em `.ia.rules/state/requests/FT-20261214001/` como adendo-01.md (SHA-256 0574546f9ae5c0788bc7b5ed5974077d30af17991a9261223f28b377907c9304) e adendo-02.md (SHA-256 0b687d74d06ee675bea683f3f7416b56437539ac2ffd72ff20bc8e8fd094b88f). O segundo explicita o uso obrigatório do LocalWorker. Não há índice de recusas. O inventário remoto continua com as duas issues abertas acima, sem mudança nas datas de atualização, e a mesma main. A fila operacional de dev registra HEAD e seletores. A autorização agora inclui as FTs pendentes do DSLens já normatizadas, os pushes dos incrementos seguros e as releases após validação.

1/4 HEAD passou nos perfis locais. O push da série até 7b1714b avançou dev de c55c35d e acionou Tests 50457948203. Qualificar o pacote e a CI antes do primeiro incremento. Antecipar de FT-20261214009 a correção dos bloqueios do executor necessários à qualificação, preservando os testes de produto e o núcleo gerenciado.

2/4 Concluir FT-20261214007, depois FT-20261214008 (#1). Na integração do DSLens com a API pública do FormulaKit, executar FT-20260810-002, FT-20260809-002 e FT-20260810-003 na ordem normativa, sem editar outra raiz. Convergir as evidências no portal e na validação FT-20261214009 (#2).

3/4 Para cada recurso completo e validado, confirmar versão vigente, pacote, tag, ZIP documental e release remota com incremento patch. O GitHub não listou releases e os dois manifestos indicam 0.0.1. Verificar o registro npm e a sucessão antes de publicar. Incrementos técnicos de um recurso incompleto não geram releases. Após o aceite integral, publicar e conferir o incremento minor final, incluindo convergência da primária e situação das issues.

4/4 Somente após esse marco final, acionar o chat “FormulaKit: Executar prompt com localworker”. Repassar a mesma condição de conclusão e publicação para a transição do FormulaKit ao sitemath. O sitemath encerra a sequência sem novo chat.

## Consolidação de 19 de dezembro de 2026

| Frente | Evidência em dev | Critério ainda aberto |
|---|---|---|
| TO-DO HEAD e seletores, FTs 006 e 007 | Itens operacionais marcados e integrados. A suíte passou em bc47c5d. | Conferir os incrementos publicados e sua sucessão. A regra de convergência continua permanente. |
| [Issue 1](https://github.com/Lexenora/DSLens/issues/1), FT 008 | Seis combinações de sistema e arquitetura de 64 bits passaram nas duas execuções da mesma revisão. Os limites de 32 bits e Android estão em docs/rust.md. | Release de teste pelo fluxo herdado e instalação dos downloads com clientes reais. |
| [Issue 2](https://github.com/Lexenora/DSLens/issues/2), FT 009 | Ensaio local, CI de push e disparo pelo operador em Chrome conferidos. O operador exibiu os dez perfis. | Conferir execução e apresentação pelo site publicado, anexos e histórico público. |
| Plugin e Demos | O mapa inclui o catálogo compartilhado. A consulta direta e a degradação do plugin estão cobertas. | A FT-20260810-002 depende de histórico verificável e âncora independente. Não habilitar a dependência opcional com dados não confiáveis. |

A consulta ao provedor confirmou as duas issues abertas, nenhuma tag ou release e npm em 0.0.1. main avançou de cbbf304 para eafcde1. A nova redação sobre YAML já consta em dev. Os três commits anteriores exclusivos de main tratam dos pedidos já consolidados na TO-DO. Preservar os históricos na convergência após o aceite global. Nenhum projeto seguinte foi iniciado.

## Revisão de 20/12/2026, adendo 03

Prazo solicitado até 13h54 de Brasília. O merge 7cac8fc integrou eafcde1 em dev com a mesma árvore de a4c72a2, aprovada em Tests 50568463029. O plano anterior adiava a entrega pública até a distribuição completa. O cenário de publicação de conteúdo prevê independência e o portal admite a primária quando ainda não há releases.

1. FT-20261220001, correção do despacho Pages da FT 009. O ambiente admite main e www, mas o workflow rejeita ambas, o cliente envia dev e a primária ainda não contém o workflow. Alinhar guarda e transportes com main, preservar disparo manual e permissões. Aceitar o despacho após testes dos transportes, contrato do workflow e ensaio do site. Convergir sem reescrever histórico. Despachar uma vez, conferir a revisão e a entrega de Home, documentação e demos sob a FT 009.
2. Tratar o montador de release do consumidor e os anexos da FT 008 separadamente. A publicação npm tem autenticação própria no GitHub. Não exigir sessão npm local para GitHub Release ou Pages. Revalidar o histórico do portal após a primeira release.
3. Agrupar trabalho do LocalWorker por entrega verificável. Retomar pelo evento, revisar o resultado uma vez e registrar Q8S com recibo. Usar testes focados antes da CI e aproveitar matrizes da mesma árvore. Não executar outra matriz para cada registro de evidência. Preservar os critérios de aceite público e a separação de projetos.
4. [FT-20261220002](FT-20261220002.md) e [FT-20261220003](FT-20261220003.md) corrigem o contrato e a aplicação do vínculo GitHub–npm no canal posterior à release. A capacidade opcional de registro prévio do núcleo está desativada.

O [adendo 04](../../requests/FT-20261214001/adendo-04.md) reafirma a aplicação direta dos cenários e gatilhos existentes. A atualização de conteúdo segue o comando publish. A preparação da versão de software permanece vinculada à correção do montador descrita na [FT 009](FT-20261214009.md).

O [adendo 05](../../requests/FT-20261214001/adendo-05.md) autoriza a [correção local do montador](FT-20261220004.md) sem alteração do RCF ou da Norma. Retomar no ponto de integração de c83d8ce com as evidências de 153d8ba.

## Fechamento de 20/12/2026

A v0.0.7 entregou o escopo da issue 2. A [FT 009](FT-20261214009.md) registra o aceite e a rota da v0.1.0. Concluir pelo gatilho de release, confirmar os artefatos e a issue e atualizar Pages. Acompanhar o registro npm após a publicação. A ausência de procedência do provedor opcional restringe a transformação positiva à FT-20260810-002 e preserva o uso independente do DSLens.

Complementos do usuário no chat do DSLens em 20/12/2026, incorporados nas FTs 20261214005 e 20261214009 conforme distribuição e validação do portal. O [adendo 06](../../requests/FT-20261214001/adendo-06.md) (SHA-256 97d4c5dec2530c415e98bce897532068cd22907bd1f1b3877b541bd72a7e8aba) separa os canais. O [adendo 07](../../requests/FT-20261214001/adendo-07.md) (SHA-256 485cb6de0a29c845a0b742a171f46b8323a0f1172c260075674925facf3379c3) acrescenta o guia por linguagem e a consulta por URL. Entregar o recurso com a v0.0.8 e conferir Pages antes de concluir pela v0.1.0.
