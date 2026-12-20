# FT-20261220005 — Qualificação do DSLens 0.1.1

Solicitação do usuário no Codex em 20/12/2026, [original](../../requests/FT-20261220005/request.md) com SHA-256 63de94abfc5b8c40991922bf701e24318eebfb1ab705ace9019bf6143ef66e15. Triagem sem acervo de recusas. Base dev 49a081b, v0.1.0. O incremento explícito substitui a previsão anterior de minor, já atendida. Sem alteração normativa. Preservar contratos, perfis, critérios, versões anteriores e a separação do npm pendente na FT-20261220003.

## Plano técnico

1. Em andamento, antes da integração. Mapear lacunas com Localworker (c15aac83-14aa-405b-a63e-b6301217e40f), ampliar a suíte local e reproduzir e corrigir desvios dos contratos de RCF.md §§5–7 e 14 e docs/rcf/seletores-textuais.md. Cobrir cálculos, limites, erros, segurança, recuperação e compatibilidade sem IA paga.
2. Após os casos focados, executar a suíte, integrações, CI, montagem e validação da distribuição e do portal conforme docs/rcf/distribution.md e validacao-portal.md. Separar serviços externos das provas determinísticas. Bloquear a entrega diante de falha do produto.
3. Somente após aprovação técnica, acionar release 0.1.1 e Pages pelo fluxo oficial, verificar tag, anexos, convergência, site, demo e documentos. Registrar resultados reais e impedimentos por canal. Sem reenvio de versões antigas, alteração de credenciais ou nova delegação entre projetos.

## Regressões e validação local em 20/12/2026

O catálogo selectors-v4-occurrences.json reproduziu em JS, Python e PowerShell a sequência [1,2], [1,2], 2, 2, 0. Pelo RCF §§5.1 e 5.1.3, os resultados corretos são [1], [1,2], 1, null, null. Cada lista fornece sua primeira correspondência no filtro legado. O seletor estrutural continua devolvendo ambas. As duas formas contam para o máximo de 32. Os mesmos cinco vetores entram na suíte Rust. Em selectors-v4.mjs, 168 comparações de resultados numéricos, 33 distribuições de filtros, 66 excessos, diagnósticos sanitizados e leitura protegida exercitam as APIs normal e minificada. O teste direto da fonte e browser-min.mjs passaram.

O primeiro build excedeu o teto em 78 bytes. Com um único tratamento dos filtros no parser TS, o pacote global completo passou de 65.619 a 65.372 bytes, teto 65.673. O núcleo ESM minificado mede 12.217 bytes. Manifests:validate passou sem ajuste de teto. WEB-BROWSER e WEB-STATIC aplicáveis por distribution.md e validacao-portal.md. WEB-EDITORIAL dispensado para site técnico.

A sandbox bloqueou o operador (EACCES), o POST Python e quatro casos de HTTP Rust. Com acesso local, os testes Python e os três comandos cargo test --locked passaram no Windows x64 com rustc 1.100.1 offline entre 14h39min10s e 14h39min29s de Brasília. Foram 23 testes da biblioteca, 28 no perfil http e 2 do adaptador process, com sobreposição de perfis. O teste externo isolado de real-api.mjs passou em HEAD e GET para api.github.com. A consulta npm whoami recebeu E401 e a versão pública consultada era 0.0.1.

A suíte npm test em Node 22.21.0, Python 3.14, PowerShell 7 e Chrome, CI=true e DSLENS_FRAMEWORKS=1, passou nas 73 etapas, código 0, das 14h37min21s às 14h40min58s. Execução a960672d-98c1-465f-b741-5aa18724cac7 sobre cdad926 com as alterações de 2c534ce. Inclui os testes do operador, transportes, clientes, ZIP, portal, integridade e demonstrações. A validação de distribuição e a matriz remota da revisão versionada permanecem obrigatórias antes da tag.
