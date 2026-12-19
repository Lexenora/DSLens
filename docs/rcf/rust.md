# Família Rust, CLI e ABI

**Português (Brasil)** · [English (US)](../i18n/en-US/rcf/rust.md) · [Español](../i18n/es/rcf/rust.md)

## Contrato público

A família Rust DEVE implementar os mesmos perfis, três operações, tipos lógicos, posições de argumentos, callbacks, resultados textuais, ausência e códigos normalizados definidos no RCF §§5–7. O núcleo deve aceitar dados estruturados sem rede. Resolução de fonte, callbacks e assincronia são adaptados à capacidade declarada do ambiente. A documentação demonstra a mesma consulta, resultado e falha em Rust, C, C++, Python e Node. As implementações anteriores conservam suas assinaturas e regras de depreciação. [PENDENTE-CODIGO]

A CLI DEVE expor as operações canônicas por nome e aceitar um pedido JSON UTF-8 por stdin, contendo operação e argumentos em ordem canônica. Uma execução processa um pedido e devolve por stdout um único envelope do §6 com ok, value, error e metadata. Detecção no envelope usa texto booleano; o binding público o mapeia para booleano. Callbacks locais permanecem no consumidor; diagnósticos opcionais do processo usam stderr e são sanitizados. A entrada inválida deve produzir erro seguro antes dos efeitos; a saída do processo distingue sucesso (0), erro de uso (2) e falha de resolução (1). Aliases e opções legadas realmente expostos por CLI interpretada devem ser testados e preservados onde aplicáveis. [PENDENTE-CODIGO]

A biblioteca DEVE usar fronteira C versionada, declarada num cabeçalho próprio. Pedido e resposta usam bytes UTF-8 de comprimento explícito. O chamador mantém vivo o buffer de entrada durante a chamada e libera o buffer de resposta exatamente uma vez pela função exportada do mesmo alocador. Declarar tamanho, limites, validade, nulidade, alinhamento, códigos de retorno e comportamento da liberação para resultado vazio. Nenhum tipo Rust instável, referência a memória temporária ou unwind de panic cruza a ABI. Documentar reentrância, chamadas concorrentes com buffers independentes e responsabilidade do chamador por ponteiros válidos. Falha de protocolo/negócio recebe o mesmo envelope em todos os bindings quando há resposta serializável. [PENDENTE-CODIGO]

Cada consumidor C, C++, Python e Node DEVE receber interface independente, instruções de instalação/carregamento e exemplos exercitáveis em modo biblioteca e processo quando aplicáveis. Declarar ABI, arquitetura, versão e formato esperados antes de carregar. Preferir artefato explicitamente configurado e validado, seguido do distribuído para o alvo compatível. Evitar busca implícita em diretório corrente ou PATH não confiável. Um fallback de biblioteca para processo requer modo elegível e equivalência observável, e só ocorre antes do início de execução. Timeout/cancelamento têm prazo total finito e limpam processo e buffers. Nunca repetir POST ou operação cujo efeito seja incerto. Falhas esgotadas preservam causa e tentativas elegíveis, sem expor ambiente ou dados. [PENDENTE-CODIGO]

## Matriz de qualificação

Cada linha candidata DEVE ser testada antes do anúncio de suporte, com compilador Rust identificado, Cargo.lock, target, linker/SDK, ABI, dependências nativas e runner registrados. A aceitação inclui executar CLI e consumir biblioteca no ambiente compatível, comparar sucesso, falha e timeout com os vetores interpretados, induzir falha controlada de binding/FFI e confirmar versão, formato, arquitetura e integridade dos dois artefatos. Cross-compilação isolada não certifica uso. [PENDENTE-CODIGO]

| Sistema e toolchain | Targets a qualificar | Saídas de release |
|---|---|---|
| Windows, MSVC e SDK correspondente | i686-pc-windows-msvc, x86_64-pc-windows-msvc, aarch64-pc-windows-msvc | CLI .exe e biblioteca .dll |
| Linux GNU, linker e sysroot compatíveis | i686-unknown-linux-gnu, x86_64-unknown-linux-gnu, armv7-unknown-linux-gnueabihf, aarch64-unknown-linux-gnu | CLI sem extensão e biblioteca .so |
| macOS, toolchain Apple e SDK compatível | x86_64-apple-darwin, aarch64-apple-darwin | CLI sem extensão e biblioteca .dylib |
| Android | avaliação condicionada a consumidor, NDK, API mínima, forma de empacotamento e ambiente de execução verificáveis | experimental até demonstração de utilidade e homologação |

A matriz publicada DEVE distinguir candidato, verificado, indisponível e incompatível, registrando motivo e data. x64 e amd64 identificam x86_64. O segmento de arquitetura usa x86, x86_64, armv7 ou aarch64, seguido de hífen e sistema normalizado. Não inventar amd32 nem inferir alvo moderno macOS de 32 bits ou Windows ARM32. Ferramentas de cada alvo seguem o catálogo da toolchain fixada. [PENDENTE-CODIGO]

A release DEVE distribuir `dslens-<versão>-<arquitetura>-<sistema>[.<extensão>]` com extensão definida pela linha da matriz. Um nome sem extensão distingue a CLI Unix da biblioteca. Publicar separadamente cabeçalho, bindings e metadados com versão, alvo completo, tamanho e digest de cada artefato. Havendo variantes de ABI no mesmo sistema e arquitetura, a identificação deve estar desambiguada antes de admiti-las no mesmo release. Usar módulos sob a família em src, configuração condicional nativa, saídas fora da fonte e apenas os hooks do release herdado. O aceite final exige release de teste autorizado com downloads e consumidores verificados. [PENDENTE-CODIGO]

As plataformas candidatas seguem o [catálogo oficial de targets Rust](https://doc.rust-lang.org/rustc/platform-support.html).
