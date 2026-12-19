import { type PluginOptions, type HostInspection } from './host.js';
import { type LoaderFactory } from './view.js';
type Resolver = (source: string, options: {
    signal: AbortSignal;
    timeoutMs: number;
}) => Promise<string | null>;
export type Target = Element | {
    readonly element: Element;
    readonly expression?: string;
    readonly options?: Partial<PluginOptions>;
};
export type ProcessOptions = Partial<PluginOptions> & {
    readonly force?: boolean;
};
type Issue = Extract<HostInspection, {
    ok: false;
}>['code'] | 'SUPERSEDED' | 'DISPOSED' | 'DETACHED' | 'RESOLUTION_FAILED' | 'TIMEOUT' | 'FORMULAKIT_UNAVAILABLE';
export type RenderResult = {
    readonly state: 'resolved';
    readonly value: string;
} | {
    readonly state: 'error' | 'disposed';
    readonly code: Issue;
};
/** Permite montar a árvore intacta no documento de origem uma única vez. */
export declare function trackRoot(element: Element): () => boolean;
/** A entrada do plugin fornece somente o resolvedor público do DSLens. */
export declare function createController(resolve: Resolver): Readonly<{
    configure: (options: Partial<PluginOptions>) => boolean;
    registerLoader: (name: string, factory: LoaderFactory) => boolean;
    process: (target: Target, options?: ProcessOptions) => Promise<RenderResult>;
    dispose: (target: Target) => void;
    getConfig: () => PluginOptions;
    getLoaders: () => readonly string[];
    getState: (element: Element) => "error" | "loading" | "resolved" | "disposed" | "queued" | "idle";
}>;
export {};
//# sourceMappingURL=controller.d.ts.map