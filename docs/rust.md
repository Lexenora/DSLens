# DSLens em Rust

No perfil experimental, uma consulta local percorre o mesmo caminho na API Rust, na CLI e nos clientes C, C++, Python e Node. Para ler `name` de `{"name":"DSLens"}`, use `.name`. O valor é o texto `DSLens`. Com `[x]`, a consulta falha com `INVALID_PATH`. Com `.missing`, há sucesso sem valor. Uma string vazia continua sendo um valor.

## Preparar um build local

Use um checkout confiável, Rust e Cargo 1.100.1 e as ferramentas nativas da tabela abaixo. Execute na raiz. Defina `CARGO_TARGET_DIR` como caminho físico absoluto para uma pasta própria sob `.runtime`. Em PowerShell, use `$env:CARGO_TARGET_DIR = Join-Path (Get-Location) '.runtime/rust-local'`. Em um shell POSIX, use `export CARGO_TARGET_DIR="$(pwd -P)/.runtime/rust-local"`.

```sh
cargo test --locked --manifest-path src/rust/Cargo.toml
cargo build --release --locked --features http --manifest-path src/rust/Cargo.toml
cargo build --release --locked --manifest-path src/rust/bindings/process/Cargo.toml
```

O primeiro comando testa o perfil sem rede. A segunda linha gera a CLI e a biblioteca dinâmica em `release` dentro do diretório escolhido. Omita `--features http` para trabalhar exclusivamente com dados locais. A terceira linha compila o adaptador estático para quem chama a CLI em C ou C++.

## Uma consulta por processo

Inicie `dslens-cli` ou `dslens-cli.exe` pelo caminho completo, sem argumentos. Envie **um** dos pedidos abaixo em UTF-8 pela entrada padrão e feche a entrada. Para testar o segundo pedido, abra outro processo.

```json
{"operation":"resolveDslData","args":[{"name":"DSLens"},".name"]}
```

```json
{"operation":"resolveDslData","args":[{},"[x]"]}
```

O primeiro processo termina com código 0, `ok=true`, `value="DSLens"` e `error=null`. O segundo termina com código 1, `ok=false`, `value=null` e `error.code="INVALID_PATH"`. Um pedido malformado termina com código 2. Leia um único objeto JSON em stdout. Confira também `metadata.version`, `metadata.implementation` e `metadata.network`. O limite do pedido serializado é 1 MiB.

| Operação | Argumentos em ordem no campo `args` | Resultado |
|---|---|---|
| `hasParserExpression` | Texto | Booleano na API, texto `true` ou `false` no envelope |
| `resolveDslData` | Dado e caminho | Texto ou ausência. Para XML, envie o documento como string e `"format":"xml"` ao lado de `args` |
| `resolveParserExpression` | Texto e objeto de opções opcional | Texto ou ausência. Um texto simples passa sem consulta externa |

O callback fica no consumidor. Na API Rust e nos clientes Python e Node, passe-o depois dos argumentos da resolução. Ele recebe a mensagem e o nível. Para distinguir falha de ausência sem callback, inspecione `ok` e `error` no envelope.

## Rust

Use a crate local `dslens` de `src/rust` e `serde_json` 1. O valor selecionado é `Option<String>`. Para XML, passe `dslens::Data::Xml(texto)` como primeiro argumento.

```rust
use dslens::resolveDslData;
use serde_json::json;
use std::cell::Cell;

let data = json!({"name": "DSLens"});
assert_eq!(resolveDslData(&data, ".name", None).as_deref(), Some("DSLens"));
let invalid = Cell::new(false);
let on_error = |msg: &str, level: &str| invalid.set(msg == "INVALID_PATH select 1" && level == "error");
assert_eq!(resolveDslData(&json!({}), "[x]", Some(&on_error)), None);
assert!(invalid.get());
```

Nesse callback, `select 1` identifica a etapa e a posição. O envelope preserva `INVALID_PATH` em `error.code` e a posição em `error.position`.

## Configurar os clientes

