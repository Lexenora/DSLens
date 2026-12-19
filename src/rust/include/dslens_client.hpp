// Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#ifndef DSLENS_CLIENT_HPP_INCLUDED
#define DSLENS_CLIENT_HPP_INCLUDED
#include "dslens_client.h"
#include <functional>
#include <optional>
#include <string>
#include <string_view>

namespace dslens {
using Callback = std::function<void(std::string_view, std::string_view)>;
using Text = std::optional<std::string>;
namespace detail {
/** A vista é válida somente durante a chamada. */
inline DslensView view(std::string_view input) noexcept {
    return dslens_view(input.data(), input.size());
}

/** Contém as exceções do observador no lado C++. */
extern "C" inline void dslens_notify_cpp_v1(DslensView message, DslensView level,
                                            void *context) noexcept {
    try {
        (*static_cast<const Callback *>(context))(
            {reinterpret_cast<const char *>(message.data), message.len},
            {reinterpret_cast<const char *>(level.data), level.len});
    } catch (...) {}
}

/** Garante a liberação mesmo se a cópia do texto falhar. */
struct Owner {
    DslensBuffer value{};
    Owner() = default;
    Owner(const Owner &) = delete;
    Owner &operator=(const Owner &) = delete;
    ~Owner() { dslens_free_v1(&value); }
};

/** Executa sem estado compartilhado. Distingue valor vazio de ausência. */
inline Text resolve(uint32_t kind, std::string_view first, std::string_view second,
                    Callback &callback) {
    Owner output;
    const DslensObserver observer{callback ? dslens_notify_cpp_v1 : nullptr, &callback};
    const auto status = dslens_resolve_v1(kind, view(first), view(second), observer, &output.value);
    if (status != 0 || !output.value.data) return std::nullopt;
    return std::string(reinterpret_cast<const char *>(output.value.data), output.value.len);
}
} // namespace detail

/** C++17, ABI 1. Detecção síncrona sem rede. */
inline bool hasParserExpression(std::string_view source) noexcept {
    return dslens_detect_v1(detail::view(source)) == 1;
}

/** Seleciona em JSON UTF-8. Falha e ausência retornam nullopt. */
inline Text resolveDslData(std::string_view json, std::string_view path, Callback callback = {}) {
    return detail::resolve(1, json, path, callback);
}

/** Seleciona sobre XML explícito. */
inline Text resolveDslXml(std::string_view xml, std::string_view path, Callback callback = {}) {
    return detail::resolve(2, xml, path, callback);
}

/** Fonte e opções JSON. Permissões e prazo de rede conforme dslens_client.h. */
inline Text resolveParserExpression(std::string_view source, std::string_view options = {},
                                    Callback callback = {}) {
    return detail::resolve(3, source, options, callback);
}
} // namespace dslens
#endif
