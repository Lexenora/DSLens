/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */

/** Representação sintática interna. Um nome lido não autentica um export. */
export interface PipelineCall {
  readonly kind: 'call';
  readonly name: string;
  readonly args: readonly PipelineArgument[];
}

type JsonValue =
  | string
  | boolean
  | number
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

type PipelineArgument =
  | PipelineCall
  | { readonly kind: 'input' }
  | { readonly kind: 'literal'; readonly value: JsonValue };

const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
const invalid = Symbol('invalid-pipeline');

class Parser {
  private cursor = 0;
  private calls = 0;
  private values = 0;

  constructor(private readonly source: string) {}

  parse(): PipelineCall {
    const root = this.call(1);
    this.space();
    if (this.cursor !== this.source.length) throw invalid;
    return root;
  }

  parseObject(): JsonValue {
    const value = this.literal(1);
    this.space();
    if (
      this.cursor !== this.source.length ||
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value)
    )
      throw invalid;
    return value;
  }

  private space(): void {
    while (/[ \t\r\n]/.test(this.source.charAt(this.cursor)))
      this.cursor++;
  }

  private take(token: string): boolean {
    this.space();
    if (!this.source.startsWith(token, this.cursor)) return false;
    this.cursor += token.length;
    return true;
  }

  private expect(token: string): void {
    if (!this.take(token)) throw invalid;
  }

  private match(pattern: RegExp): string {
    pattern.lastIndex = this.cursor;
    const token = pattern.exec(this.source);
    if (!token) throw invalid;
    this.cursor = pattern.lastIndex;
    return token[0];
  }

  private call(depth: number): PipelineCall {
    if (depth > 12 || ++this.calls > 32) throw invalid;
    this.expect('$.');
    const name = this.match(/[\p{ID_Start}_][\p{ID_Continue}_]*/uy);
    if (name.length > 128 || forbidden.has(name)) throw invalid;
    this.expect('(');
    const args: PipelineArgument[] = [];
    if (!this.take(')')) {
      do {
        if (args.length >= 16) throw invalid;
        if (this.take('@')) {
          args.push(Object.freeze({ kind: 'input' }));
        } else if (this.source.startsWith('$.', this.cursor)) {
          args.push(this.call(depth + 1));
        } else {
          const value = this.literal(1);
          args.push(Object.freeze({ kind: 'literal', value }));
        }
      } while (this.take(','));
      this.expect(')');
    }
    return Object.freeze({
      kind: 'call',
      name,
      args: Object.freeze(args),
    });
  }

  private string(): string {
    const raw = this.match(
      /"(?:[^"\\\u0000-\u001f]|\\["\\/bfnrt]|\\u[\da-fA-F]{4})*"/y,
    );
    return JSON.parse(raw) as string;
  }

  // Os limites valem durante a leitura, inclusive dentro de objetos e listas.
  // Em JSON, "@" e "$." nunca introduzem avaliação.
  private literal(depth: number): JsonValue {
    if (depth > 12 || ++this.values > 256) throw invalid;
    if (this.take('[')) {
      const items: JsonValue[] = [];
      if (!this.take(']')) {
        do {
          items.push(this.literal(depth + 1));
        } while (this.take(','));
        this.expect(']');
      }
      return Object.freeze(items);
    }
    if (this.take('{')) {
      const record: Record<string, JsonValue> = Object.create(null);
      if (!this.take('}')) {
        do {
          this.space();
          const key = this.string();
          if (
            forbidden.has(key) ||
            Object.prototype.hasOwnProperty.call(record, key)
          )
            throw invalid;
          this.expect(':');
          record[key] = this.literal(depth + 1);
        } while (this.take(','));
        this.expect('}');
      }
      return Object.freeze(record);
    }
    if (this.source[this.cursor] === '"') return this.string();
    if (this.take('null')) return null;
    if (this.take('true')) return true;
    if (this.take('false')) return false;
    const number = Number(
      this.match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y),
    );
    if (!Number.isFinite(number)) throw invalid;
    return number;
  }
}

/** Mesmas regras para chaves duplicadas, propriedades reservadas e limites. */
export function parseOptionsObject(source: string): JsonValue {
  if (!source.length || source.length > 16384) return null;
  try {
    return new Parser(source).parseObject();
  } catch (reason) {
    if (reason === invalid) return null;
    throw reason;
  }
}

/** Analisa somente options.pipeline, sem invocar funções ou consultar o DOM. */
export function parsePipeline(source: unknown): PipelineCall | null {
  if (
    typeof source !== 'string' ||
    !source.length ||
    source.length > 4096
  )
    return null;
  try {
    return new Parser(source).parse();
  } catch (reason) {
    if (reason === invalid) return null;
    throw reason;
  }
}
