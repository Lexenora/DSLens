/** Transporte interno. As fontes vêm da configuração JS, nunca do documento. */
export interface HistorySources {
    readonly sources: readonly string[];
    readonly timeoutMs: number;
    readonly maxBytes: number;
    readonly signal?: AbortSignal;
}
type Failure = 'INVALID_CONFIGURATION' | 'CANCELLED' | 'TIMEOUT' | 'SOURCE_UNAVAILABLE' | 'INVALID_DOCUMENT' | 'SIZE_LIMIT' | 'DIVERGENT_SOURCES';
export type HistoryDiscovery = {
    readonly state: 'unavailable';
    readonly code: Failure;
} | {
    readonly state: 'discovered-unvalidated';
    readonly code: 'TRUST_ANCHOR_REQUIRED';
};
/** Descobre cópias sem expor URL, corpo ou exceção do transporte no diagnóstico. */
export declare function discoverHistory(config: HistorySources, request?: typeof fetch): Promise<HistoryDiscovery>;
export {};
//# sourceMappingURL=discovery.d.ts.map