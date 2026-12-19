// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#include "dslens_process.h"
#include <assert.h>

#define VIEW(s) dslens_view((s), sizeof(s) - 1)

/* Registra o código antes do retorno da CLI sem reter bytes emprestados. */
static void observe(DslensView code, DslensView level, void *context) {
    assert(level.len == 5 && !memcmp(level.data, "error", 5));
    assert(code.len == 12 && !memcmp(code.data, "INVALID_PATH", 12));
    ++*(int *)context;
}

/* Uso: consumer_process_c caminho-absoluto-da-cli sha256 */
int main(int argc, char **argv) {
    assert(argc == 3);
    DslensProcess cfg = {dslens_view(argv[1], strlen(argv[1])),
                         dslens_view(argv[2], strlen(argv[2])), 10000};
    DslensProcessOutput out = {{NULL, 0}, {NULL, 0}};
    DslensObserver quiet = {NULL, NULL};
    int count = 0;
    DslensObserver cb = {observe, &count};
    assert(dslens_process_hasParserExpression(cfg, VIEW("${'https://example.test'}.name")));
    assert(!dslens_process_hasParserExpression(cfg, VIEW("plain")));
    assert(!dslens_process_resolveDslData(cfg, VIEW("{\"name\":\"DSLens\"}"), VIEW(".name"), quiet, &out));
    assert(out.value.len == 6 && !memcmp(out.value.data, "DSLens", 6));
    assert(out.envelope.len && out.envelope.data[0] == '{');
    assert(dslens_process_resolveDslData(cfg, VIEW("{}"), VIEW(".a"), quiet, &out) == -1);
    dslens_process_free_v1(&out);
    assert(!out.value.data && !out.envelope.data);
    assert(dslens_process_resolveDslData(cfg, VIEW("{}"), VIEW("[x]"), cb, &out) == 1);
    assert(count == 1 && !out.value.data && out.envelope.len);
    dslens_process_free_v1(&out);
    assert(!dslens_process_resolveDslXml(cfg, VIEW("<a><v>12</v></a>"), VIEW(".v"), quiet, &out));
    assert(out.value.len == 2 && !memcmp(out.value.data, "12", 2));
    dslens_process_free_v1(&out);
    assert(!dslens_process_resolveParserExpression(cfg, VIEW("a\0b"), VIEW("{}"), quiet, &out));
    assert(out.value.len == 3 && !memcmp(out.value.data, "a\0b", 3));
    dslens_process_free_v1(&out);
    cfg.timeout_ms = 0;
    assert(dslens_process_resolveDslData(cfg, VIEW("{}"), VIEW(".a"), quiet, &out) == 2);
    dslens_process_free_v1(&out);
    dslens_process_free_v1(&out);
    return 0;
}