Use o conjunto da mesma versão e do mesmo alvo em diretório confiável, sem links e protegido contra substituições. Confira a origem dos metadados, o alvo, a ABI 1, o formato, o tamanho e o SHA-256 antes de carregar código. Para downloads, use hashes de uma fonte autenticada independente do arquivo recebido. Nos exemplos, informe quatro argumentos na ordem **caminho absoluto da biblioteca, SHA-256 da biblioteca, caminho absoluto da CLI, SHA-256 da CLI**. Use hexadecimal minúsculo. Os laços exercitam os dois modos separadamente com consultas locais.

### Python 3.11 ou posterior

Copie `src/rust/bindings/python/dslens_rust.py` ao lado de `consulta.py` e salve o trecho a seguir nesse script. A biblioteca usa `ctypes` da biblioteca padrão.

```python
import sys
from pathlib import Path
from dslens_rust import Artifact, DSLens

lib, lib_sha, exe, exe_sha = sys.argv[1:]
for client in (DSLens(library=Artifact(Path(lib), lib_sha)),
               DSLens(cli=Artifact(Path(exe), exe_sha))):
    assert client.resolveDslData({"name": "DSLens"}, ".name") == "DSLens"
    assert client.execute("resolveDslData", [{}, "[x]"])["error"]["code"] == "INVALID_PATH"
```

### Node.js 20.19 ou posterior

Copie `src/rust/bindings/node` inteiro. Execute `npm ci --ignore-scripts` nesse diretório para instalar Koffi 3.5.1 com o lockfile. Salve o exemplo como `consulta.mjs` ao lado de `index.mjs`. O modo exclusivo de CLI dispensa Koffi.

```js
import assert from 'node:assert/strict';
import { DSLens } from './index.mjs';

const [lib, libSha, exe, exeSha] = process.argv.slice(2);
for (const config of [{ library: { path: lib, sha256: libSha } },
                      { cli: { path: exe, sha256: exeSha } }]) {
  const client = new DSLens(config);
  assert.equal(client.resolveDslData({ name: 'DSLens' }, '.name'), 'DSLens');
  assert.equal(client.execute('resolveDslData', [{}, '[x]']).error.code, 'INVALID_PATH');
}
```

### C11 e C++17

Inclua `src/rust/include` na busca de cabeçalhos. Os exemplos completos consultam `.name`, comparam os seis bytes de `DSLens` e conferem `INVALID_PATH` no observador ao usar `[x]`. Compile com asserções ativas.

| Modo | C11 | C++17 | Ligação e execução |
|---|---|---|---|
| Biblioteca | [Exemplo com dslens_client.h](../tests/conformance/rust_client.c) com `resolveDslData` | [Exemplo com dslens_client.hpp](../tests/conformance/rust_client.cpp) com `dslens::resolveDslData` | Vincule a biblioteca dinâmica. No Windows, use `dslens.dll.lib` e coloque a DLL validada junto ao executável. No Unix, use o caminho de carga confiável da biblioteca |
| Processo | [Exemplo com dslens_process.h](../tests/conformance/rust_process.c) com `dslens_process_resolveDslData` | [Exemplo com dslens_process.hpp](../tests/conformance/rust_process.cpp) com `dslens::Process` | Vincule `dslens_process.lib` ou `libdslens_process.a` e as bibliotecas do sistema. Informe caminho da CLI, digest e prazo. O ensaio C++ também recebe a origem do servidor local |

Na raiz do checkout, rode `python -I -B tests/conformance/rust_clients.py --release` e `python -I -B tests/conformance/rust_process.py --release` para compilar e executar os quatro exemplos. O segundo comando também inicia e encerra o servidor de teste. Para listar as dependências estáticas do alvo, use `cargo rustc --locked --release --manifest-path src/rust/bindings/process/Cargo.toml -- --print=native-static-libs`.

