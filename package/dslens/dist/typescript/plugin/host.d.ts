import { type PipelineCall } from './pipeline.js';
export interface PluginOptions {
    readonly placeholder: boolean;
    readonly loading: boolean;
    readonly loadingPosition: 'before' | 'after';
    readonly loader: string;
    readonly pipeline: string | null;
    readonly timeoutMs: number;
    readonly errorMode: 'preserve' | 'message' | 'empty';
    readonly observe: boolean;
    readonly accessibility: boolean;
    readonly formulaKitPolicy: 'ignore' | 'fail';
    readonly formulaKitFallback: string;
}
export declare const defaults: PluginOptions;
type Failure = 'INVALID_HOST' | 'INVALID_SLOT' | 'INVALID_OPTIONS' | 'INVALID_PIPELINE' | 'INVALID_EXPRESSION';
interface HostError {
    readonly ok: false;
    readonly code: Failure;
}
interface Settings {
    readonly ok: true;
    readonly options: PluginOptions;
    readonly pipeline: PipelineCall | null;
}
export type HostInspection = HostError | (Settings & {
    readonly slot: HTMLSpanElement;
    readonly expression: string;
});
/** O nome é uma chave de registro, nunca um seletor ou HTML. */
export declare function loaderName(value: unknown): value is string;
/** Validar inclusive as camadas sobrepostas. Nunca invocar getters da configuração. */
export declare function resolveOptions(attribute: string | null, global?: Partial<PluginOptions>, manual?: Partial<PluginOptions>): Settings | HostError;
/** Inspeção sem mutação. A identidade dos nós é preservada entre realms. */
export declare function inspectHost(element: Element, global?: Partial<PluginOptions>, manual?: Partial<PluginOptions>, expression?: string): HostInspection;
export {};
//# sourceMappingURL=host.d.ts.map