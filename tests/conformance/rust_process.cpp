// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#include "dslens_process.hpp"
#include <cassert>
#include <stdexcept>
using namespace std::literals;

/** Exemplo C++17. A terceira entrada é a origem do servidor de teste local. */
int main(int argc, char **argv) {
    assert(argc == 4);
    const dslens::Process cli(argv[1], argv[2], 10000);
    std::string code;
    auto observe = [&code](std::string_view message, std::string_view level) {
        assert(level == "error");
        code = message;
        throw std::runtime_error("observer");
    };
    assert(cli.hasParserExpression("${'https://example.test'}.name"));
    assert(cli.resolveDslData(R"({"name":"DSLens"})", ".name") == "DSLens");
    assert(!cli.resolveDslData("{}", "[x]", observe) && code == "INVALID_PATH");
    assert(!cli.resolveDslData("{}", ".name"));
    assert(cli.resolveDslData(R"({"a":""})", ".a") == "");
    assert(cli.resolveDslXml("<a><v>12</v></a>", ".v") == "12");
    assert(cli.resolveParserExpression("a\0b"sv) == "a\0b"s);
    const std::string big(512 * 1024, 'z');
    assert(cli.resolveParserExpression(big) == big);
    assert(!cli.resolveParserExpression(std::string(1024 * 1024, 'z'), "{}", observe));
    assert(code == "INVALID_EXPRESSION");
    const dslens::Process mismatch(argv[1], std::string(64, '0'));
    assert(!mismatch.resolveParserExpression("private", "", observe));
    assert(code == "UNSUPPORTED_CAPABILITY");
    const dslens::Process relative("dslens-cli", argv[2]);
    code.clear();
    assert(!relative.resolveParserExpression("private", "", observe));
    assert(code == "UNSUPPORTED_CAPABILITY");

    const std::string origin(argv[3]);
    const auto options = "{\"allowedOrigin\":\"" + origin + "\",\"allowPost\":true,\"timeoutMs\":10000}";
    auto post = [&origin](const std::string &path) {
        return "$" + ("{\"" + origin + path + "\";request={\"method\":\"POST\"}}.key");
    };
    assert(cli.resolveParserExpression(post("/ok"), options) == "ok");
    assert(!cli.resolveParserExpression(post("/drop"), options, observe));
    assert(code == "FETCH_FAILED");
    const dslens::Process limited(argv[1], argv[2], 1500);
    assert(!limited.resolveParserExpression(post("/slow"), options, observe));
    assert(code == "TIMEOUT");
}
