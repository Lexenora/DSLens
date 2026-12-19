# Validação integrada, site e portal do DSLens

**Português (Brasil)** · [English (US)](../i18n/en-US/rcf/validacao-portal.md) · [Español](../i18n/es/rcf/validacao-portal.md)

## Suíte e dados

O catálogo de testes DEVE mapear entradas, formatos e perfis públicos a casos estáveis, com saída ou erro esperado. As implementações compartilham vetores para os contratos equivalentes, preservando casos próprios dos ambientes. O comando npm test e o workflow executam a suíte determinística e propagam seu código de saída. A execução em rede real é opt-in e falha externa tem diagnóstico identificável. Toda correção funcional recebe caso de regressão. O badge do README aponta para execução verificável do workflow e identifica a branch representada. [PENDENTE-CODIGO]

O repositório DEVE versionar amostras verificáveis de dados públicos reais com permissão de uso, origem, URL, data de obtenção, licença, finalidade, transformação e versão ou digest. Selecionar fontes e estruturas diversas, volumes e casos excepcionais relevantes para JSON, XML e YAML onde suportado. Remover informação sensível e manter fixtures offline imutáveis durante a execução. Dados simulados que exercitam o transporte devem ser identificáveis separadamente. [PENDENTE-CODIGO]

O simulador local DEVE oferecer respostas controladas de sucesso, erros de formato e HTTP, conteúdo vazio/parcial, indisponibilidade, inconsistência, duplicação e reordenação. Testar atraso, deadline, cancelamento, rate limit, resposta com e sem corpo e política de recuperação com relógio ou sincronização controlados. Diferenciar falha do produto, requisito ambiental ausente e indisponibilidade da fonte. Registrar identificador de caso, perfil, resultado, duração e causa sanitizada em local e CI. Medir CPU, memória, bytes e tempo antes/depois de otimizações na mesma revisão de dados e no mesmo perfil de execução. [PENDENTE-CODIGO]

## Site e portal

O site DEVE integrar TypeScript, TSX, SCSS e HTML dentro da raiz do site, com artefatos estáticos para GitHub Pages e a demo em componente próprio. Usar o produto distribuído, links relativos compatíveis com subpath, navegação por teclado, foco visível, layout responsivo e carregamento sob demanda dos recursos pesados. Identificar autoria, repositório, acesso às Demos e entrada não versionada do portal; link único de download aponta às releases quando houver destino de download real. [PENDENTE-CODIGO]

O portal DEVE compor o gerador de documentação herdado com o Markdown real de uso, documentação técnica, índice e módulos do RCF e referência nativa pertinente. A revisão de origem identifica cada página. A entrada não versionada abre latest; seletor acessível oferece os dez estados distintos mais recentes ou todos quando houver menos. Mudanças só de RCF contam. Releases com conteúdo idêntico compartilham o estado sem duplicar opção. Cada release tem ZIP próprio contendo apenas documentação e RCF correspondentes. Sem releases, usar main ou master comprovada; nunca oferecê-la como versão extra quando houver release. Verificar histórico com revisões reais, estados repetidos, dez ou mais estados, links e ZIP. [PENDENTE-CODIGO]

## Demo, publicação e aceite

A demo DEVE usar no mesmo domínio a biblioteca real, o contrato das Demos em distribution.md e, nas páginas documentais pertinentes, o plugin e a procedência definidos em browser-plugin.md. Oferecer prompt com execução real, saída somente de resultado ou diagnóstico, fontes identificáveis e estados claros de carregamento, erro e cancelamento. A identidade visual segue o site. Não executar linguagem do host, comando de shell ou input da página como código. [PENDENTE-CODIGO]

A ação de executar a suíte DEVE iniciar uma execução identificada por revisão no executor oficial isolado e apresentar progresso real, saída, falhas e status terminal por caso. Casos específicos de PowerShell, Python, Rust ou SO requerem os respectivos ambientes. Uma página estática sem runner conectado informa a indisponibilidade de execução e pode mostrar evidência anterior com revisão e data; isso não satisfaz o aceite de execução integral. O protocolo só admite o comando fixo da suíte, com entrada validada, permissões mínimas, limites de duração e concorrência. Nenhuma credencial de serviço deve estar no bundle ou na saída. Não expor execução de workflows arbitrários nem poder de publicação ao visitante. [PENDENTE-CODIGO]

Os hooks oficiais de publish e release DEVEM validar as dependências apropriadas à revisão e ao evento, gerar portal e artefatos por fontes fixadas e recusar conjuntos incompletos, inconsistentes ou de versões diferentes. Pages permanece manual. Reexecução reutiliza identificadores e evita duplicar estado ou ativo. Ensaiar corretamente zero releases, repetição, falha parcial, recuperação e validação do site servido. Aceite público exige verificação dos URLs e dos ativos após publicação autorizada. [PENDENTE-CODIGO]

A validação de desempenho DEVE registrar ambiente, hardware ou limitação reproduzível de CPU, perfil de rede com banda/latência declaradas incluindo equivalente a 2G, volume transferido, primeiro uso e tempo de consulta. Confirmar responsividade, foco, navegação e recuperação de falha sob limitação, comparar métricas com a linha de base e impedir que otimização reduza cobertura, correção ou acessibilidade. [PENDENTE-CODIGO]
