// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#include "dslens_client.hpp"
#include <cassert>
#include <stdexcept>
#include <thread>
#include <vector>

using namespace dslens;
using namespace std::literals;

/** Exercita callbacks reentrantes e falha do observador em cada thread. */
static void exercise() {
    int errors = 0;
    auto callback = [&errors](std::string_view message, std::string_view level) {
        assert(level == "error" && message == "INVALID_PATH");
        assert(resolveParserExpression("local") == "local");
        ++errors;
        throw std::runtime_error("observer");
    };
    for (int i = 0; i < 100; ++i) {
        assert(resolveDslData(R"({"name":"DSLens"})", ".name") == "DSLens");
        assert(!resolveDslData("{}", "[x]", callback));
        assert(!resolveDslData("{}", ".name"));
        assert(resolveDslData(R"({"a":""})", ".a") == "");
        assert(resolveDslData(R"({"a":"x\u0000y"})", ".a") == "x\0y"s);
        assert(resolveDslXml("<a><v>12</v></a>", ".v") == "12");
        assert(resolveParserExpression("a\0b"sv) == "a\0b"s);
    }
    assert(errors == 100);
}

/** Exemplo C++17 sem transferência manual de propriedade. */
int main() {
    assert(dslens_abi_version() == 1);
    assert(hasParserExpression("${'https://example.test'}.name"));
    assert(!hasParserExpression("plain"));
    assert(!resolveParserExpression("plain", "[]"));
    assert(!resolveParserExpression(std::string(1024 * 1024 + 1, 'x')));
    const auto limit = resolveParserExpression(std::string(1024 * 1024, 'x'));
    assert(limit && limit->size() == 1024 * 1024);
    std::vector<std::thread> workers;
    for (int i = 0; i < 4; ++i) workers.emplace_back(exercise);
    for (auto &worker : workers) worker.join();
}
