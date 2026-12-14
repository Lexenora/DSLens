# [EPIC] Ampliar a validação automatizada e entregar site institucional, documentação e demo interativa do DSL

## Objetivo

Elevar a confiabilidade do DSL por meio de testes abrangentes, reproduzíveis localmente e no GitHub Actions, e disponibilizar uma presença institucional unificada com documentação versionada e uma demonstração interativa capaz de exercitar o produto real. Toda a implementação DEVE respeitar a governança vigente, preservar as funcionalidades e priorizar desempenho, inclusive em equipamentos limitados e conexões lentas, quando pertinentes ao uso do projeto.

## 1. Inspeção e aderência à governança

1. Antes de implementar, inspecionar o estado real do repositório: `AGENTS.md`, RCFs e demais normas aplicáveis; estrutura, arquitetura e funcionalidades efetivamente existentes; documentação; testes e comandos atuais; workflows do GitHub Actions; README; e mecanismos/comandos de `publish` e `release`.
2. Aplicar as diretivas pertinentes da [issue de governança #20](https://github.com/Axiotrel/agents.md/issues/20), inclusive segregação entre produto, site, demo e documentação, organização contextual, versionamento documental, publicação e uso de hooks. Respeitar normas e precedências existentes; não presumir caminhos, ferramentas, arquitetura ou comandos, nem alterar normas para legitimar implementação divergente.
3. Identificar lacunas e incompatibilidades antes de decidir a implementação. Adaptar os mecanismos existentes ao repositório, reutilizando-os quando adequados e justificando tecnicamente qualquer extensão ou substituição necessária.

## 2. Testes abrangentes e reproduzíveis

1. Mapear as funcionalidades, contratos, entradas, saídas, configurações, integrações e comportamentos documentados ou efetivamente expostos pelo DSL. Implementar testes funcionais e não funcionais proporcionais a cada recurso, cobrindo fluxos normais, limites, combinações relevantes, entradas incomuns, falhas, recuperação e regressões.
2. Os testes DEVEM poder ser executados localmente e automaticamente pelo GitHub Actions, integrados aos comandos e workflows existentes. A execução deve ser reproduzível, emitir resultados e códigos de saída confiáveis e falhar quando houver regressão ou critério obrigatório não atendido.
3. **Base de dados reais:** pesquisar fontes online e selecionar dados reais, variados, múltiplos, verificáveis e de uso permitido que representem situações práticas relevantes ao DSL. Variar estruturas, formatos, volumes, qualidade, casos comuns e excepcionais conforme as capacidades efetivas do produto. Registrar, para cada conjunto utilizado, origem, URL, data de obtenção, licença/condições de uso, finalidade e eventuais transformações. Preservar fixtures estáveis e reproduzíveis; não depender da disponibilidade momentânea das fontes externas durante a execução normal dos testes. Não incluir dados pessoais sensíveis, credenciais, segredos ou informações sem autorização de uso.
4. **API simulada:** criar fixtures e respostas simuladas que cubram operações válidas e inválidas, formatos e esquemas distintos, respostas vazias ou parciais, dados ausentes ou inconsistentes, valores inesperados, erros, indisponibilidade, atrasos, timeouts, limites de requisição, duplicidade, ordenação inesperada e demais obstáculos pertinentes às integrações e capacidades reais do DSL. Incluir usos incomuns, casos-limite e condições funcionais e não funcionais. A simulação DEVE permitir verificar se o DSL interpreta corretamente os dados, identifica falhas e aplica os tratamentos ou alternativas previstos, sem depender de serviços reais nem produzir efeitos externos.
5. Distinguir falha do produto, falha do ambiente e indisponibilidade externa. Isolar testes que dependam de rede, credenciais, serviços ou plataformas específicas; a suíte determinística padrão não DEVE depender desses recursos.
6. Incluir testes de regressão para defeitos corrigidos e validar que dados, resultados, erros e efeitos observáveis correspondam aos contratos do DSL.

## 3. Integração contínua e indicadores do README

1. Integrar a suíte pertinente ao GitHub Actions e à execução local, contemplando os ambientes, versões e plataformas efetivamente suportados pelo projeto. Evitar duplicação de pipelines e preservar os fluxos atuais de CI, build e release.
2. Automatizar a atualização dos indicadores, badges ou flags de teste existentes no README para que representem o estado real da validação. Não publicar status de sucesso quando os testes não tiverem sido executados ou tiverem falhado; evitar indicadores obsoletos, divergentes ou atualizados manualmente.
3. Documentar os comandos oficiais para executar localmente a suíte completa e, quando aplicável, subconjuntos úteis para desenvolvimento e diagnóstico.

## 4. Site institucional e portal documental

1. Implementar o site institucional em componente próprio, desacoplado do código-fonte e do ciclo interno do produto, mas integrado ao repositório e aos mecanismos de build/publicação. Usar TypeScript, TSX, SCSS e HTML, respeitando a estrutura e as convenções determinadas pela inspeção e pela governança. Não impor caminhos ou ferramentas sem verificar as regras e reservas existentes.
2. A apresentação DEVE ser atraente, elegante, profissional, responsiva e minimalista sem ser simplista ou reducionista, com hierarquia visual, conteúdo e navegação claros. Preservar acessibilidade, usabilidade e desempenho.
3. Incluir portal de documentação gerado/transpilado automaticamente a partir das fontes reais de documentação técnica e de uso do repositório, sem cópias manuais divergentes. Manter documentação técnica, documentação de uso e RCF claramente identificáveis e organizados; incorporar referências geradas de código, como JSDoc ou equivalentes, quando existentes e pertinentes.
4. Versionar a documentação conforme os releases e cumprir a regra da issue #20: abrir por padrão o estado documental publicado mais recente (`latest`); oferecer seletor de versões; apresentar os até dez estados documentais distintos mais recentes (ou todos, se houver menos), sem criar uma versão adicional para releases sem alteração documental/RCF; usar `main`/`master` como fallback somente quando não houver releases; e anexar a cada release um ZIP com a documentação e os RCFs correspondentes àquele release, mesmo quando o conteúdo for idêntico ao anterior.
5. Manter a entrada do portal não versionada apontando para `latest`, com acesso às versões históricas. Quando aplicável pelas normas de publicação do projeto, disponibilizar links para o repositório e para a página de releases, sem criar destinos ou ativos inexistentes.

## 5. Demo interativa do DSL

1. Implementar uma demo unificada com o site institucional e publicada no mesmo domínio. A implementação da demo DEVE permanecer separada do código do produto, respeitando a arquitetura e as convenções identificadas na inspeção.
2. Como o produto é uma biblioteca/API e não oferece, por si só, uma interface de usuário, a demo DEVE fornecer uma interface própria, semelhante a um prompt de comandos, para exercitar na prática as funcionalidades reais do DSL. Não criar uma implementação paralela ou simulada do interpretador que produza resultados diferentes do produto.
3. Permitir entrada e execução em tempo real de comandos do DSL, exibindo a saída na tela. Disponibilizar níveis de verbosidade configuráveis, incluindo, no mínimo, visualização somente do resultado e visualização de diagnóstico/debug, conforme os recursos reais disponíveis.
4. Permitir executar visualmente a suíte de testes do repositório, cobrindo os mesmos testes e preservando os resultados, critérios e semântica do executor oficial. Apresentar execução acompanhada, progresso, saída e falhas de forma legível; a interface NÃO DEVE substituir testes reais por animações, resultados fictícios ou subconjuntos apresentados como suíte completa.
5. A UI da demo DEVE compartilhar a identidade visual, paleta e padrões do site, mantendo aparência de aplicativo/software: elegante, profissional, clara e consistente, sem prejudicar a distinção entre a página institucional e o ambiente interativo.
6. Isolar a execução de comandos e testes, impedindo acesso indevido ao ambiente hospedeiro, a segredos ou a dados de terceiros. Não expor credenciais nem permitir efeitos externos não autorizados. Respeitar os limites e as condições de segurança do produto e do ambiente de demonstração.

## 6. Governança de `publish` e `release`

1. Garantir que os comandos e fluxos de `publish` e `release` herdem e apliquem a governança pertinente, incluindo as validações, dependências e precedências normativas.
2. Adaptar os hooks existentes ao repositório e aos novos componentes, acionando somente etapas pertinentes ao evento e ao conteúdo alterado. Reutilizar mecanismos compartilhados e configuráveis quando disponíveis; não duplicar lógica nem introduzir hooks fictícios ou paralelos.
3. Integrar, conforme aplicável, validação de testes, build do site/demo, geração documental, versionamento, empacotamento e publicação. As etapas devem ser rastreáveis, idempotentes quando reexecutadas e incapazes de publicar artefatos incompletos ou inconsistentes.
4. Preservar o contrato e o comportamento atual dos comandos oficiais, salvo alterações necessárias e compatíveis, devidamente verificadas. Site, demo e documentação DEVEM permanecer coerentes com a versão/release efetivamente publicada.

## 7. Desempenho

1. Otimizar agressivamente o uso de CPU, memória, processamento, armazenamento e transferência de dados, sem sacrificar correção, cobertura, funcionalidades ou clareza da interface.
2. Evitar travamentos e bloqueios da interface, especialmente em hardware legado ou com poucos recursos. Quando pertinente ao contexto de uso, testar também conexões lentas, inclusive perfil equivalente a 2G, avaliando carregamento, transferência, execução e recuperação de falhas.
3. Medir o comportamento antes e depois das otimizações em condições representativas, identificar gargalos e registrar métricas, ambiente e resultados. Priorizar otimizações comprovadas; não introduzir complexidade, dependências ou restrições arbitrárias.

## Critérios de aceite

- [ ] Estado real do repositório e normas aplicáveis inspecionados; issue #20 aplicada nos pontos pertinentes, sem presumir arquitetura ou caminhos.
- [ ] Funcionalidades e contratos do DSL mapeados e cobertos por testes funcionais e não funcionais, incluindo limites, combinações relevantes, falhas e regressões.
- [ ] Fixtures baseadas em dados reais, diversos e verificáveis incluídas com proveniência, condições de uso e reprodução documentadas.
- [ ] API simulada cobre respostas válidas, casos incomuns, erros e falhas relevantes, permitindo validar interpretação, diagnóstico e contingência sem dependências externas.
- [ ] Suíte executável localmente e integrada ao GitHub Actions, com resultados e códigos de saída confiáveis.
- [ ] Indicadores/flags do README atualizados automaticamente e coerentes com o resultado real dos testes.
- [ ] Site institucional implementado em TypeScript, TSX, SCSS e HTML, desacoplado do produto e em conformidade visual, estrutural e funcional com a governança.
- [ ] Portal gera documentação técnica e de uso a partir das fontes, abre em `latest`, mantém histórico conforme estados documentais distintos e inclui ZIP documental/RCF em cada release.
- [ ] Demo publicada no mesmo domínio do site executa comandos reais do DSL em tempo real, oferece níveis de verbosidade e apresenta resultados na interface.
- [ ] Demo executa visualmente a suíte integral do repositório, sem falsificar, omitir ou alterar os resultados dos testes oficiais.
- [ ] Execução da demo isolada e protegida contra acesso indevido, vazamento de segredos ou efeitos externos não autorizados.
- [ ] `publish` e `release` herdam a governança e acionam hooks adequados ao repositório, sem duplicações ou regressões nos fluxos existentes.
- [ ] Desempenho e responsividade validados em condições representativas, incluindo hardware limitado e conexão equivalente a 2G quando pertinente; gargalos e métricas documentados.
- [ ] Build, testes, documentação, demo e publicação validados de ponta a ponta, sem regressões ou divergências entre código, documentação e artefatos publicados.
