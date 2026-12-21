# FT-20261220007 — Compatibilidade da CI com a governança

Solicitação do responsável pelo DSLens via Codex em 20/12/2026. Fontes em `../../requests/FT-20261220007/` com SHA-256 em UTF-8 LF para os textos.

| Fonte | SHA-256 |
| --- | --- |
| request.md | 4b5db69ac00142e12bb1d48965edc54608499380b46aa07ba7836bb54febf812 |
| tests-211.png | d858c98e1fd900f2a970de1017c9662e9126f11835d04bce73ae45a7320a14f8 |
| adendo-01.md | bb288c459f46b60368a5e52a019f96180fbcf1163f1985236b01e8205d677ca1 |
| adendo-02.md | 0ad53a4d9533a2c36ee66cc360e0442328ca3a5bc66bb7325f3931afd5f6cb57 |
| adendo-03.md | e8098e837a6277e916d41eb50cb815d024fc8329cda2f67922cb297b03398651 |

Em dev, os quatro jobs Node/Python de [Tests #211](https://github.com/Lexenora/DSLens/actions/runs/50684936849) falharam em agent:verify após 367e38b. Reprodução em Node 22.21.0. A troca isolada do alias em memória também revelou rejeição do workflow. A montagem do consumidor segue a FT-20261220004, docs/rcf/distribution.md §5 e a [lacuna 23](https://github.com/Axiotrel/agents.md/issues/23).

1. Reverter exclusivamente 367e38b conforme adendo 01. Conferir a projeção com c65bea3, validar localmente e acompanhar os dez jobs em dev.
2. Reaplicar a atualização conforme adendo 02 e compatibilizar as rotas de release. Preservar o gatilho, o pacote, os hooks, os ativos nativos, a retomada e as verificações. Sem publicar versão ou alterar main.
3. Validar o verificador, os testes, o pacote instalado e a matriz no GitHub. Registrar a revisão de cada etapa e riscos restantes.

## 1/3 — Reversão validada em 20/12/2026

O commit e4478e2 reverteu os 21 arquivos de 367e38b. A comparação com c65bea3 mostra somente o registro desta FT e as exceções de versionamento. A [execução #212](https://github.com/Lexenora/DSLens/actions/runs/50701470897) aprovou os dez jobs. Cada combinação Node/Python passou em 73 etapas. O pacote de 183 arquivos apresentou o mesmo SHA-512 nos quatro jobs e na máquina JEAN-DESKTOP.

Node 22.21.0 local passou em agent:verify, nos testes dos hooks e da montagem, no ensaio sem publicação de 0.1.2, nas 70 etapas de npm test e em npm run npm:verify. O sandbox impediu tests-operator com EACCES. A execução autorizada fora dele passou sem alteração do teste.

## 2/3 — Compatibilidade pendente

Após a aprovação, o ensaio oficial de update:agents ainda selecionou a v0.1.23 com os mesmos 21 arquivos. O lock local ignorado pelo Git registra a última atualização v0.1.23. A versão instalada e validada é a v0.1.22. O atualizador normal inclui commit e push.

Na v0.1.23, shared-lifecycle exige delegação integral e comprovação da cadeia no YAML. A rota comum em release-publish prepara e envia apenas os manifestos npm da raiz antes de validar a montagem. O DSLens precisa projetar também Rust, bindings e plugin. Em repo-tools, releaseLocal chama buildDist e syncActiveRuntime, que exigem a fonte da Norma. release-trigger-policy exige o ZIP da Norma. Os hooks prepare e verify não substituem essa montagem. Aguardar suporte oficial ao consumidor na origem, revalidar o plano antes do primeiro envio e repetir o aceite da etapa 3 sem alterar as proteções.

### Revisão do diagnóstico em 20/12/2026

O LocalWorker f7d273f9 recebeu somente a análise da rota. Leu consumer.mjs e release-publish.js. Após 706,749 s, o passo 29 bloqueou context_recall por quatro ações consecutivas sem progresso. O resultado WORKER_INCOMPLETE não trouxe parecer nem demonstrou falha de infraestrutura. A revisão Q8S 1 registrou 2/10 pelo trabalho pertinente sem comparação ou proposta entregue. A árvore limpa em dev no recibo coincidiu com a conferência em 6a1878f. O job foi preservado sem reinício.

A reprodução em 367e38b e os logs da CI permanecem como evidências independentes. O novo ensaio ainda selecionou a v0.1.23. Retomar com uma versão que resolva a lacuna 23. Primeiro conferir o preparo e a retomada do consumidor sem envio. Depois validar o YAML e os anexos, aplicar a atualização oficial em dev e conferir a matriz completa. A compactação nativa N7C não está disponível neste cliente.

### Retomada em 21/12/2026

O adendo 03 autoriza atualizar o DSLens e verificar os dez jobs. A [issue 23](https://github.com/Axiotrel/governance/issues/23) foi encerrada na v0.1.24. O ensaio selecionou essa versão. A montagem local do perfil consumidor já dispensa o ZIP da Norma, mas a conferência remota exige que todos os anexos existam antes do gatilho. No DSLens, a matriz de seis alvos produz os anexos nativos para o SHA do próprio gatilho.

O projeto de origem recebeu em conversa própria a verificação do contrato de versões vinculadas, montagem, qualificação remota e retomada. Somente uma mudança efetiva do produto na origem autoriza ali um incremento de patch, publicação e distribuição das solicitações de atualização. Aqui, preservar a FT-20261220004 até comprovar equivalência. Integrar a versão compatível pelo atualizador oficial, validar a rota sem publicação do DSLens e conferir o SHA da execução em dev.

Após o marco 8b27d34 da origem, o responsável autorizou todas as fases restantes e o encaminhamento sem nova pausa. A autorização foi entregue na conversa da origem. A [matriz de referência](https://github.com/Lexenora/DSLens/actions/runs/50729052336) passou nos dez jobs em e246e8e com a v0.1.22. A conferência da v0.1.1 do DSLens encontrou 17 arquivos locais com hashes publicados idênticos e 28 anexos da CI.

Integrar o contrato de montagem diferida em três partes. Projetar os 27 caminhos de versão em memória e conferir os hashes contra a geração real. Vincular a montagem local, os 28 artefatos nativos e o publicador retomável ao orquestrador. Verificar o ensaio sem efeitos, rejeições, instalação npm, atualização idempotente e a nova matriz em dev.

## 3/3 — Integração e validação em 21/12/2026

A origem corrigiu o produto em 36a6f8f e publicou a [v0.1.25](https://github.com/Axiotrel/governance/releases/tag/v0.1.25) em f90a9d6 após 35 suítes. Os dez projetos consumidores receberam despachos distintos. A segunda conversa do DSLens conferiu a instalação em leitura.

Em c400f14, o comando de release passou a delegar ao orquestrador oficial. A extensão projeta as versões, monta os arquivos do produto e qualifica os anexos nativos do gatilho. O ensaio de montagem em cache produziu 15 arquivos. O atualizador aplicou a versão em b22a7bc preservando a declaração local. O verificador reconheceu o perfil consumidor. A consulta subsequente confirmou ausência de alterações normativas.

O ensaio de 0.1.2 em árvore limpa reconheceu 27 caminhos versionados, 15 entradas locais e 28 anexos de CI. Notas e documentação completam os 45 anexos. O teste de regressão confere a preservação da declaração no próximo upgrade, a propagação de falha pelo hook e a rejeição de recibos com versão, revisão, conteúdo ou prova divergentes.

A [execução #215](https://github.com/Lexenora/DSLens/actions/runs/50732797760) aprovou quatro combinações Node/Python com instalação npm e seis alvos Rust. Localmente passaram 70 etapas e a instalação offline de 183 arquivos com tipos, Node, navegador e worker. A validação humana permanece pendente. A publicação real de uma versão futura do DSLens e a troca OIDC no registro ficaram fora deste ensaio.