Na ABI C, confirme `dslens_abi_version() == 1`. Para o envelope completo, passe os mesmos bytes do pedido da CLI a `dslens_execute_v1`. Mantenha as entradas válidas durante a chamada. Use ponteiros e comprimentos em bytes, sem depender de terminador NUL. Reserve uma saída alinhada, exclusiva e zerada por chamada, inclusive em threads distintas. Os códigos 0, 1 e 2 seguem a CLI. Os códigos −1 e −2 indicam argumentos inválidos ou falha interna sem envelope.

Libere a saída uma vez pela mesma biblioteca com `dslens_free_v1`. Na seleção direta, ponteiro nulo indica ausência e ponteiro válido de comprimento zero indica texto vazio. No cliente de processo, libere o valor e o envelope juntos com `dslens_process_free_v1`. Os clientes C++ gerenciam essas liberações. As vistas do observador só valem durante o callback.

## Rede, prazo e falhas

Com a feature `http`, forneça `allowedOrigin` com a origem canônica exata sem barra final. POST exige também `allowPost: true`. Defina as permissões no aplicativo e forneça apenas as variáveis necessárias no mapa `env`. O transporte usa `timeoutMs` de 1 a 30000 ms, por padrão 30000. Não segue redirecionamentos. Os ensaios determinísticos de rede usam loopback.

Em Python e Node, fornecer biblioteca e CLI na mesma configuração permite uma tentativa de CLI se a verificação prévia da biblioteca falhar. Confira `metadata.attempts`. O prazo total do cliente é de até 30000 ms (`timeout_ms` em Python e `timeoutMs` em Node). A chamada FFI ocorre em processo auxiliar. A ligação direta em C/C++ é síncrona no próprio processo. Para exigir isolamento, escolha o adaptador de processo desde o início. Após o envio, uma queda ou um timeout pode deixar o efeito incerto. Nunca repita o POST automaticamente.

## Verificar HTTPS real por opção explícita

A suíte padrão simula a API pública, inclusive limite de requisições, indisponibilidade e timeout. Para testar a rede, execute `npm run test:real`. Para comparar a mesma consulta com a biblioteca e a CLI Rust, use `npm run test:real -- --rust` após compilar localmente com HTTP e instalar o cliente Node com o lockfile. Mantenha `CARGO_TARGET_DIR` apontando para o build confiável em `.runtime`. O teste mede os hashes desse build. Não use binários baixados ou de outra origem nesse diretório.

Cada modo faz um HEAD e um GET em `https://api.github.com`, sem credenciais, redirecionamento ou repetição. O teste confere o status 200 e o campo `current_user_url`. A saída registra modo, método e duração. Uma falha de transporte ou limitação da API pública afeta apenas o perfil real.

## Distribuição e matriz experimental

