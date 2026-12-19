/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import {
  defaults,
  inspectHost,
  loaderName,
  resolveOptions,
  type PluginOptions,
  type HostInspection,
} from './host.js';
import { SlotView, type LoaderFactory } from './view.js';

type Resolver = (
  source: string,
  options: { signal: AbortSignal; timeoutMs: number },
) => Promise<string | null>;
export type Target =
  | Element
  | {
      readonly element: Element;
      readonly expression?: string;
      readonly options?: Partial<PluginOptions>;
    };
export type ProcessOptions = Partial<PluginOptions> & {
  readonly force?: boolean;
};
type Valid = Extract<HostInspection, { ok: true }>;
type Issue =
  | Extract<HostInspection, { ok: false }>['code']
  | 'SUPERSEDED'
  | 'DISPOSED'
  | 'DETACHED'
  | 'RESOLUTION_FAILED'
  | 'TIMEOUT'
  | 'FORMULAKIT_UNAVAILABLE';
export type RenderResult =
  | { readonly state: 'resolved'; readonly value: string }
  | { readonly state: 'error' | 'disposed'; readonly code: Issue };

interface Execution {
  readonly view: SlotView;
  readonly identity: string;
  readonly token: number;
  readonly abort: AbortController;
  readonly result: Promise<RenderResult>;
  state: 'queued' | 'loading' | RenderResult['state'];
}

function failure(code: Issue): RenderResult {
  return Object.freeze({
    state:
      (
        code === 'DISPOSED' ||
        code === 'SUPERSEDED' ||
        code === 'DETACHED'
      ) ?
        'disposed'
      : 'error',
    code,
  });
}

// A chamada manual não pode transformar propriedades de acesso em opções.
function input(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new TypeError();
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && Object.getPrototypeOf(proto) !== null)
    throw new TypeError();
  const copy: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    const item = Object.getOwnPropertyDescriptor(value, key);
    if (
      typeof key !== 'string' ||
      !item?.enumerable ||
      !Object.prototype.hasOwnProperty.call(item, 'value')
    )
      throw new TypeError();
    copy[key] = item.value;
  }
  return copy;
}

/** Permite montar a árvore intacta no documento de origem uma única vez. */
export function trackRoot(element: Element) {
  const owner = element.ownerDocument;
  let root = element.getRootNode();
  return () => {
    if (element.ownerDocument !== owner) return false;
    const current = element.getRootNode();
    if (current === root) return true;
    if (
      root.nodeType !== 1 ||
      current !== owner ||
      !root.contains(element)
    )
      return false;
    root = current;
    return true;
  };
}

