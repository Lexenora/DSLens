// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#ifndef DSLENS_PROCESS_HPP_INCLUDED
#define DSLENS_PROCESS_HPP_INCLUDED
#include "dslens_client.hpp"
#include "dslens_process.h"
#include <utility>

namespace dslens {
/** Consumidor C++17 síncrono. Possui a configuração e transfere somente cópias. */
class Process {
    std::string path_, digest_;
    uint32_t timeout_;
    struct Result {
        DslensProcessOutput out{};
        Result() = default;
        Result(const Result &) = delete;
        Result &operator=(const Result &) = delete;
        ~Result() { dslens_process_free_v1(&out); }
    };

    /** A saída pertence ao adaptador estático até o fim da cópia. */
    Text run(uint32_t operation, std::string_view a, std::string_view b, Callback &callback) const {
        const DslensProcess cfg{detail::view(path_), detail::view(digest_), timeout_};
        const DslensObserver cb{callback ? detail::dslens_notify_cpp_v1 : nullptr, &callback};
        Result result;
        auto rc = dslens_process_v1(cfg, operation, detail::view(a), detail::view(b), cb, &result.out);
        const auto &value = result.out.value;
        if (rc != 0 || !value.data) return std::nullopt;
        return std::string(reinterpret_cast<const char *>(value.data), value.len);
    }
public:
    /** Recebe caminho físico absoluto, SHA-256 verificado e prazo total em ms. */
    Process(std::string path, std::string sha256, uint32_t timeout_ms = 30000)
        : path_(std::move(path)), digest_(std::move(sha256)), timeout_(timeout_ms) {}

    /** Detecta expressão sem rede. */
    bool hasParserExpression(std::string_view source) const {
        Callback quiet;
        return run(0, source, {}, quiet) == "true";
    }
    /** Seleciona sobre JSON UTF-8. */
    Text resolveDslData(std::string_view json, std::string_view path, Callback cb = {}) const {
        return run(1, json, path, cb);
    }
    /** Seleciona sobre XML explícito. */
    Text resolveDslXml(std::string_view xml, std::string_view path, Callback cb = {}) const {
        return run(2, xml, path, cb);
    }
    /** Executa a fonte uma vez com as opções JSON fornecidas. */
    Text resolveParserExpression(std::string_view source, std::string_view options = {},
                                 Callback cb = {}) const {
        return run(3, source, options, cb);
    }
};
}
#endif