Escolha a [release do DSLens](https://github.com/Lexenora/DSLens/releases) e o relatório JSON da sua arquitetura e sistema. Use os arquivos da mesma versão. Confira cada arquivo contra o tamanho e o SHA-256 do relatório autenticado antes de renomeá-lo conforme o campo `install`. No Linux e no macOS, conceda permissão de execução à CLI após a conferência.

| Para usar | Entradas em `artifacts` |
| --- | --- |
| Linha de comando | `cli` |
| Python ou Node.js | `bindings` e `library` para a biblioteca ou `cli` para o processo. Baixe ambos os binários para executar os exemplos deste guia |
| C ou C++ com a biblioteca | `bindings`, `header` e `library`. No Windows com MSVC, inclua também `import` para a ligação |
| C ou C++ com a CLI | `bindings`, `process` e `cli` |

O ZIP de bindings inclui os cabeçalhos e os exemplos. Preserve a estrutura de pastas ao extrair. Para reproduzir os testes offline do cliente Node, use o mesmo cache npm na instalação inicial e na execução de `rust_distribution.py`.

Em 20 de dezembro de 2026, os 28 arquivos nativos distintos baixados da v0.0.2 coincidiram com os arquivos testados nos seis alvos da [matriz de publicação](https://github.com/Lexenora/DSLens/actions/runs/50595842856). No Windows x64, os downloads também passaram nos exemplos do guia, em 177 execuções da CLI, em 708 chamadas à biblioteca e no cliente Python nos dois modos. Nos outros cinco alvos, os testes de execução ocorreram na CI antes da publicação.

A tabela registra os ambientes da [qualificação inicial](https://github.com/Lexenora/DSLens/actions/runs/50481748564) na revisão `4866c47`, versão de trabalho 0.0.1, ABI 1. “Verificado” significa que a CLI, a biblioteca e os clientes rodaram naquele ambiente.

| Alvo Rust | CLI e biblioteca instaladas | Evidência e limite |
|---|---|---|
| `x86_64-pc-windows-msvc` | `dslens-cli.exe` e `dslens.dll` (PE64) | Verificado localmente com MSVC 14.29.30133 e SDK 10.0.19041.0. Verificado também no [Windows da CI](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130368) com MSVC 14.52.37025 e SDK 10.0.26100.0 após compartilhar o cache npm entre as instalações |
| `x86_64-unknown-linux-gnu` | `dslens-cli` e `libdslens.so` (ELF64) | Verificado em [Ubuntu 26.04](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130377), GCC 15.2.0 e GNU ld 2.46 |
| `aarch64-apple-darwin` | `dslens-cli` e `libdslens.dylib` (Mach-O 64) | Verificado em [macOS 26 ARM64](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130366), Apple Clang 21.0.0 e SDK 26.5 |
| `aarch64-pc-windows-msvc` | `dslens-cli.exe` e `dslens.dll` (PE64) | Verificado no [Windows 11 ARM64](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130462), MSVC 14.52.37025 e SDK 10.0.26100.0 |
| `aarch64-unknown-linux-gnu` | `dslens-cli` e `libdslens.so` (ELF64) | Verificado em [Ubuntu 24.04 ARM64](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130479), GCC 13.3.0 e GNU ld 2.42 |
| `x86_64-apple-darwin` | `dslens-cli` e `libdslens.dylib` (Mach-O 64) | Verificado em [macOS 26 Intel](https://github.com/Lexenora/DSLens/actions/runs/50481748564/job/155765130407), Apple Clang 21.0.0 e SDK 26.5 |
| `i686-pc-windows-msvc`, `i686-unknown-linux-gnu`, `armv7-unknown-linux-gnueabihf` | Sem ativos | Incompatíveis com as verificações atuais de formato e ponteiros de 64 bits |
| Android | Sem ativos | Indisponível nesta rodada. Ainda faltam um consumidor concreto, NDK, API mínima, formato de entrega e ensaio em dispositivo ou emulador |

A matriz associa cada [runner do GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) ao alvo Rust esperado. A qualificação confere sistema, arquitetura, toolchain e clientes antes de aceitar os ativos. A inclusão de uma linha na CI permite testá-la. O resultado de cada execução determina seu estado.

O prefixo é `dslens-<versão>-<arquitetura>-<sistema>`. Normalize x64 e amd64 como `x86_64` e ARM64 como `aarch64`. Os sistemas são `windows`, `linux` e `macos`. A CLI Unix não recebe extensão. No Linux x64, por exemplo, use `dslens-0.0.2-x86_64-linux` e `dslens-0.0.2-x86_64-linux.so` com o relatório `dslens-0.0.2-x86_64-linux.json`. O sufixo `-process` identifica o adaptador estático. O cabeçalho e o ZIP de bindings são separados dos binários.

Para reproduzir a instalação temporária no checkout, use os builds com HTTP acima, Python 3.14, Node 22.21.0, compiladores C11 e C++17 e o mesmo diretório de cache npm nas duas etapas. A primeira instala as dependências fixadas. A segunda reinstala offline em pasta temporária e usa loopback para testar falhas e prazos.

```sh
npm ci --prefix src/rust/bindings/node --ignore-scripts --no-audit --no-fund
python -I -B tests/conformance/rust_distribution.py
```

O [contrato da família Rust](rcf/rust.md) descreve os critérios de aceite e as condições de publicação.
