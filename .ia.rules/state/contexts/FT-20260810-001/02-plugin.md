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
