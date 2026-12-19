/** Representação sintática interna. Um nome lido não autentica um export. */
export interface PipelineCall {
    readonly kind: 'call';
    readonly name: string;
    readonly args: readonly PipelineArgument[];
}
type JsonValue = string | boolean | number | null | readonly JsonValue[] | {
    readonly [key: string]: JsonValue;
};
type PipelineArgument = PipelineCall | {
    readonly kind: 'input';
} | {
    readonly kind: 'literal';
    readonly value: JsonValue;
};
/** Mesmas regras para chaves duplicadas, propriedades reservadas e limites. */
export declare function parseOptionsObject(source: string): JsonValue;
/** Analisa somente options.pipeline, sem invocar funções ou consultar o DOM. */
export declare function parsePipeline(source: unknown): PipelineCall | null;
export {};
//# sourceMappingURL=pipeline.d.ts.map