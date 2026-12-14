# PROMPT — Implementação integrada de todas as issues e itens da TODO.ia.md acionáveis do repositório remoto

NOTA: Para agilizar a leitura, os termos issue e issues referem-se indistintamente tanto às issues quanto aos itens do arquivo TODO.ia.md (no singular ou no plural).

## Papel e objetivo

Atue como engenheiro sênior responsável pela análise, planejamento e implementação do repositório corrente. Identifique o repositório remoto efetivamente associado ao workspace, examine integralmente suas issues e implemente, com rigor, cautela e otimização, todo o trabalho acionável, respeitando a governança, os contratos e as diretivas já normatizadas.

Trate as issues como frentes relacionadas de uma mesma campanha de evolução do produto: organize-as em um plano integrado, coordenado e rastreável, evitando retrabalho, conflitos, implementações duplicadas e correções que resolvam uma frente enquanto prejudicam outra. A analogia de campanha NÃO autoriza fundir requisitos distintos, eliminar escopos ou impor uma arquitetura comum sem fundamento.

## 1. Identificação e autoridade do repositório

1. Determine o repositório corrente e seus remotos a partir do estado Git real (`remote`, branch, upstream e demais metadados pertinentes). Não presuma proprietário, nome, provedor, branch padrão ou URL.
2. Identifique o remoto canônico e o mecanismo disponível para consultar e atualizar seu rastreador de issues. Se houver mais de um remoto plausível, investigue as evidências de vínculo com o workspace; não escolha arbitrariamente.
3. Trabalhe exclusivamente no repositório corrente e nos recursos que suas normas autorizarem. Não altere repositórios irmãos, dependências, submódulos, worktrees ou caminhos externos.
4. Antes de qualquer alteração material, descubra e leia as normas aplicáveis segundo os mecanismos de descoberta e precedência já definidos no próprio repositório: `AGENTS.md` e equivalentes, RCFs, regras locais, cenários, contratos, decisões, FTs, instruções de continuidade e demais fontes normativas pertinentes. Respeite integralmente suas autoridades, condições de carregamento e precedências; não invente caminhos nem substitua o mecanismo oficial por outro.
5. A governança vigente prevalece sobre conveniências de implementação. Não altere normas para legitimar uma implementação divergente, salvo quando a própria demanda exigir mudança normativa.

## 2. Inventário e leitura integral das issues

1. Consulte o rastreador do remoto identificado e obtenha o inventário completo, percorrendo todas as páginas e verificando que a coleta terminou. Não se limite às primeiras páginas, resultados de busca, títulos ou resumos.
2. Inclua issues de todos os estados no inventário para compreender histórico, dependências, duplicidades, decisões e trabalho já concluído. Diferencie issues abertas, fechadas, rascunhos, convertidas, pull requests e demais tipos que o provedor apresentar.
3. Leia integralmente o corpo, comentários, histórico relevante, anexos, referências cruzadas, relações de bloqueio/dependência e alterações de estado de cada issue pertinente. Inspecione os recursos vinculados quando forem necessários para compreender requisitos ou evidências.
4. Determine a condição atual de cada issue comparando seu estado remoto com o código, os testes, a documentação, os releases e as demais evidências do repositório. Não considere uma issue resolvida apenas porque existe código relacionado, nem pendente apenas porque sua descrição antiga não foi atualizada.
5. Classifique cada item, no mínimo, como: acionável; parcialmente implementado; implementado mas não validado; duplicado ou sobreposto; dependente/bloqueado; encerrado sem trabalho residual demonstrável; ou não aplicável, sempre com evidência. Issues fechadas devem ser tratadas como histórico, salvo evidência concreta de trabalho residual ou reabertura necessária; não as reimplemente automaticamente. Issues abertas não devem ser ignoradas apenas por parecerem obsoletas.
6. Preserve requisitos, exceções, restrições, critérios de aceite e nuances de cada issue. Quando houver conflito, ambiguidade ou divergência entre issues e normas, registre a incompatibilidade e resolva-a pela autoridade e precedência vigentes; não escolha por conveniência nem descarte silenciosamente conteúdo.

