# FT-20261220007 — Compatibilidade da CI com a governança

Solicitação do responsável pelo DSLens via Codex em 20/12/2026. Fontes em `../../requests/FT-20261220007/` com SHA-256 em UTF-8 LF para os textos.

| Fonte | SHA-256 |
| --- | --- |
| request.md | 4b5db69ac00142e12bb1d48965edc54608499380b46aa07ba7836bb54febf812 |
| tests-211.png | d858c98e1fd900f2a970de1017c9662e9126f11835d04bce73ae45a7320a14f8 |
| adendo-01.md | bb288c459f46b60368a5e52a019f96180fbcf1163f1985236b01e8205d677ca1 |
| adendo-02.md | 0ad53a4d9533a2c36ee66cc360e0442328ca3a5bc66bb7325f3931afd5f6cb57 |

Em dev, os quatro jobs Node/Python de [Tests #211](https://github.com/Lexenora/DSLens/actions/runs/50684936849) falharam em agent:verify após 367e38b. Reprodução em Node 22.21.0. A troca isolada do alias em memória também revelou rejeição do workflow. A montagem do consumidor segue a FT-20261220004, docs/rcf/distribution.md §5 e a [lacuna 23](https://github.com/Axiotrel/agents.md/issues/23).

1. Reverter exclusivamente 367e38b conforme adendo 01. Conferir a projeção com c65bea3, validar localmente e acompanhar os dez jobs em dev.
2. Reaplicar a atualização conforme adendo 02 e compatibilizar as rotas de release. Preservar o gatilho, o pacote, os hooks, os ativos nativos, a retomada e as verificações. Sem publicar versão ou alterar main.
3. Validar o verificador, os testes, o pacote instalado e a matriz no GitHub. Registrar a revisão de cada etapa e riscos restantes.
