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
