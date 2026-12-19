/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { trackRoot } from './controller.js';
import { inspectHost } from './host.js';
const marker = 'data-dslens-plugin';
const result = 'data-dslens-result';
const selector = '[data-dslens-plugin]';
const slot = '[data-dslens-result]';
const attributes = [
    marker,
    result,
    'data-dslens-expression',
    'data-dslens-options',
];
const limit = 128;
export function diagnostic(code) {
    const family = code === 'INVALID_OPTIONS' ? 'CONFIG'
        : code === 'INVALID_PIPELINE' ? 'PIPE'
            : code.startsWith('INVALID_') ? 'MARKUP'
                : code === 'FORMULAKIT_UNAVAILABLE' ? 'DEPENDENCY'
                    : code === 'TIMEOUT' || code === 'RESOLUTION_FAILED' ? 'RESOLVE'
                        : 'LIFECYCLE';
    return 'DSLENS_PLUGIN_' + family + '_' + code;
}
function currentDocument() {
    return typeof document === 'undefined' ? undefined : document;
}
function element(node) {
    return node.nodeType === 1;
}
function eachHost(root, visit) {
    if (element(root) && root.hasAttribute(marker))
        visit(root);
    if (element(root) || root.nodeType === 9 || root.nodeType === 11)
        root.querySelectorAll(selector).forEach(visit);
}
// Observar a subárvore não informa que a própria raiz saiu do DOM.
// Nos ancestrais interessam apenas as ligações até a raiz, sem varrer irmãos.
function watchBoundary(root, stop) {
    if (root.nodeType === 9 ||
        (root.nodeType === 11 && !('host' in root)))
        return;
    let connected = root.isConnected;
    let chain = new Set();
    const observer = new MutationObserver((records) => {
        if (!root.isConnected) {
            if (connected)
                stop();
            return;
        }
        if (!connected ||
            records.some((record) => Array.from(record.removedNodes).some((child) => chain.has(child))))
            bind();
    });
    function bind() {
        observer.disconnect();
        chain = new Set();
        connected = root.isConnected;
        if (!connected) {
            // Uma raiz explícita pode ser registrada antes da montagem.
            if (root.ownerDocument)
                observer.observe(root.ownerDocument, {
                    childList: true,
                    subtree: true,
                });
            return;
        }
        let node = root;
        while (node && !chain.has(node)) {
            chain.add(node);
            if (node.parentNode) {
                node = node.parentNode;
                observer.observe(node, { childList: true });
            }
            else if (node.nodeType === 11 && 'host' in node)
                node = node.host;
            else
                break;
        }
    }
    bind();
    return observer;
}
export function createLifecycle(controller) {
    const watches = new Map();
    const pending = new Map();
    const roots = new WeakMap();
    // Uma chamada por ref pode preceder a entrega do registro de inserção.
    const manual = new WeakMap();
    function snapshot(host) {
        return attributes.map((name) => host.getAttribute(name));
    }
    function dispose(target) {
        const host = 'element' in target ? target.element : target;
        manual.delete(host);
        roots.delete(host);
        pending.delete(host);
        controller.dispose(host);
    }
    function process(target, options) {
        return start(target, options, false);
    }
    function start(target, options, automatic) {
        const task = controller.process(target, options);
        // Não ler getters em descritores que o controlador já recusou.
        try {
            const host = 'element' in target ?
                Object.getOwnPropertyDescriptor(target, 'element')
                    ?.value
                : target;
            const state = controller.getState(host);
            if (!automatic && state !== 'idle' && state !== 'disposed') {
                const owner = host.querySelector(':scope > ' + slot);
                if (owner)
                    manual.set(host, { slot: owner, values: snapshot(host) });
            }
            if ((state === 'queued' || state === 'loading') &&
                pending.get(host)?.task !== task) {
                const owners = new Set(Array.from(watches.keys()).filter((key) => key.contains(host)));
                pending.set(host, { task, owners });
                roots.set(host, trackRoot(host));
                const clear = () => {
                    if (pending.get(host)?.task === task)
                        pending.delete(host);
                };
                void task.then(clear, clear);
            }
        }
        catch {
            /* O controlador devolve o diagnóstico da entrada inválida. */
        }
        return task;
    }
    function run(host) {
        if (roots.has(host) && roots.get(host)?.() === false)
            dispose(host);
        const ref = manual.get(host);
        if (ref) {
            const same = inspectHost(host, controller.getConfig(), {}, 'manual');
            if (same.ok &&
                same.slot === ref.slot &&
                snapshot(host).every((value, i) => value === ref.values[i]))
                return;
            manual.delete(host);
        }
        const inspected = inspectHost(host, controller.getConfig());
        if (inspected.ok && !inspected.options.observe) {
            if (pending.has(host))
                dispose(host);
            return;
        }
        return start(host, undefined, true);
    }
    async function scan(root = currentDocument()) {
        const tasks = [];
        if (root)
            eachHost(root, (host) => tasks.push(process(host)));
        const counts = { resolved: 0, error: 0, disposed: 0 };
        const diagnostics = [];
        (await Promise.all(tasks)).forEach((entry, index) => {
            counts[entry.state]++;
            if (entry.state !== 'resolved')
                diagnostics.push(Object.freeze({ index, code: diagnostic(entry.code) }));
        });
        return Object.freeze({
            total: tasks.length,
            ...counts,
            diagnostics: Object.freeze(diagnostics),
        });
    }
    function covered(host) {
        for (const root of watches.keys())
            if (root.contains(host))
                return true;
        return false;
    }
    function disconnect(root) {
        for (const [key, watch] of watches) {
            if (root && key !== root)
                continue;
            watches.delete(key);
            watch.observer.disconnect();
            watch.boundary?.disconnect();
            key.removeEventListener('DOMContentLoaded', watch.ready);
            watch.queue.clear();
        }
        for (const [host, { owners }] of pending)
            if ((!root || owners.delete(root) || root.contains(host)) &&
                !covered(host) &&
                ['queued', 'loading'].includes(controller.getState(host)))
                dispose(host);
    }
    function observe(root = currentDocument()) {
        if (!root ||
            ![1, 9, 11].includes(root.nodeType) ||
            typeof MutationObserver === 'undefined')
            return false;
        return attach(root);
    }
    function attach(root) {
        if (watches.has(root))
            return true;
        const queue = new Set();
        function flush() {
            if (watches.get(root) !== watch)
                return;
            for (const host of queue) {
                if (!root.contains(host)) {
                    if (!covered(host) || roots.get(host)?.() === false)
                        dispose(host);
                }
                else if (!host.hasAttribute(marker))
                    dispose(host);
                else
                    run(host);
            }
            queue.clear();
        }
        function enqueue(host) {
            queue.add(host);
            if (queue.size >= limit)
                flush();
        }
        function ready() {
            eachHost(root, enqueue);
            flush();
        }
        function slotOwner(node) {
            const owner = node?.closest(slot)?.parentElement;
            if (owner?.hasAttribute(marker) && root.contains(owner))
                enqueue(owner);
        }
        const observer = new MutationObserver((records) => {
            for (const record of records) {
                const node = record.target;
                if (record.type === 'attributes' && element(node)) {
                    if (node.hasAttribute(marker) ||
                        record.attributeName === marker)
                        enqueue(node);
                    if (record.attributeName === result &&
                        node.parentElement?.hasAttribute(marker) &&
                        root.contains(node.parentElement))
                        enqueue(node.parentElement);
                    slotOwner(node.parentElement);
                    continue;
                }
                // Indicadores e texto do próprio plugin não possuem marcas de host ou slot.
                for (const list of [record.removedNodes, record.addedNodes])
                    list.forEach((child) => {
                        if (!element(child))
                            return;
                        eachHost(child, enqueue);
                        if (child.hasAttribute(result) &&
                            element(node) &&
                            node.hasAttribute(marker))
                            enqueue(node);
                        if (child.matches(selector + ',' + slot) ||
                            child.querySelector(selector + ',' + slot))
                            slotOwner(element(node) ? node : null);
                    });
            }
            flush();
        });
        const boundary = watchBoundary(root, () => disconnect(root));
        const watch = { observer, queue, ready, boundary };
        observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: attributes,
        });
        watches.set(root, watch);
        if (root.nodeType === 9 &&
            root.readyState === 'loading')
            root.addEventListener('DOMContentLoaded', ready, {
                once: true,
            });
        ready();
        return true;
    }
    return Object.freeze({
        ...controller,
        process,
        dispose,
        scan,
        observe,
        disconnect,
    });
}
//# sourceMappingURL=lifecycle.js.map