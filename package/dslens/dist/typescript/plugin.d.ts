import { type ProcessOptions, type RenderResult as InternalResult, type Target } from './plugin/controller.js';
export type { PluginOptions } from './plugin/host.js';
export type { LoaderFactory } from './plugin/view.js';
export type { ProcessOptions, Target } from './plugin/controller.js';
export type { PluginRoot, ScanReport } from './plugin/lifecycle.js';
export type RenderResult = Extract<InternalResult, {
    state: 'resolved';
}> | Readonly<{
    state: 'error' | 'disposed';
    code: string;
}>;
export declare const configure: (options: Partial<import("./plugin.js").PluginOptions>) => boolean, scan: (root?: import("./plugin.js").PluginRoot | undefined) => Promise<import("./plugin.js").ScanReport>, observe: (root?: import("./plugin.js").PluginRoot | undefined) => boolean, disconnect: (root?: import("./plugin.js").PluginRoot) => void, dispose: (target: Target) => void, registerLoader: (name: string, factory: import("./plugin.js").LoaderFactory) => boolean, getConfig: () => import("./plugin.js").PluginOptions, getLoaders: () => readonly string[], getState: (element: Element) => "error" | "loading" | "resolved" | "disposed" | "queued" | "idle";
export declare function getFormulaKitProvenance(): Readonly<{
    readonly state: "unavailable";
    readonly code: "DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED";
}>;
/** Preserva a identidade da promessa e publica apenas diagnósticos sanitizados. */
export declare function process(target: Target, options?: ProcessOptions): Promise<RenderResult>;
//# sourceMappingURL=plugin.d.ts.map