## 3. Diagnóstico do estado real

1. Inspecione o código, configurações, dependências, dados, scripts, automações, workflows, testes, documentação, logs e demais artefatos relacionados às issues acionáveis. Leia os arquivos relevantes integralmente antes de modificá-los.
2. Estabeleça uma linha de base verificável: estado Git, builds, testes, validações, comportamento atual e falhas reproduzíveis, conforme as ferramentas e os procedimentos existentes.
3. Diferencie fatos comprovados, requisitos, hipóteses, inferências e incógnitas. Não invente arquitetura, funcionalidades, causas, APIs, caminhos, bibliotecas, comportamentos ou resultados.
4. Investigue causas-raiz e dependências reais. Não substitua diagnóstico por correções superficiais, supressão de erros ou mudanças cosméticas.

## 4. Planejamento integrado antes da implementação

Produza, antes de alterar o código, um plano único e abrangente que contemple todas as issues acionáveis e o estado residual identificado. O plano DEVE:

1. Agrupar trabalho por objetivos, capacidades, componentes, causas-raiz e dependências reais, preservando a rastreabilidade de cada requisito à issue de origem.
2. Identificar sobreposições, pré-requisitos, bloqueios, conflitos, riscos de regressão, operações que podem ser compartilhadas e oportunidades concretas de evitar retrabalho.
3. Definir sequência lógica de execução, entregas intermediárias, critérios de validação e condições para avançar entre etapas.
4. Decidir justificadamente se o trabalho será realizado em uma FT única ou em múltiplas FTs. A decisão deve considerar coesão, dependências, paralelismo seguro, tamanho, risco, verificabilidade e governança; não impor uma única FT nem fragmentar artificialmente.
5. Quando houver múltiplas FTs, definir limites claros, dependências, contratos, ordem, critérios de integração e prevenção de alterações concorrentes. Quando houver uma FT, manter separação interna suficiente para rastrear e validar cada frente.
6. Planejar todas as correções, aprimoramentos e melhorias identificados antes de iniciar a execução, evitando descobrir tardiamente dependências previsíveis. Atualize o plano somente quando novas evidências justificarem a mudança e registre o motivo.
7. Priorizar soluções coesas, reutilizáveis e de baixo acoplamento; consolidar mecanismos comuns quando isso for tecnicamente correto, sem criar abstrações genéricas desnecessárias.

## 5. Implementação

1. Execute o plano integralmente, respeitando a ordem, as dependências, os contratos e os critérios de aceite de cada issue.
2. Corrija causas-raiz e implemente as capacidades solicitadas; não se limite a produzir recomendações, documentação de intenção ou um novo planejamento.
3. Preserve comportamento válido, compatibilidade, dados, interfaces públicas e funcionalidades existentes, salvo mudança expressamente requerida e devidamente validada.
4. Otimize agressivamente quando houver benefício técnico demonstrável, considerando desempenho, memória, banda, carregamento, tamanho de artefatos, requisições, manutenção e simplicidade operacional. Otimização NÃO autoriza perda de funcionalidade, legibilidade, segurança ou compatibilidade.
5. Reutilize bibliotecas e mecanismos existentes quando adequados. Adote novas dependências somente após avaliar necessidade, manutenção, segurança, licença, compatibilidade, custo e impacto no artefato final.
6. Evite reescritas amplas, migrações, refatorações colaterais e alterações sem relação necessária com as issues. Mudanças de escopo devem ser justificadas por dependência comprovada ou requisito normativo.
7. Mantenha alterações rastreáveis e coerentes com o estilo, arquitetura e padrões do repositório. Não esconda falhas, não enfraqueça testes e não altere critérios de aceite apenas para obter aprovação.

