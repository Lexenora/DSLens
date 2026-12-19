/** Resultado estruturado comum às fachadas DSLens. */
export interface DslResult {
    readonly ok: boolean;
    readonly value: string | null;
    readonly error: DslError | null;
    readonly metadata: Readonly<Record<string, unknown>>;
}
/** Falha normalizada sem exposição de dados sensíveis. */
export interface DslError {
    readonly code: string;
    readonly stage: string;
    readonly message: string;
}
/** Callback opcional comum aos bindings para telemetria segura. */
export type DslCallback = (message: string, type: string) => void;
/** Encerra uma validação interna. A fachada trata a falha sem expor a entrada. @internal */
export declare function invalid(): never;
export interface DslEnvReference {
    readonly env: string;
}
/** Pedido lógico da DSL. O adaptador escolhe o transporte de HEAD conforme os parâmetros. */
export interface DslRequest {
    readonly method: 'GET' | 'POST' | 'HEAD';
    readonly query: Readonly<Record<string, string | number | boolean>>;
    readonly headers: Readonly<Record<string, string | DslEnvReference>>;
    readonly body?: {
        readonly encoding: 'json' | 'form' | 'text';
        readonly value: unknown;
    };
}
export interface ParsedDslExpression {
    readonly url: string;
    readonly path: string;
    readonly request: DslRequest | null;
}
/** Interpreta a origem e o request opcional sem executar I/O. */
export declare function parseDslExpression(source: string): ParsedDslExpression | null;
/** Detecta uma expressão DSL canônica sem executar I/O. */
export declare function hasParserExpression(source: string): boolean;
/** Resolve sincronamente um path canônico sobre dado estruturado carregado. */
export declare function resolveDslData(data: unknown, path: string, callback?: DslCallback): string | null;
/** Compila uma vez por resolução, antes de iniciar o transporte. @internal */
export declare function compileSelector(source: string, callback?: DslCallback): ((data: unknown) => string | null) | null;
/** Constrói resultado estruturado para integrações e transportes assíncronos. */
export declare function toDslResult(value: string | null, code?: string): DslResult;
//# sourceMappingURL=core.d.ts.map