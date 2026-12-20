# FT-20261220005 — Qualificação do DSLens 0.1.1

O [adendo 01](../../requests/FT-20261220005/adendo-01.md) é tratado na [FT-20261220006](FT-20261220006.md), com preservação da release publicada.

Solicitação do usuário no Codex em 20/12/2026, [original](../../requests/FT-20261220005/request.md) com SHA-256 63de94abfc5b8c40991922bf701e24318eebfb1ab705ace9019bf6143ef66e15. Triagem sem acervo de recusas. Base dev 49a081b, v0.1.0. O incremento explícito substitui a previsão anterior de minor, já atendida. Sem alteração normativa. Preservar contratos, perfis, critérios, versões anteriores e a separação do npm pendente na FT-20261220003.

## Plano técnico

1. Antes da integração, despachar a análise de lacunas ao Localworker (c15aac83-14aa-405b-a63e-b6301217e40f), ampliar a suíte local e reproduzir e corrigir desvios dos contratos de RCF.md §§5–7 e 14 e docs/rcf/seletores-textuais.md. Cobrir cálculos, limites, erros, segurança, recuperação e compatibilidade sem IA paga.
2. Após os casos focados, executar a suíte, integrações, CI, montagem e validação da distribuição e do portal conforme docs/rcf/distribution.md e validacao-portal.md. Separar serviços externos das provas determinísticas. Bloquear a entrega diante de falha do produto.
3. Somente após aprovação técnica, acionar release 0.1.1 e Pages pelo fluxo oficial, verificar tag, anexos, convergência, site, demo e documentos. Registrar resultados reais e impedimentos por canal. Sem reenvio de versões antigas, alteração de credenciais ou nova delegação entre projetos.

## Regressões e validação local em 20/12/2026

O catálogo selectors-v4-occurrences.json reproduziu em JS, Python e PowerShell a sequência [1,2], [1,2], 2, 2, 0. Pelo RCF §§5.1 e 5.1.3, os resultados corretos são [1], [1,2], 1, null, null. Cada lista fornece sua primeira correspondência no filtro legado. O seletor estrutural continua devolvendo ambas. As duas formas contam para o máximo de 32. Os mesmos cinco vetores entram na suíte Rust. Em selectors-v4.mjs, 168 comparações de resultados numéricos, 33 distribuições de filtros, 66 excessos, diagnósticos sanitizados e leitura protegida exercitam as APIs normal e minificada. O teste direto da fonte e browser-min.mjs passaram.

O primeiro build excedeu o teto em 78 bytes. Com um único tratamento dos filtros no parser TS, o pacote global completo passou de 65.619 a 65.372 bytes, teto 65.673. O núcleo ESM minificado mede 12.217 bytes. Manifests:validate passou sem ajuste de teto. WEB-BROWSER e WEB-STATIC aplicáveis por distribution.md e validacao-portal.md. WEB-EDITORIAL dispensado para site técnico.

A sandbox bloqueou o operador (EACCES), o POST Python e quatro casos de HTTP Rust. Com acesso local, os testes Python e os três comandos cargo test --locked passaram no Windows x64 com rustc 1.100.1 offline entre 14h39min10s e 14h39min29s de Brasília. Foram 23 testes da biblioteca, 28 no perfil http e 2 do adaptador process, com sobreposição de perfis. O teste externo isolado de real-api.mjs passou em HEAD e GET para api.github.com. A consulta npm whoami recebeu E401 e a versão pública consultada era 0.0.1.

A suíte npm test em Node 22.21.0, Python 3.14, PowerShell 7 e Chrome, CI=true e DSLENS_FRAMEWORKS=1, passou nas 73 etapas, código 0, das 14h37min21s às 14h40min58s. Execução a960672d-98c1-465f-b741-5aa18724cac7 sobre cdad926 com as alterações de 2c534ce. Inclui os testes do operador, transportes, clientes, ZIP, portal, integridade e demonstrações. A validação de distribuição e a matriz remota da revisão versionada permanecem obrigatórias antes da tag.

## Release e publicação verificadas

A preparação oficial de 0.1.1 em 3833acb gerou os artefatos de 034b4a8. A tag [v0.1.1](https://github.com/Lexenora/DSLens/releases/tag/v0.1.1) aponta para 55b4f156c1be3342f0b51311a7d8f23486fc7c6e. O comando npm run release:test nessa revisão limpa passou em 73 etapas e na instalação offline do pacote com 183 arquivos em Node, browser, worker e TypeScript. Execução 87f2bb9f-d8ce-4e8c-ae32-af5e081fbec2, 14h43min49s a 14h47min32s de Brasília, código 0. O SHA-512 coincidiu com o arquivo da entrega. Windows PowerShell 5.1 também passou em test-powershell.ps1 e head-http-powershell.mjs --windows-powershell.

A [matriz](https://github.com/Lexenora/DSLens/actions/runs/50658684409) passou nos dez perfis. A [release](https://github.com/Lexenora/DSLens/actions/runs/50658684486) publicou a versão como latest, ID 490262355. O fluxo sincronizou dev e main em 3c6acec. Conferidos estado, tamanho e SHA-256 dos 45 downloads, os 17 arquivos locais e a matriz de 28 arquivos nativos para seis alvos. O pacote jeancarloem-dslens-0.1.1.tgz tem SHA-256 585c2716a4d42bfb90611c78c6d8e876a00738ffb01291bad2038de60e1d5cf9. O ZIP documental tem 48 entradas e SHA-256 8963b94b276c49a59c68372914d82fdd925d1941bbc7165b701894fa2300cdfb.

Na instalação Windows x64 a partir dos downloads, passaram dois exemplos, 182 processos, 728 chamadas à DLL, Python e Node nos dois modos com seis POSTs e dois timeouts por cliente, C11 e C++17 na biblioteca e no adaptador de processos. As outras cinco plataformas executaram na CI.

O ensaio de npm run publish -- --dry-run passou. O [Pages](https://github.com/Lexenora/DSLens/actions/runs/50659679167) confirmou PAGES_ENTREGA_OK para 236 URLs em 3c6aceca4fe1fd13d7c973a1ebdddef1ad844835. Conferidos [site](https://dslens.jcem.pro/), [demo](https://dslens.jcem.pro/demos/json.html) e [portal](https://dslens.jcem.pro/docs/index.html). O plugin público informa 0.1.1. O portal abre em v0.1.1 com cinco estados distintos e revisão 55b4f15. A demo retornou Ana, recusou 33 filtros legados e em seguida retornou 3 na contagem dos usuários com nome.

A consulta pós-publicação ao npm retornou apenas 0.0.1. O envio ao registro não foi executado, conforme a condição de autenticação da FT-20261220003. Para instalar 0.1.1, usar o tarball da release. O Localworker aceitou o pedido de análise independente em modo de leitura e ainda indicava QUEUED às 14h55. Nenhum parecer do job integra os resultados acima. Na retomada, conferir o resultado antes de decidir sobre achados adicionais, sem repetir publicação.
