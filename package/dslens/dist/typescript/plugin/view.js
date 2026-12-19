// Não mover nós já montados nem ativar markup executável retornado por um loader.
function passive(node, depth = 0) {
    if (depth > 16)
        return false;
    if (node.nodeType === 3)
        return true;
    if (node.nodeType === 1) {
        const el = node;
        if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
            !['span', 'small', 'strong', 'em', 'b', 'i', 'mark'].includes(el.localName) ||
            el
                .getAttributeNames()
                .some((name) => ![
                'class',
                'title',
                'dir',
                'lang',
                'role',
                'aria-hidden',
                'aria-label',
            ].includes(name)))
            return false;
    }
    else if (node.nodeType !== 11 || 'host' in node)
        return false;
    for (let i = 0; i < node.childNodes.length; i++) {
        if (!passive(node.childNodes.item(i), depth + 1))
            return false;
    }
    return true;
}
function indicator(doc, factory) {
    const wrapper = doc.createElement('span');
    wrapper.setAttribute('aria-hidden', 'true');
    if (factory) {
        try {
            const node = factory(doc);
            if (node.parentNode === null &&
                !node.isConnected &&
                passive(node)) {
                wrapper.appendChild(node);
                if (wrapper.hasChildNodes()) {
                    wrapper.setAttribute('data-dslens-loader', 'custom');
                    return wrapper;
                }
            }
        }
        catch {
            // Uma fábrica inválida não impede a resolução independente da DSL.
        }
    }
    wrapper.setAttribute('data-dslens-loader', 'default');
    wrapper.textContent = '…';
    return wrapper;
}
/** Uma instância por par host/slot. O controlador mantém a identidade da execução. */
export class SlotView {
    constructor(host, slot) {
        this.host = host;
        this.slot = slot;
        this.attributes = new Map();
        this.loader = null;
        this.disposed = false;
        this.revision = 0;
        this.creatingLoader = false;
        this.fallback = Array.from(slot.childNodes);
    }
    write(key, value) {
        const previous = this.attributes.get(key);
        const current = this.host.getAttribute(key);
        const original = previous && current === previous.written ?
            previous.original
            : current;
        this.attributes.set(key, { original, written: value });
        if (current !== value)
            this.host.setAttribute(key, value);
    }
    release(key) {
        const change = this.attributes.get(key);
        this.attributes.delete(key);
        if (!change || this.host.getAttribute(key) !== change.written)
            return;
        if (change.original === null)
            this.host.removeAttribute(key);
        else
            this.host.setAttribute(key, change.original);
    }
    restore() {
        if (this.slot.childNodes.length === this.fallback.length &&
            this.fallback.every((node, i) => this.slot.childNodes.item(i) === node))
            return;
        const fragment = this.slot.ownerDocument.createDocumentFragment();
        for (const node of this.fallback)
            fragment.appendChild(node);
        this.slot.replaceChildren(fragment);
    }
    clear() {
        this.revision++;
        this.loader?.remove();
        this.loader = null;
        this.release('aria-busy');
    }
    begin(options, factory) {
        if (this.disposed)
            return;
        this.clear();
        const revision = this.revision;
        if (options.accessibility)
            this.write('aria-live', 'polite');
        else
            this.release('aria-live');
        this.write('data-dslens-state', 'loading');
        this.write('aria-busy', 'true');
        if (options.placeholder)
            this.restore();
        else
            this.slot.replaceChildren();
        if (!options.loading || revision !== this.revision)
            return;
        // Uma fábrica pode iniciar ou finalizar outra execução antes de retornar.
        // A chamada interna usa o indicador padrão e invalida a inserção antiga.
        const nested = this.creatingLoader;
        let loader;
        this.creatingLoader = true;
        try {
            loader = indicator(this.slot.ownerDocument, nested ? undefined : factory);
        }
        finally {
            this.creatingLoader = nested;
        }
        if (revision !== this.revision ||
            this.disposed ||
            this.slot.parentElement !== this.host)
            return;
        this.loader = loader;
        if (options.loadingPosition === 'before')
            this.slot.before(loader);
        else
            this.slot.after(loader);
    }
    success(value) {
        if (this.disposed)
            return;
        this.slot.replaceChildren(this.slot.ownerDocument.createTextNode(value));
        this.write('data-dslens-state', 'resolved');
        this.clear();
    }
    fail(mode = 'preserve', message = '[error]') {
        if (this.disposed)
            return;
        if (mode === 'empty')
            this.slot.replaceChildren();
        else if (mode === 'message')
            this.slot.replaceChildren(this.slot.ownerDocument.createTextNode(message));
        else
            this.restore();
        this.write('data-dslens-state', 'error');
        this.clear();
    }
    /** Sem contratos semânticos validados, nem ignore permite inferir o resultado. */
    unavailable(message) {
        this.fail(this.fallback.length ? 'preserve' : 'message', message);
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.clear();
        this.restore();
        for (const key of this.attributes.keys())
            this.release(key);
    }
}
//# sourceMappingURL=view.js.map