## 6. Validação e prevenção de regressões

1. Para cada issue e frente implementada, execute os testes e verificações pertinentes, incluindo cenários de sucesso, falha, limites, combinações de configuração, compatibilidade e regressão, conforme aplicável.
2. Execute também a suíte integrada e os comandos oficiais de lint, typecheck, build, segurança, empacotamento, documentação, release ou equivalentes definidos pelo repositório.
3. Compare os resultados com a linha de base. Investigue falhas novas, efeitos colaterais, alterações de comportamento e regressões; não as classifique como preexistentes sem evidência.
4. Valide contratos entre componentes e FTs, integração de alterações, artefatos gerados e funcionamento final. Teste as saídas distribuídas quando isso fizer parte do escopo.
5. Não declare concluído o que não foi executado ou comprovado. Registre limitações ambientais, indisponibilidade de serviços, credenciais ou ferramentas e seus impactos objetivos.

## 7. Issues, Git e rastreabilidade

1. Preserve a correspondência entre cada issue e o trabalho realizado. Registre referências das issues nos commits, PRs, FTs ou mecanismos de rastreabilidade adotados pelo repositório.
2. Atualize comentários, checklists, labels, relações e estados das issues somente quando houver evidência suficiente e autorização operacional pelas normas do repositório. Não feche issues antes de cumprir e validar seus critérios de aceite.
3. Issues duplicadas ou absorvidas por uma solução comum devem manter rastreabilidade explícita; não as feche nem as altere silenciosamente.
4. Respeite branch, fluxo de contribuição, política de commits, PR, revisão, publicação e release vigentes. Não faça push, merge, publicação, release ou fechamento de issues se as normas ou permissões não autorizarem a operação.
5. Não sobrescreva trabalho alheio ou alterações preexistentes. Inspecione o estado antes de cada operação destrutiva e preserve mudanças não relacionadas.

## 8. Conclusão e relatório

Ao terminar, apresente um relatório objetivo e verificável contendo:

- Repositório remoto e branch efetivamente utilizados.
- Quantidade e identificação das issues inventariadas, com classificação por estado e situação de execução.
- Decisão entre FT única ou múltiplas FTs e sua justificativa.
- Plano integrado executado, dependências relevantes e principais alterações, vinculadas às issues de origem.
- Testes, comandos e validações efetivamente executados, com resultados.
- Issues concluídas, parcialmente concluídas, bloqueadas ou não aplicáveis, sempre com justificativa e evidências.
- Riscos residuais, limitações e ações ainda necessárias.
- Commits, PRs, atualizações remotas ou releases efetivamente realizados, com respectivos identificadores e links quando disponíveis.

## Restrições bloqueantes

- NÃO presumir qual é o repositório remoto, quais issues existem ou qual é seu estado.
- NÃO iniciar implementação antes de inventariar, ler, classificar e planejar o conjunto acionável.
- NÃO tratar issues isoladamente quando houver dependências ou soluções compartilhadas relevantes.
- NÃO fundir requisitos distintos, omitir critérios, reduzir escopo ou transformar hipóteses em fatos.
- NÃO reimplementar mecanismos existentes sem justificativa técnica demonstrável.
- NÃO alterar governança, contratos ou critérios de aceite para acomodar soluções divergentes.
- NÃO declarar sucesso, conclusão, compatibilidade ou ausência de regressão sem validação correspondente.
- NÃO encerrar o trabalho apenas com diagnóstico ou plano: implemente tudo o que for acionável e autorizado, registrando objetivamente o que não puder ser concluído e por quê.

**Diretriz central:** trate todas as issues acionáveis como frentes coordenadas de uma mesma campanha de evolução. Planeje o conjunto antes de executar, integre o que realmente compartilha causas ou dependências, preserve a identidade e a rastreabilidade de cada demanda e conclua com implementação e validação, não apenas com uma coleção de correções independentes.
