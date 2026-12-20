/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
(() => {
  // src/ts/plugin/global.ts
  function own(target, key) {
    return Object.getOwnPropertyDescriptor(target, key)?.value;
  }
  function compatible(candidate, version) {
    if (!candidate || typeof candidate !== "object" || own(candidate, "version") !== version)
      return false;
    return [
      "resolveParserExpression",
      "resolveDslData",
      "parseDslExpression",
      "hasParserExpression",
      "toDslResult"
    ].every((name) => typeof own(candidate, name) === "function");
  }
  function warn() {
    try {
      console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");
    } catch {
    }
  }
  function registerGlobal(version, create) {
    function start() {
      try {
        const core = own(globalThis, "DSLens");
        if (!compatible(core, version)) return false;
        if ("browserPlugin" in core) {
          const current = own(core, "browserPlugin");
          return !!current && typeof current === "object" && [
            "process",
            "scan",
            "observe",
            "disconnect",
            "dispose",
            "configure",
            "registerLoader",
            "getConfig",
            "getLoaders",
            "getState",
            "getFormulaKitProvenance"
          ].every((key) => typeof own(current, key) === "function");
        }
        const plugin = create(core.resolveParserExpression);
        Object.defineProperty(core, "browserPlugin", {
          value: plugin,
          enumerable: true,
          configurable: true
        });
        plugin.observe();
        return true;
      } catch {
        return false;
      }
    }
    if (start()) return true;
    warn();
    const script = document.currentScript;
    if (script) {
      const retry = () => {
        if (start()) script.removeEventListener("dslens:init", retry);
        else warn();
      };
      script.addEventListener("dslens:init", retry);
    }
    return false;
  }

  // src/ts/plugin/pipeline.ts
  var forbidden = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
  var invalid = Symbol("invalid-pipeline");
  var Parser = class {
    constructor(source) {
      this.source = source;
      this.cursor = 0;
      this.calls = 0;
      this.values = 0;
    }
    parse() {
      const root = this.call(1);
      this.space();
      if (this.cursor !== this.source.length) throw invalid;
      return root;
    }
    parseObject() {
      const value = this.literal(1);
      this.space();
      if (this.cursor !== this.source.length || !value || typeof value !== "object" || Array.isArray(value))
        throw invalid;
      return value;
    }
    space() {
      while (/[ \t\r\n]/.test(this.source.charAt(this.cursor)))
        this.cursor++;
    }
    take(token) {
      this.space();
      if (!this.source.startsWith(token, this.cursor)) return false;
      this.cursor += token.length;
      return true;
    }
    expect(token) {
      if (!this.take(token)) throw invalid;
    }
    match(pattern) {
      pattern.lastIndex = this.cursor;
      const token = pattern.exec(this.source);
      if (!token) throw invalid;
      this.cursor = pattern.lastIndex;
      return token[0];
    }
    call(depth) {
      if (depth > 12 || ++this.calls > 32) throw invalid;
      this.expect("$.");
      const name = this.match(/[\p{ID_Start}_][\p{ID_Continue}_]*/uy);
      if (name.length > 128 || forbidden.has(name)) throw invalid;
      this.expect("(");
      const args = [];
      if (!this.take(")")) {
        do {
          if (args.length >= 16) throw invalid;
          if (this.take("@")) {
            args.push(Object.freeze({ kind: "input" }));
          } else if (this.source.startsWith("$.", this.cursor)) {
            args.push(this.call(depth + 1));
          } else {
            const value = this.literal(1);
            args.push(Object.freeze({ kind: "literal", value }));
          }
        } while (this.take(","));
        this.expect(")");
      }
      return Object.freeze({
        kind: "call",
        name,
        args: Object.freeze(args)
      });
    }
    string() {
      const raw = this.match(
        /"(?:[^"\\\u0000-\u001f]|\\["\\/bfnrt]|\\u[\da-fA-F]{4})*"/y
      );
      return JSON.parse(raw);
    }
    // Os limites valem durante a leitura, inclusive dentro de objetos e listas.
    // Em JSON, "@" e "$." nunca introduzem avaliação.
    literal(depth) {
      if (depth > 12 || ++this.values > 256) throw invalid;
      if (this.take("[")) {
        const items = [];
        if (!this.take("]")) {
          do {
            items.push(this.literal(depth + 1));
          } while (this.take(","));
          this.expect("]");
        }
        return Object.freeze(items);
      }
      if (this.take("{")) {
        const record = /* @__PURE__ */ Object.create(null);
        if (!this.take("}")) {
          do {
            this.space();
            const key = this.string();
            if (forbidden.has(key) || Object.prototype.hasOwnProperty.call(record, key))
              throw invalid;
            this.expect(":");
            record[key] = this.literal(depth + 1);
          } while (this.take(","));
          this.expect("}");
        }
        return Object.freeze(record);
      }
      if (this.source[this.cursor] === '"') return this.string();
      if (this.take("null")) return null;
      if (this.take("true")) return true;
      if (this.take("false")) return false;
      const number = Number(
        this.match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y)
      );
      if (!Number.isFinite(number)) throw invalid;
      return number;
    }
  };
  function parseOptionsObject(source) {
    if (!source.length || source.length > 16384) return null;
    try {
      return new Parser(source).parseObject();
    } catch (reason) {
      if (reason === invalid) return null;
      throw reason;
    }
  }
  function parsePipeline(source) {
    if (typeof source !== "string" || !source.length || source.length > 4096)
      return null;
    try {
      return new Parser(source).parse();
    } catch (reason) {
      if (reason === invalid) return null;
      throw reason;
    }
  }

  // src/ts/plugin/host.ts
  var defaults = Object.freeze({
    placeholder: true,
    loading: true,
    loadingPosition: "after",
    loader: "default",
    pipeline: null,
    timeoutMs: 3e4,
    errorMode: "preserve",
    observe: true,
    accessibility: false,
    formulaKitPolicy: "ignore",
    formulaKitFallback: "[error]"
  });
  function error(code) {
    return { ok: false, code };
  }
  function loaderName(value) {
    return typeof value === "string" && /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value) && value !== "constructor" && value !== "prototype";
  }
  function valid(key, value) {
    switch (key) {
      case "loading":
      case "placeholder":
      case "observe":
      case "accessibility":
        return typeof value === "boolean";
      case "loadingPosition":
        return value === "before" || value === "after";
      case "loader":
        return loaderName(value);
      case "timeoutMs":
        return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= 6e4;
      case "errorMode":
        return value === "preserve" || value === "empty" || value === "message";
      case "formulaKitPolicy":
        return value === "fail" || value === "ignore";
      case "formulaKitFallback":
        return typeof value === "string" && value.length <= 4096;
      default:
        return false;
    }
  }
  function resolveOptions(attribute, global = {}, manual = {}) {
    try {
      const host = attribute === null ? {} : parseOptionsObject(attribute);
      const result2 = { ...defaults };
      let pipeline = null;
      for (const layer of [global, host, manual]) {
        if (!layer || typeof layer !== "object" || Array.isArray(layer))
          return error("INVALID_OPTIONS");
        const proto = Object.getPrototypeOf(layer);
        if (proto !== null && Object.getPrototypeOf(proto) !== null)
          return error("INVALID_OPTIONS");
        for (const key of Reflect.ownKeys(layer)) {
          if (typeof key !== "string") return error("INVALID_OPTIONS");
          const entry = Object.getOwnPropertyDescriptor(layer, key);
          if (!entry?.enumerable || !Object.prototype.hasOwnProperty.call(entry, "value"))
            return error("INVALID_OPTIONS");
          const value = entry.value;
          if (key === "pipeline") {
            pipeline = value === null ? null : parsePipeline(value);
            if (value !== null && !pipeline)
              return error("INVALID_PIPELINE");
          } else if (!valid(key, value))
            return error("INVALID_OPTIONS");
          Object.defineProperty(result2, key, { value });
        }
      }
      return Object.freeze({
        ok: true,
        options: Object.freeze(result2),
        pipeline
      });
    } catch {
      return error("INVALID_OPTIONS");
    }
  }
  function span(element2) {
    return element2.localName === "span" && element2.namespaceURI === "http://www.w3.org/1999/xhtml";
  }
  function inspectHost(element2, global, manual, expression) {
    try {
      if (!span(element2) || !element2.hasAttribute("data-dslens-plugin") || element2.hasAttribute("data-dslens-result"))
        return error("INVALID_HOST");
      if (element2.parentElement?.closest("[data-dslens-result]"))
        return error("INVALID_HOST");
      const slots = element2.querySelectorAll(
        ":scope > [data-dslens-result]"
      );
      const slot2 = slots.item(0);
      if (slots.length !== 1 || !slot2 || !span(slot2) || slot2.hasAttribute("data-dslens-plugin") || slot2.querySelector("[data-dslens-plugin], [data-dslens-result]"))
        return error("INVALID_SLOT");
      const source = expression === void 0 ? element2.getAttribute("data-dslens-expression") : expression;
      if (typeof source !== "string" || !source.trim())
        return error("INVALID_EXPRESSION");
      const settings = resolveOptions(
        element2.getAttribute("data-dslens-options"),
        global,
        manual
      );
      if (!settings.ok) return settings;
      return Object.freeze({ ...settings, slot: slot2, expression: source });
    } catch {
      return error("INVALID_HOST");
    }
  }

  // src/ts/plugin/view.ts
  function passive(node, depth = 0) {
    if (depth > 16) return false;
    if (node.nodeType === 3) return true;
    if (node.nodeType === 1) {
      const el = node;
      if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !["span", "small", "strong", "em", "b", "i", "mark"].includes(
        el.localName
      ) || el.getAttributeNames().some(
        (name) => ![
          "class",
          "title",
          "dir",
          "lang",
          "role",
          "aria-hidden",
          "aria-label"
        ].includes(name)
      ))
        return false;
    } else if (node.nodeType !== 11 || "host" in node) return false;
    for (let i = 0; i < node.childNodes.length; i++) {
      if (!passive(node.childNodes.item(i), depth + 1)) return false;
    }
    return true;
  }
  function indicator(doc, factory) {
    const wrapper = doc.createElement("span");
    wrapper.setAttribute("aria-hidden", "true");
    if (factory) {
      try {
        const node = factory(doc);
        if (node.parentNode === null && !node.isConnected && passive(node)) {
          wrapper.appendChild(node);
          if (wrapper.hasChildNodes()) {
            wrapper.setAttribute("data-dslens-loader", "custom");
            return wrapper;
          }
        }
      } catch {
      }
    }
    wrapper.setAttribute("data-dslens-loader", "default");
    wrapper.textContent = "\u2026";
    return wrapper;
  }
  var SlotView = class {
    constructor(host, slot2) {
      this.host = host;
      this.slot = slot2;
      this.attributes = /* @__PURE__ */ new Map();
      this.loader = null;
      this.disposed = false;
      this.revision = 0;
      this.creatingLoader = false;
      this.fallback = Array.from(slot2.childNodes);
    }
    write(key, value) {
      const previous = this.attributes.get(key);
      const current = this.host.getAttribute(key);
      const original = previous && current === previous.written ? previous.original : current;
      this.attributes.set(key, { original, written: value });
      if (current !== value) this.host.setAttribute(key, value);
    }
    release(key) {
      const change = this.attributes.get(key);
      this.attributes.delete(key);
      if (!change || this.host.getAttribute(key) !== change.written)
        return;
      if (change.original === null) this.host.removeAttribute(key);
      else this.host.setAttribute(key, change.original);
    }
    restore() {
      if (this.slot.childNodes.length === this.fallback.length && this.fallback.every(
        (node, i) => this.slot.childNodes.item(i) === node
      ))
        return;
      const fragment = this.slot.ownerDocument.createDocumentFragment();
      for (const node of this.fallback) fragment.appendChild(node);
      this.slot.replaceChildren(fragment);
    }
    clear() {
      this.revision++;
      this.loader?.remove();
      this.loader = null;
      this.release("aria-busy");
    }
    begin(options, factory) {
      if (this.disposed) return;
      this.clear();
      const revision = this.revision;
      if (options.accessibility) this.write("aria-live", "polite");
      else this.release("aria-live");
      this.write("data-dslens-state", "loading");
      this.write("aria-busy", "true");
      if (options.placeholder) this.restore();
      else this.slot.replaceChildren();
      if (!options.loading || revision !== this.revision) return;
      const nested = this.creatingLoader;
      let loader;
      this.creatingLoader = true;
      try {
        loader = indicator(
          this.slot.ownerDocument,
          nested ? void 0 : factory
        );
      } finally {
        this.creatingLoader = nested;
      }
      if (revision !== this.revision || this.disposed || this.slot.parentElement !== this.host)
        return;
      this.loader = loader;
      if (options.loadingPosition === "before")
        this.slot.before(loader);
      else this.slot.after(loader);
    }
    success(value) {
      if (this.disposed) return;
      this.slot.replaceChildren(
        this.slot.ownerDocument.createTextNode(value)
      );
      this.write("data-dslens-state", "resolved");
      this.clear();
    }
    fail(mode = "preserve", message = "[error]") {
      if (this.disposed) return;
      if (mode === "empty") this.slot.replaceChildren();
      else if (mode === "message")
        this.slot.replaceChildren(
          this.slot.ownerDocument.createTextNode(message)
        );
      else this.restore();
      this.write("data-dslens-state", "error");
      this.clear();
    }
    /** Sem contratos semânticos validados, nem ignore permite inferir o resultado. */
    unavailable(message) {
      this.fail(this.fallback.length ? "preserve" : "message", message);
    }
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.clear();
      this.restore();
      for (const key of this.attributes.keys()) this.release(key);
    }
  };

  // src/ts/plugin/controller.ts
  function failure(code) {
    return Object.freeze({
      state: code === "DISPOSED" || code === "SUPERSEDED" || code === "DETACHED" ? "disposed" : "error",
      code
    });
  }
  function input(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new TypeError();
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && Object.getPrototypeOf(proto) !== null)
      throw new TypeError();
    const copy = /* @__PURE__ */ Object.create(null);
    for (const key of Reflect.ownKeys(value)) {
      const item = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== "string" || !item?.enumerable || !Object.prototype.hasOwnProperty.call(item, "value"))
        throw new TypeError();
      copy[key] = item.value;
    }
    return copy;
  }
  function trackRoot(element2) {
    const owner = element2.ownerDocument;
    let root = element2.getRootNode();
    return () => {
      if (element2.ownerDocument !== owner) return false;
      const current = element2.getRootNode();
      if (current === root) return true;
      if (root.nodeType !== 1 || current !== owner || !root.contains(element2))
        return false;
      root = current;
      return true;
    };
  }
  function createController(resolve) {
    const active = /* @__PURE__ */ new WeakMap();
    const disposed = /* @__PURE__ */ new WeakSet();
    const loaders = /* @__PURE__ */ new Map();
    let config = defaults;
    let revision = 0;
    let sequence = 0;
    function configure(options) {
      const parsed = resolveOptions(null, config, options);
      if (!parsed.ok) return false;
      config = parsed.options;
      return true;
    }
    function registerLoader(name, factory) {
      if (!loaderName(name) || name === "default" || typeof factory !== "function")
        return false;
      if (loaders.get(name) !== factory) {
        loaders.set(name, factory);
        revision++;
      }
      return true;
    }
    function dispose(target) {
      const element2 = "element" in target ? target.element : target;
      const current = active.get(element2);
      if (!current) return;
      active.delete(element2);
      disposed.add(element2);
      current.view.dispose();
      current.abort.abort();
    }
    async function execute(element2, current, host, attached, factory) {
      const { view, abort, token } = current;
      const { options, expression, slot: slot2 } = host;
      const owns = () => active.get(element2)?.token === token;
      const outdated = () => failure(active.has(element2) ? "SUPERSEDED" : "DISPOSED");
      const detached = () => !attached() || slot2.parentElement !== element2;
      if (!owns()) return outdated();
      if (detached()) {
        dispose(element2);
        return failure("DETACHED");
      }
      current.state = "loading";
      let timedOut = false;
      let interrupt;
      const stopped = new Promise((accept) => {
        interrupt = () => accept(null);
      });
      abort.signal.addEventListener("abort", interrupt, { once: true });
      const timer = setTimeout(() => {
        timedOut = true;
        abort.abort();
      }, options.timeoutMs);
      try {
        view.begin(options, factory);
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        const value = await Promise.race([
          stopped,
          resolve(expression, {
            signal: abort.signal,
            timeoutMs: options.timeoutMs
          })
        ]);
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        if (timedOut || typeof value !== "string") {
          current.state = "error";
          view.fail(options.errorMode);
          return failure(timedOut ? "TIMEOUT" : "RESOLUTION_FAILED");
        }
        if (host.pipeline) {
          current.state = "error";
          view.unavailable(options.formulaKitFallback);
          return failure("FORMULAKIT_UNAVAILABLE");
        }
        current.state = "resolved";
        view.success(value);
        return Object.freeze({ state: "resolved", value });
      } catch {
        if (!owns()) return outdated();
        if (detached()) {
          dispose(element2);
          return failure("DETACHED");
        }
        current.state = "error";
        view.fail(options.errorMode);
        return failure(timedOut ? "TIMEOUT" : "RESOLUTION_FAILED");
      } finally {
        clearTimeout(timer);
        abort.signal.removeEventListener("abort", interrupt);
      }
    }
    function process(target, options = {}) {
      let element2;
      try {
        if (!target || typeof target !== "object")
          return Promise.resolve(failure("INVALID_HOST"));
        const descriptor = "element" in target ? input(target) : null;
        element2 = descriptor ? descriptor.element : target;
        if (!element2 || typeof element2 !== "object")
          return Promise.resolve(failure("INVALID_HOST"));
        if (descriptor && Object.keys(descriptor).some(
          (key) => !["element", "expression", "options"].includes(key)
        ))
          throw new TypeError();
        const manual = input(options);
        const force = manual.force;
        if ("force" in manual && typeof force !== "boolean")
          throw new TypeError();
        delete manual.force;
        const local = descriptor && "options" in descriptor ? input(descriptor.options) : {};
        const checked = resolveOptions(null, local);
        if (!checked.ok) {
          dispose(element2);
          return Promise.resolve(failure(checked.code));
        }
        const host = inspectHost(
          element2,
          config,
          { ...local, ...manual },
          descriptor?.expression
        );
        if (!host.ok) {
          dispose(element2);
          return Promise.resolve(failure(host.code));
        }
        const old = active.get(element2);
        const identity = JSON.stringify([
          host.expression,
          host.options,
          "unavailable",
          revision
        ]);
        const same = old?.view.slot === host.slot;
        if (same && !force && old.identity === identity)
          return old.result;
        const view = same ? old.view : new SlotView(element2, host.slot);
        const attached = trackRoot(element2);
        const factory = loaders.get(host.options.loader);
        const owner = element2;
        const current = {
          view,
          identity,
          token: ++sequence,
          abort: new AbortController(),
          state: "queued",
          result: Promise.resolve().then(
            () => execute(owner, current, host, attached, factory)
          )
        };
        active.set(owner, current);
        disposed.delete(owner);
        if (!same) old?.view.dispose();
        old?.abort.abort();
        return current.result;
      } catch {
        if (element2 && active.has(element2)) dispose(element2);
        return Promise.resolve(failure("INVALID_OPTIONS"));
      }
    }
    return Object.freeze({
      configure,
      registerLoader,
      process,
      dispose,
      getConfig: () => config,
      getLoaders: () => Object.freeze(["default", ...loaders.keys()]),
      getState: (element2) => active.get(element2)?.state ?? (disposed.has(element2) ? "disposed" : "idle")
    });
  }

  // src/ts/plugin/lifecycle.ts
  var marker = "data-dslens-plugin";
  var result = "data-dslens-result";
  var selector = "[data-dslens-plugin]";
  var slot = "[data-dslens-result]";
  var attributes = [
    marker,
    result,
    "data-dslens-expression",
    "data-dslens-options"
  ];
  var limit = 128;
  function diagnostic(code) {
    const family = code === "INVALID_OPTIONS" ? "CONFIG" : code === "INVALID_PIPELINE" ? "PIPE" : code.startsWith("INVALID_") ? "MARKUP" : code === "FORMULAKIT_UNAVAILABLE" ? "DEPENDENCY" : code === "TIMEOUT" || code === "RESOLUTION_FAILED" ? "RESOLVE" : "LIFECYCLE";
    return "DSLENS_PLUGIN_" + family + "_" + code;
  }
  function currentDocument() {
    return typeof document === "undefined" ? void 0 : document;
  }
  function element(node) {
    return node.nodeType === 1;
  }
  function eachHost(root, visit) {
    if (element(root) && root.hasAttribute(marker)) visit(root);
    if (element(root) || root.nodeType === 9 || root.nodeType === 11)
      root.querySelectorAll(selector).forEach(visit);
  }
  function watchBoundary(root, stop) {
    if (root.nodeType === 9 || root.nodeType === 11 && !("host" in root))
      return;
    let connected = root.isConnected;
    let chain = /* @__PURE__ */ new Set();
    const observer = new MutationObserver((records) => {
      if (!root.isConnected) {
        if (connected) stop();
        return;
      }
      if (!connected || records.some(
        (record) => Array.from(record.removedNodes).some(
          (child) => chain.has(child)
        )
      ))
        bind();
    });
    function bind() {
      observer.disconnect();
      chain = /* @__PURE__ */ new Set();
      connected = root.isConnected;
      if (!connected) {
        if (root.ownerDocument)
          observer.observe(root.ownerDocument, {
            childList: true,
            subtree: true
          });
        return;
      }
      let node = root;
      while (node && !chain.has(node)) {
        chain.add(node);
        if (node.parentNode) {
          node = node.parentNode;
          observer.observe(node, { childList: true });
        } else if (node.nodeType === 11 && "host" in node)
          node = node.host;
        else break;
      }
    }
    bind();
    return observer;
  }
  function createLifecycle(controller) {
    const watches = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    const roots = /* @__PURE__ */ new WeakMap();
    const manual = /* @__PURE__ */ new WeakMap();
    function snapshot(host) {
      return attributes.map((name) => host.getAttribute(name));
    }
    function dispose(target) {
      const host = "element" in target ? target.element : target;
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
      try {
        const host = "element" in target ? Object.getOwnPropertyDescriptor(target, "element")?.value : target;
        const state = controller.getState(host);
        if (!automatic && state !== "idle" && state !== "disposed") {
          const owner = host.querySelector(":scope > " + slot);
          if (owner)
            manual.set(host, { slot: owner, values: snapshot(host) });
        }
        if ((state === "queued" || state === "loading") && pending.get(host)?.task !== task) {
          const owners = new Set(
            Array.from(watches.keys()).filter(
              (key) => key.contains(host)
            )
          );
          pending.set(host, { task, owners });
          roots.set(host, trackRoot(host));
          const clear = () => {
            if (pending.get(host)?.task === task) pending.delete(host);
          };
          void task.then(clear, clear);
        }
      } catch {
      }
      return task;
    }
    function run(host) {
      if (roots.has(host) && roots.get(host)?.() === false)
        dispose(host);
      const ref = manual.get(host);
      if (ref) {
        const same = inspectHost(
          host,
          controller.getConfig(),
          {},
          "manual"
        );
        if (same.ok && same.slot === ref.slot && snapshot(host).every((value, i) => value === ref.values[i]))
          return;
        manual.delete(host);
      }
      const inspected = inspectHost(host, controller.getConfig());
      if (inspected.ok && !inspected.options.observe) {
        if (pending.has(host)) dispose(host);
        return;
      }
      return start(host, void 0, true);
    }
    async function scan(root = currentDocument()) {
      const tasks = [];
      if (root) eachHost(root, (host) => tasks.push(process(host)));
      const counts = { resolved: 0, error: 0, disposed: 0 };
      const diagnostics = [];
      (await Promise.all(tasks)).forEach((entry, index) => {
        counts[entry.state]++;
        if (entry.state !== "resolved")
          diagnostics.push(
            Object.freeze({ index, code: diagnostic(entry.code) })
          );
      });
      return Object.freeze({
        total: tasks.length,
        ...counts,
        diagnostics: Object.freeze(diagnostics)
      });
    }
    function covered(host) {
      for (const root of watches.keys())
        if (root.contains(host)) return true;
      return false;
    }
    function disconnect(root) {
      for (const [key, watch] of watches) {
        if (root && key !== root) continue;
        watches.delete(key);
        watch.observer.disconnect();
        watch.boundary?.disconnect();
        key.removeEventListener("DOMContentLoaded", watch.ready);
        watch.queue.clear();
      }
      for (const [host, { owners }] of pending)
        if ((!root || owners.delete(root) || root.contains(host)) && !covered(host) && ["queued", "loading"].includes(controller.getState(host)))
          dispose(host);
    }
    function observe(root = currentDocument()) {
      if (!root || ![1, 9, 11].includes(root.nodeType) || typeof MutationObserver === "undefined")
        return false;
      return attach(root);
    }
    function attach(root) {
      if (watches.has(root)) return true;
      const queue = /* @__PURE__ */ new Set();
      function flush() {
        if (watches.get(root) !== watch) return;
        for (const host of queue) {
          if (!root.contains(host)) {
            if (!covered(host) || roots.get(host)?.() === false)
              dispose(host);
          } else if (!host.hasAttribute(marker)) dispose(host);
          else run(host);
        }
        queue.clear();
      }
      function enqueue(host) {
        queue.add(host);
        if (queue.size >= limit) flush();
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
          if (record.type === "attributes" && element(node)) {
            if (node.hasAttribute(marker) || record.attributeName === marker)
              enqueue(node);
            if (record.attributeName === result && node.parentElement?.hasAttribute(marker) && root.contains(node.parentElement))
              enqueue(node.parentElement);
            slotOwner(node.parentElement);
            continue;
          }
          for (const list of [record.removedNodes, record.addedNodes])
            list.forEach((child) => {
              if (!element(child)) return;
              eachHost(child, enqueue);
              if (child.hasAttribute(result) && element(node) && node.hasAttribute(marker))
                enqueue(node);
              if (child.matches(selector + "," + slot) || child.querySelector(selector + "," + slot))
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
        attributeFilter: attributes
      });
      watches.set(root, watch);
      if (root.nodeType === 9 && root.readyState === "loading")
        root.addEventListener("DOMContentLoaded", ready, {
          once: true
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
      disconnect
    });
  }

  // src/ts/plugin/public.ts
  function createPlugin(resolveParserExpression) {
    const runtime = createLifecycle(
      createController(resolveParserExpression)
    );
    const {
      configure,
      scan,
      observe,
      disconnect,
      dispose,
      registerLoader,
      getConfig,
      getLoaders,
      getState
    } = runtime;
    const unavailable = Object.freeze({
      state: "unavailable",
      code: "DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED"
    });
    function getFormulaKitProvenance() {
      return unavailable;
    }
    const results = /* @__PURE__ */ new WeakMap();
    function process(target, options) {
      const task = runtime.process(target, options);
      const cached = results.get(task);
      if (cached) return cached;
      const published = task.then(
        (result2) => result2.state === "resolved" ? result2 : Object.freeze({
          state: result2.state,
          code: diagnostic(result2.code)
        })
      );
      results.set(task, published);
      return published;
    }
    return Object.freeze({
      configure,
      scan,
      observe,
      disconnect,
      dispose,
      registerLoader,
      getConfig,
      getLoaders,
      getState,
      process,
      getFormulaKitProvenance
    });
  }

  // src/ts/dslens-plugin.entry.js
  if (typeof Window === "function" && globalThis instanceof Window) {
    registerGlobal("0.0.2", createPlugin);
  }
})();
//# sourceMappingURL=dslens-plugin.browser.js.map
