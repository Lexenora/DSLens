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