/** A entrada do plugin fornece somente o resolvedor público do DSLens. */
export function createController(resolve: Resolver) {
  const active = new WeakMap<Element, Execution>();
  const disposed = new WeakSet<Element>();
  const loaders = new Map<string, LoaderFactory>();
  let config = defaults;
  let revision = 0;
  let sequence = 0;

  function configure(options: Partial<PluginOptions>): boolean {
    const parsed = resolveOptions(null, config, options);
    if (!parsed.ok) return false;
    config = parsed.options;
    return true;
  }

  function registerLoader(
    name: string,
    factory: LoaderFactory,
  ): boolean {
    if (
      !loaderName(name) ||
      name === 'default' ||
      typeof factory !== 'function'
    )
      return false;
    if (loaders.get(name) !== factory) {
      loaders.set(name, factory);
      revision++;
    }
    return true;
  }

  function dispose(target: Target): void {
    const element = 'element' in target ? target.element : target;
    const current = active.get(element);
    if (!current) return;
    active.delete(element);
    disposed.add(element);
    current.view.dispose();
    current.abort.abort();
  }

  async function execute(
    element: Element,
    current: Execution,
    host: Valid,
    attached: () => boolean,
    factory?: LoaderFactory,
  ): Promise<RenderResult> {
    const { view, abort, token } = current;
    const { options, expression, slot } = host;
    const owns = () => active.get(element)?.token === token;
    const outdated = () =>
      failure(active.has(element) ? 'SUPERSEDED' : 'DISPOSED');
    const detached = () =>
      !attached() || slot.parentElement !== element;
    if (!owns()) return outdated();
    if (detached()) {
      dispose(element);
      return failure('DETACHED');
    }
    current.state = 'loading';
    let timedOut = false;
    let interrupt!: () => void;
    const stopped = new Promise<null>((accept) => {
      interrupt = () => accept(null);
    });
    abort.signal.addEventListener('abort', interrupt, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, options.timeoutMs);
    try {
      view.begin(options, factory);
      if (!owns()) return outdated();
      if (detached()) {
        dispose(element);
        return failure('DETACHED');
      }
      const value = await Promise.race([
        stopped,
        resolve(expression, {
          signal: abort.signal,
          timeoutMs: options.timeoutMs,
        }),
      ]);
      if (!owns()) return outdated();
      if (detached()) {
        dispose(element);
        return failure('DETACHED');
      }
      if (timedOut || typeof value !== 'string') {
        current.state = 'error';
        view.fail(options.errorMode);
        return failure(timedOut ? 'TIMEOUT' : 'RESOLUTION_FAILED');
      }
      // Sem procedência e contratos validados não é possível provar percurso único.
      if (host.pipeline) {
        current.state = 'error';
        view.unavailable(options.formulaKitFallback);
        return failure('FORMULAKIT_UNAVAILABLE');
      }
      current.state = 'resolved';
      view.success(value);
      return Object.freeze({ state: 'resolved', value });
    } catch {
      if (!owns()) return outdated();
      if (detached()) {
        dispose(element);
        return failure('DETACHED');
      }
      current.state = 'error';
      view.fail(options.errorMode);
      return failure(timedOut ? 'TIMEOUT' : 'RESOLUTION_FAILED');
    } finally {
      clearTimeout(timer);
      abort.signal.removeEventListener('abort', interrupt);
    }
  }

  function process(
    target: Target,
    options: ProcessOptions = {},
  ): Promise<RenderResult> {
    let element: Element | undefined;
    try {
      if (!target || typeof target !== 'object')
        return Promise.resolve(failure('INVALID_HOST'));
      const descriptor = 'element' in target ? input(target) : null;
      element =
        descriptor ?
          (descriptor.element as Element)
        : (target as Element);
      if (!element || typeof element !== 'object')
        return Promise.resolve(failure('INVALID_HOST'));
      if (
        descriptor &&
        Object.keys(descriptor).some(
          (key) =>
            !['element', 'expression', 'options'].includes(key),
        )
      )
        throw new TypeError();
      const manual = input(options);
      const force = manual.force;
      if ('force' in manual && typeof force !== 'boolean')
        throw new TypeError();
      delete manual.force;
      const local =
        descriptor && 'options' in descriptor ?
          input(descriptor.options)
        : {};
      const checked = resolveOptions(null, local);
      if (!checked.ok) {
        dispose(element);
        return Promise.resolve(failure(checked.code));
      }
      const host = inspectHost(
        element,
        config,
        { ...local, ...manual },
        descriptor?.expression as string | undefined,
      );
      if (!host.ok) {
        dispose(element);
        return Promise.resolve(failure(host.code));
      }
      const old = active.get(element);
      // A identidade do provedor permanece fixa enquanto não há release validado.
      const identity = JSON.stringify([
        host.expression,
        host.options,
        'unavailable',
        revision,
      ]);
      const same = old?.view.slot === host.slot;
      if (same && !force && old.identity === identity)
        return old.result;
      const view = same ? old.view : new SlotView(element, host.slot);
      const attached = trackRoot(element);
      const factory = loaders.get(host.options.loader);
      const owner = element;
      const current: Execution = {
        view,
        identity,
        token: ++sequence,
        abort: new AbortController(),
        state: 'queued',
        result: Promise.resolve().then(() =>
          execute(owner, current, host, attached, factory),
        ),
      };
      active.set(owner, current);
      disposed.delete(owner);
      if (!same) old?.view.dispose();
      old?.abort.abort();
      return current.result;
    } catch {
      if (element && active.has(element)) dispose(element);
      return Promise.resolve(failure('INVALID_OPTIONS'));
    }
  }

  return Object.freeze({
    configure,
    registerLoader,
    process,
    dispose,
    getConfig: () => config,
    getLoaders: () => Object.freeze(['default', ...loaders.keys()]),
    getState: (element: Element) =>
      active.get(element)?.state ??
      (disposed.has(element) ? 'disposed' : 'idle'),
  });
}
