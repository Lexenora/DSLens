// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#include "dslens_client.h"
#include <assert.h>
#include <string.h>

#define VIEW(s) dslens_view((s), sizeof(s) - 1)

/* O callback não retém as vistas e pode fazer uma nova detecção. */
static void observe(DslensView message, DslensView level, void *context) {
    assert(level.len == 5 && memcmp(level.data, "error", 5) == 0);
    assert(message.len == 12 && memcmp(message.data, "INVALID_PATH", 12) == 0);
    assert(!hasParserExpression(VIEW("plain")));
    ++*(int *)context;
}

/* Exemplo C11. O consumidor libera inclusive resultados de comprimento zero. */
int main(void) {
    DslensBuffer out = {NULL, 0};
    DslensObserver quiet = {NULL, NULL};
    int errors = 0;
    DslensObserver observer = {observe, &errors};
    assert(dslens_abi_version() == 1);
    assert(hasParserExpression(VIEW("${'https://example.test'}.name")));
    assert(!hasParserExpression(VIEW("\xff")));
    for (int i = 0; i < 100; ++i) {
        assert(resolveDslData(VIEW("{\"name\":\"DSLens\"}"), VIEW(".name"), quiet, &out) == 0);
        assert(out.len == 6 && memcmp(out.data, "DSLens", 6) == 0);
        assert(resolveDslData(VIEW("{}"), VIEW(".a"), quiet, &out) == -1);
        dslens_free_v1(&out);
        assert(!out.data && !out.len);
        assert(resolveDslData(VIEW("{}"), VIEW("[x]"), observer, &out) == 1);
        assert(!out.data && !out.len);
        assert(resolveDslData(VIEW("{}"), VIEW(".name"), quiet, &out) == 0 && !out.data);
        assert(resolveDslData(VIEW("{\"a\":\"\"}"), VIEW(".a"), quiet, &out) == 0);
        assert(out.data && !out.len);
        dslens_free_v1(&out);
        assert(resolveParserExpression(VIEW("a\0b"), VIEW(""), quiet, &out) == 0);
        assert(out.len == 3 && memcmp(out.data, "a\0b", 3) == 0);
        dslens_free_v1(&out);
        assert(resolveDslXml(VIEW("<a><v>12</v></a>"), VIEW(".v"), quiet, &out) == 0);
        assert(out.len == 2 && memcmp(out.data, "12", 2) == 0);
        dslens_free_v1(&out);
    }
    assert(errors == 100);
    assert(resolveDslData(dslens_view(NULL, 1), VIEW(".a"), quiet, &out) == -1);
    assert(resolveDslData(VIEW("{}"), VIEW(".a"), quiet, NULL) == -1);
    assert(resolveDslData(VIEW("\xff"), VIEW(".a"), quiet, &out) == 2);
    assert(resolveDslData(VIEW("{"), VIEW(".a"), quiet, &out) == 1);
    assert(resolveParserExpression(VIEW("plain"), VIEW("[]"), quiet, &out) == 2);
    assert(dslens_resolve_v1(99, VIEW(""), VIEW(""), quiet, &out) == 2);
    dslens_free_v1(&out);
    return 0;
}
