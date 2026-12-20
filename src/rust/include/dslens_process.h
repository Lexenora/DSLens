// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#ifndef DSLENS_PROCESS_H_INCLUDED
#define DSLENS_PROCESS_H_INCLUDED
#include "dslens_client.h"

/* Cliente de processo da mesma release. Compile bindings/process com cargo build --locked
 * em CARGO_TARGET_DIR externo à fonte e vincule a biblioteca estática
 * dslens_process e as dependências indicadas por cargo rustc --locked --
 * --print=native-static-libs. Exemplos em tests/conformance/rust_process.*.
 * Não requer a biblioteca dinâmica. Configure caminho físico absoluto UTF-8
 * da CLI em diretório local confiável e SHA-256 minúsculo obtido da origem
 * verificada. Executáveis PE64 .exe, ELF64 ou Mach-O 64 para x64 ou arm64.
 * Prazo de 1 a 30000 ms para validação, sondagem local e um único pedido.
 * Sem repetição após erro. O servidor pode ter recebido um POST no timeout.
 */
typedef struct {
    DslensView path;
    DslensView sha256;
    uint32_t timeout_ms;
} DslensProcess;
typedef struct { DslensBuffer value; DslensBuffer envelope; } DslensProcessOutput;

#ifdef __cplusplus
extern "C" {
#endif
/* Vistas, callback e status seguem dslens_client.h. Até 1 MiB de pedido
 * serializado e 16 MiB de resposta. Operações 0 detecção, 1 JSON, 2 XML,
 * 3 fonte. Saída exclusiva inicialmente zerada. value distingue ausência
 * de texto vazio. envelope preserva também o erro e os metadados.
 */
int32_t dslens_process_v1(DslensProcess config, uint32_t operation, DslensView first,
                         DslensView second, DslensObserver observer, DslensProcessOutput *out);
/* Libere ambos os buffers juntos, uma vez, com esta função do adaptador
 * estático. A função zera a saída e aceita NULL ou saída vazia. */
void dslens_process_free_v1(DslensProcessOutput *out);
#ifdef __cplusplus
}
#else
#include <string.h>
/* Executa detecção local. Erro ou expressão ausente retorna falso. */
static inline bool dslens_process_hasParserExpression(DslensProcess cfg, DslensView source) {
    DslensProcessOutput out = {{NULL, 0}, {NULL, 0}};
    DslensObserver quiet = {NULL, NULL};
    int32_t rc = dslens_process_v1(cfg, 0, source, dslens_view(NULL, 0), quiet, &out);
    bool ok = rc == 0 && out.value.len == 4 && memcmp(out.value.data, "true", 4) == 0;
    dslens_process_free_v1(&out);
    return ok;
}
/* Seleção de dado JSON em processo separado. */
static inline int32_t dslens_process_resolveDslData(DslensProcess cfg, DslensView data,
        DslensView path, DslensObserver observer, DslensProcessOutput *out) {
    return dslens_process_v1(cfg, 1, data, path, observer, out);
}
/* XML explícito. */
static inline int32_t dslens_process_resolveDslXml(DslensProcess cfg, DslensView data,
        DslensView path, DslensObserver observer, DslensProcessOutput *out) {
    return dslens_process_v1(cfg, 2, data, path, observer, out);
}
/* Fonte e opções em JSON conforme o perfil da CLI. */
static inline int32_t dslens_process_resolveParserExpression(DslensProcess cfg, DslensView source,
        DslensView options, DslensObserver observer, DslensProcessOutput *out) {
    return dslens_process_v1(cfg, 3, source, options, observer, out);
}
#endif
#endif
