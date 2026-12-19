/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
/** Só aceita a folha empacotada. Um bloqueio de CSP mantém o indicador textual. */
export function installStyles(doc, css, nonce) {
    try {
        const key = 'data-dslens-plugin-style';
        for (const style of Array.from(doc.querySelectorAll('style[' + key + ']'))) {
            if (style.sheet && style.textContent === css)
                return true;
        }
        if (!doc.head)
            return false;
        const style = doc.createElement('style');
        style.setAttribute(key, '');
        if (nonce)
            style.nonce = nonce;
        style.textContent = css;
        doc.head.append(style);
        if (style.sheet)
            return true;
        style.remove();
    }
    catch {
        /* A resolução dos dados independe da folha. */
    }
    return false;
}
//# sourceMappingURL=styles.js.map