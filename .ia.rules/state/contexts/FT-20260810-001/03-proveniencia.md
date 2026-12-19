# Subcontexto 03 — procedência e confiança

- identidade: `CTX-FT-20260810-001-03`
- ordem: `3/5`
- fase: `implementacao_codigo`
- FT: `FT-20260810-002`
- estado: `em_andamento`
- autorização: FT-20261214001, adendo 02, para continuidade do DSLens nesta raiz.
- escopo atual: transporte HTTPS com limites, comparação conservadora das cópias e testes negativos. Em 2026-12-19, a consulta a `provenance/keys/v1.json` em `main` retornou 404. Sem schema concreto e âncora independente, não há aceite, cache confiado ou execução.
- objetivo: validar separadamente descoberta, autenticidade do histórico, continuidade da confiança, autenticidade do release e integridade do artefato.
- dependências: FT-20260810-001 concluída; autorização pós-norma; material público FormulaKit disponível; trust anchor independente configurada para validação positiva.
- restrições: HTTPS+timeout; cache apenas validado; append-only; rotação/coassinatura/recuperação; revogação/vigência; anti-downgrade; nenhuma chave privada/credencial.
- entregáveis: schemas, canonicalização, verificadores, adaptadores de fonte, cache público mínimo, estado monotônico, diagnósticos e testes.
- validações: histórico/schema/assinatura/keyId/rotação/revogação/vigência; manifesto+hash; downgrade; fontes alternativas/divergência; cache; ausência de anchor.
- aceite: nenhum export FormulaKit é aceito ou executado antes de confiança, assinatura e hash válidos; infraestrutura permanece não confiante enquanto a anchor não existir.

## Descoberta em 19 de dezembro de 2026

O job 60162ef0-950e-4e38-948b-bd8078670ba8 integrou o transporte interno e os testes. A revisão confirmou 16 hashes e detectou que o iterador de uma única fonte podia produzir zero ou nove consultas. Q8S 8/10. A correção 5740655c-e181-439e-9210-5fccf474e643 preservou a unidade e passou a capturar apenas valores de índices próprios, sem acionar getters ou iteradores. Ambos os casos agora produzem exatamente uma consulta ao endereço configurado.

O Git determinístico conferiu nas duas revisões. Após a correção, conferidos 18 hashes, patch reverso e cinco derivados reproduzíveis. Passaram 97 verificações de descoberta, inclusive cinco cancelamentos, 16 consultas simultâneas com oito fontes e os limites de 1 MiB e 1 MiB mais um byte. A suíte local passou em 23 etapas com Chrome, inclusive lista de outro contexto DOM. A instalação offline do pacote de 111 arquivos passou nos perfis Node, browser e worker. Q8S 10/10 para a correção.

O prazo é compartilhado entre até oito fontes e limitado a 60 segundos. Divergência de bytes impede prosseguir até a definição da canonicalização. O diagnóstico de descoberta não contém o corpo, não concede confiança e não habilita cache ou execução. Os testes usam transporte simulado. O aceite positivo continua condicionado ao material externo. A próxima unidade independente é a análise sintática do pipeline da FT-20260809-002.
