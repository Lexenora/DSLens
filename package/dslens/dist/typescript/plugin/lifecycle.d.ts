import type { createController, ProcessOptions, RenderResult, Target } from './controller.js';
type Controller = ReturnType<typeof createController>;
export type PluginRoot = Document | DocumentFragment | Element;
type Diagnostic = Readonly<{
    index: number;
    code: string;
}>;
export interface ScanReport {
    readonly total: number;
    readonly resolved: number;
    readonly error: number;
    readonly disposed: number;
    readonly diagnostics: readonly Diagnostic[];
}
export declare function diagnostic(code: string): string;
export declare function createLifecycle(controller: Controller): Readonly<{
    process: (target: Target, options?: ProcessOptions) => Promise<RenderResult>;
    dispose: (target: Target) => void;
    scan: (root?: PluginRoot | undefined) => Promise<ScanReport>;
    observe: (root?: PluginRoot | undefined) => boolean;
    disconnect: (root?: PluginRoot) => void;
    configure: (options: Partial<import("./host.js").PluginOptions>) => boolean;
    registerLoader: (name: string, factory: import("./view.js").LoaderFactory) => boolean;
    getConfig: () => import("./host.js").PluginOptions;
    getLoaders: () => readonly string[];
    getState: (element: Element) => "error" | "loading" | "resolved" | "disposed" | "queued" | "idle";
}>;
export {};
//# sourceMappingURL=lifecycle.d.ts.map