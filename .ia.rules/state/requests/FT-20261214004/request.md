# [Feature] Integrar Rust ao produto multilíngue com builds multiplataforma, interfaces interoperáveis e releases governados

## Contexto e objetivo
O repositório **já oferece múltiplas linguagens-alvo**. Incorporar **Rust** como implementação adicional, preservando o contrato público, o comportamento observável e a experiência de consumo das implementações existentes, sem impor equivalência de código interno.

A entrega DEVE contemplar executáveis, bibliotecas, interfaces de interoperabilidade, builds por alvo e publicação versionada por meio do **comando de release herdado da governança**, com extensões por hooks quando necessárias.

## Requisitos obrigatórios

### 1. Alvos e matriz de compilação
- Suportar saída compilada **Windows, Linux e macOS** nas arquiteturas tecnicamente disponíveis e compatíveis; avaliar **Android** como alvo adicional condicionado à viabilidade e às necessidades do projeto.
- Considerar famílias **x86 de 32 bits, x86-64/AMD64, ARM de 32 bits e ARM64/AArch64**, distinguindo aliases equivalentes (`x64`/`amd64`, por exemplo) de alvos efetivamente diferentes. `amd32` NÃO deve ser presumido um target distinto de x86 de 32 bits.
- Definir e documentar uma **matriz explícita OS × arquitetura × tipo de artefato**, com toolchains, targets Rust, dependências, suporte e limitações reais. Não declarar suporte a combinações inexistentes ou não verificadas, especialmente em macOS/Android.
- Para cada combinação suportada, gerar em **release**: **(a)** executável nativo e **(b)** biblioteca nativa consumível externamente, com extensões e formatos corretos por sistema (`.exe` e `.dll` no Windows; executável e `.so` no Linux; executável e `.dylib` no macOS, quando aplicáveis). Outros formatos, inclusive estáticos, podem ser adicionais, não substitutos arbitrários.
- Nomear os artefatos segundo o padrão **`<produto>-<versao>-<arquitetura><os>.<extensao>`**, com valores canônicos e sem ambiguidade; documentar separadores/normalização do segmento `<arquitetura><os>` e a identificação do tipo de artefato quando extensão ou plataforma não bastarem para distingui-los. Para executáveis sem extensão nativa, não inventar uma extensão obrigatória: preservar a convenção do OS e adaptar o padrão de modo explícito e determinístico.

### 2. Contrato funcional transversal
- **Executáveis:** manter nomes, semântica, opções, parâmetros, entrada, saída, códigos de retorno e tratamento de erros compatíveis com as versões interpretadas e entre targets compilados, até onde tecnicamente viável. Uma mesma orientação de uso DEVE produzir resultados funcionalmente equivalentes em todos os alvos suportados.
- **Bibliotecas e consumo por fonte/importação:** preservar nomes públicos, funções equivalentes, ordem e significado dos argumentos, tipos lógicos, retornos, erros e funcionalidades entre linguagens, versões e plataformas. Definir um **contrato canônico único**, com mapeamentos de tipos por linguagem/ABI, exemplos e testes de conformidade.
- Compatibilidade significa **equivalência de API e comportamento observável**, não identidade de sintaxe, ABI, representação binária, estrutura interna ou implementação. Respeitar particularidades e otimizações nativas de cada linguagem.
- Quando a paridade literal for inviável, prover **adaptadores ou funções especializadas por alvo**, preservando o nome e a semântica pública sempre que possível; documentar diferenças inevitáveis, justificativas e alternativas, sem anunciar compatibilidade inexistente.
- Preservar retrocompatibilidade com contratos públicos anteriores, observando as regras de versionamento e depreciação da governança. Alterações incompatíveis exigem tratamento explícito, nunca ruptura silenciosa.

### 3. Bibliotecas e interfaces de interoperabilidade
- Expor a biblioteca Rust por uma **fronteira binária estável e apropriada** (por exemplo, ABI C via `cdylib` e cabeçalhos quando pertinente), com convenções claras para ownership, alocação/liberação de memória, strings, buffers, tipos, erros, concorrência e tratamento de panics. Não expor diretamente tipos Rust sem ABI estável.
- Entregar **interfaces/adaptadores independentes e prontos para uso**, conforme aplicabilidade, para **C, C++, Python e Node.js**, além de outras linguagens consumidoras efetivamente suportadas. Incluir declarações de interface, bindings, empacotamento, exemplos e testes.
- Cada adaptador DEVE contemplar, quando tecnicamente pertinente, **dois meios de integração**: **(a)** chamadas à biblioteca compilada e **(b)** comunicação com o executável compilado, com protocolo documentado de entrada/saída, status, erros e timeouts. Não tratar a execução de processo como importação de biblioteca nem pressupor que ambas tenham o mesmo ABI.
- Implementar resolução segura do artefato adequado a OS/arquitetura, validação de compatibilidade, diagnósticos acionáveis e isolamento de falhas. Evitar dependências ou caminhos absolutos implícitos e efeitos colaterais inesperados.
- Para outras implementações interpretadas, criar interfaces de consumo cruzado **somente quando houver aplicabilidade técnica e caso de uso real**, sem gerar wrappers artificiais.

