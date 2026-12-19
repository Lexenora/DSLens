import type { PluginOptions } from './host.js';
export type LoaderFactory = (document: Document) => Node;
/** Uma instância por par host/slot. O controlador mantém a identidade da execução. */
export declare class SlotView {
    readonly host: Element;
    readonly slot: HTMLSpanElement;
    private readonly fallback;
    private readonly attributes;
    private loader;
    private disposed;
    private revision;
    private creatingLoader;
    constructor(host: Element, slot: HTMLSpanElement);
    private write;
    private release;
    private restore;
    private clear;
    begin(options: PluginOptions, factory?: LoaderFactory): void;
    success(value: string): void;
    fail(mode?: PluginOptions['errorMode'], message?: string): void;
    /** Sem contratos semânticos validados, nem ignore permite inferir o resultado. */
    unavailable(message: string): void;
    dispose(): void;
}
//# sourceMappingURL=view.d.ts.map