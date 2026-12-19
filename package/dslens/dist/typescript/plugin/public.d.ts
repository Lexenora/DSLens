import { createController, type ProcessOptions, type RenderResult as InternalResult, type Target } from './controller.js';
export type { PluginOptions } from './host.js';
export type { LoaderFactory } from './view.js';
export type { ProcessOptions, Target } from './controller.js';
export type { PluginRoot, ScanReport } from './lifecycle.js';
export type RenderResult = Extract<InternalResult, {
    state: 'resolved';
}> | Readonly<{
    state: 'error' | 'disposed';
    code: string;
}>;
export declare function createPlugin(resolveParserExpression: Parameters<typeof createController>[0]): Readonly<{
    configure: (options: Partial<import("./host.js").PluginOptions>) => boolean;
    scan: (root?: import("./lifecycle.js").PluginRoot | undefined) => Promise<import("./lifecycle.js").ScanReport>;
    observe: (root?: import("./lifecycle.js").PluginRoot | undefined) => boolean;
    disconnect: (root?: import("./lifecycle.js").PluginRoot) => void;
    dispose: (target: Target) => void;
    registerLoader: (name: string, factory: import("./view.js").LoaderFactory) => boolean;
    getConfig: () => import("./host.js").PluginOptions;
    getLoaders: () => readonly string[];
    getState: (element: Element) => "error" | "loading" | "resolved" | "disposed" | "queued" | "idle";
    process: (target: Target, options?: ProcessOptions) => Promise<RenderResult>;
    getFormulaKitProvenance: () => Readonly<{
        readonly state: "unavailable";
        readonly code: "DSLENS_PLUGIN_DEPENDENCY_TRUST_ANCHOR_REQUIRED";
    }>;
}>;
//# sourceMappingURL=public.d.ts.map