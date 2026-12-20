// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#ifndef DSLENS_CLIENT_H_INCLUDED
#define DSLENS_CLIENT_H_INCLUDED
#include "dslens.h"

/* Perfil síncrono de ligação direta da ABI 1. Use a biblioteca da mesma release.
 * Verifique o hash, formato e arquitetura da biblioteca antes de iniciar
 * o programa. Use diretório confiável e o par correspondente de cabeçalhos
 * e biblioteca. Veja tests/conformance/rust_clients.py para a compilação.
 * Vistas UTF-8 emprestadas, sem terminador. Até 1 MiB somando os argumentos.
 * Ponteiro nulo somente para comprimento zero. Não modifique durante a chamada.
 * O callback opcional recebe mensagem e nível (error ou warning) válidos apenas
 * na chamada. Não pode lançar exceção, liberar argumentos ou alterar a saída.
 */
typedef struct { const uint8_t *data; size_t len; } DslensView;
typedef void (*DslensNotify)(DslensView message, DslensView level, void *context);
typedef struct { DslensNotify notify; void *context; } DslensObserver;

#ifdef __cplusplus
extern "C" {
#endif
int32_t dslens_detect_v1(DslensView source);
int32_t dslens_resolve_v1(uint32_t kind, DslensView first, DslensView second,
                          DslensObserver observer, DslensBuffer *out);
#ifdef __cplusplus
}
#endif

/* Cria uma vista sem copiar. Informe bytes, inclusive para NUL embutido. */
static inline DslensView dslens_view(const char *data, size_t len) {
    DslensView value = { (const uint8_t *)data, len };
    return value;
}

/* O argumento de saída segue as mesmas regras de dslens_execute_v1.
 * Resultado textual em out. Em sucesso, data == NULL indica ausência e data
 * não nulo com len == 0 indica texto vazio. Libere com dslens_free_v1.
 * Códigos 0 sucesso, 1 falha, 2 uso, -1 descritor inválido, -2 falha interna.
 * Chamadas concorrentes usam descritores independentes. O protocolo completo
 * com metadados continua disponível por dslens_execute_v1.
 */
#ifndef __cplusplus
#include <stdbool.h>

/* Detecção sem rede. Retorna falso para entrada inválida. */
static inline bool hasParserExpression(DslensView source) {
    return dslens_detect_v1(source) == 1;
}

/* Dado estruturado em JSON UTF-8. Caminho em texto, sem aspas adicionais. */
static inline int32_t resolveDslData(DslensView data, DslensView path,
                                     DslensObserver callback, DslensBuffer *out) {
    return dslens_resolve_v1(1, data, path, callback, out);
}

/* XML explícito, sem detecção por prefixo. */
static inline int32_t resolveDslXml(DslensView xml, DslensView path,
                                    DslensObserver callback, DslensBuffer *out) {
    return dslens_resolve_v1(2, xml, path, callback, out);
}

/* Opções em objeto JSON ou vista vazia. HTTP opcional, origem explícita,
 * POST autorizado por allowPost, timeoutMs entre 1 e 30000. Sem repetição.
 */
static inline int32_t resolveParserExpression(DslensView source, DslensView options,
                                              DslensObserver callback, DslensBuffer *out) {
    return dslens_resolve_v1(3, source, options, callback, out);
}
#endif
#endif