### 4. Resiliência e política fail-safe
- **Toda implementação DEVE ser fail-safe:** antes de falhar, tentar alternativas **tecnicamente viáveis, seguras, determinísticas e compatíveis com o contrato**, quando disponíveis; esgotadas as opções, falhar de modo controlado, informativo e rastreável.
- Normatizar ordem de fallback, critérios de elegibilidade, limites de tentativas/tempo, recuperação, idempotência, observabilidade e condições de interrupção. **Não** repetir indefinidamente, ocultar erros, alterar silenciosamente resultados, contornar controles de segurança ou substituir um modo de operação por outro semanticamente incompatível.
- Aplicar essa política a CLI, biblioteca, bindings, descoberta/carregamento de artefatos e processos auxiliares, com testes de falhas e recuperação.

### 5. Organização, builds e publicação
- Integrar Rust à **estrutura multilíngue existente**, reutilizando convenções de módulos, código compartilhado, scripts e configurações. Separar fonte, bindings, testes e artefatos gerados; usar recursos nativos do Rust, inclusive compilação condicional por target, sem duplicação injustificada.
- Automatizar builds, verificações e empacotamento por matriz suportada, com toolchains fixadas ou rastreáveis e testes em ambiente compatível. Validar integridade dos artefatos e correspondência de versão/target.
- **Versionar e publicar exclusivamente pelo fluxo/comando de release herdado da governança**, reutilizando sua lógica e contratos; adaptar por **hooks configuráveis** quando necessário, sem criar processo paralelo divergente. Cada release DEVE disponibilizar executáveis, bibliotecas e interfaces correspondentes aos alvos efetivamente suportados, com nomes e metadados consistentes.
- Documentar instalação, requisitos de runtime, carregamento de biblioteca, uso via CLI e exemplos equivalentes entre linguagens e plataformas; registrar explicitamente limitações por alvo.

## Critérios de aceite (bloqueantes)
- [ ] Rust está integrado como linguagem-alvo, sem regressões nas implementações existentes.
- [ ] Matriz de OS/arquitetura/artefato está documentada e verificada; Windows, Linux e macOS possuem os alvos viáveis implementados; Android tem decisão de viabilidade registrada, sem promessa de suporte não implementado.
- [ ] Cada target declarado suportado produz **executável e biblioteca** válidos, com nomes, extensões, metadados e versões coerentes.
- [ ] Testes comparativos demonstram equivalência de CLI (parâmetros, entradas, saídas, códigos de erro) e API pública (nomes, argumentos, tipos lógicos, retornos, erros e comportamento) entre Rust, linguagens preexistentes e targets.
- [ ] Bindings aplicáveis de C, C++, Python e Node.js são independentes, utilizáveis, documentados e testados tanto no consumo da biblioteca quanto na comunicação com o executável, quando pertinente.
- [ ] Fronteira FFI/ABI, memória, erros e panics estão protegidos e testados; especializações e exceções de compatibilidade são justificadas e rastreáveis.
- [ ] Falhas induzidas comprovam alternativas seguras e limitadas, esgotamento controlado e diagnósticos claros, sem loops ou degradação silenciosa.
- [ ] Build, testes, empacotamento e publicação operam pelo comando governado e seus hooks; um release de teste comprova a disponibilização dos artefatos e interfaces previstos.
- [ ] Documentação pública única descreve uso funcionalmente equivalente, com adaptações sintáticas específicas de cada linguagem e ressalvas técnicas necessárias.

## Resultado esperado
**Rust como target de primeira classe** no ecossistema multilíngue, com contratos públicos consistentes, executáveis e bibliotecas multiplataforma, adaptadores interoperáveis, comportamento resiliente e releases reproduzíveis integrados à governança existente. **Nenhum alvo, compatibilidade ou teste DEVE ser declarado concluído sem evidência.**
