/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
/**
 * Cliente síncrono Node 20.19+ da família Rust (ABI 1, versão de protocol.mjs).
 * Copie o diretório e execute npm ci --ignore-scripts para habilitar a biblioteca.
 * A CLI dispensa pacotes externos. Use artefatos equivalentes de um diretório
 * confiável, com caminhos absolutos e SHA-256 da origem verificada. Candidatos
 * x64 e arm64 em PE64, ELF64 (.so para biblioteca) e Mach-O 64.
 *
 * import { DSLens } from './index.mjs';
 * for (const config of [{ library: { path: lib, sha256: hashLib } },
 *                       { cli: { path: exe, sha256: hashExe } }]) {
 *   const client = new DSLens(config);
 *   console.log(client.resolveDslData({ name: 'DSLens' }, '.name')); // DSLens
 *   console.log(client.execute('resolveDslData', [{}, '[x]']).error.code); // INVALID_PATH
 * }
 * Informar ambos habilita a CLI apenas após falha anterior à operação. O filho
 * FFI isola falhas e permite encerramento no prazo. Não repita POST após timeout.
 * A entrada aceita até 1 MiB, a resposta até 16 MiB. HTTP requer allowedOrigin
 * e POST requer também allowPost. Consulte metadata.attempts para diagnóstico.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checked, decode, maxInput, maxOutput, probe } from './protocol.mjs';

const helper = fileURLToPath(new URL('./ffi.mjs', import.meta.url));

/** Falha sem stderr, caminhos nem dados da requisição. */
function failure(code, attempts) {
  return { ok: false, value: null, metadata: { attempts },
    error: { code, stage: 'binding', message: 'Falha no adaptador Rust.' } };
}

/** Usa o mesmo prazo para a sondagem e para a operação em processo isolado. */
function run(command, args, input, deadline) {
  const timeout = Math.ceil(deadline - performance.now());
  if (timeout <= 0) throw new Error('timeout');
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^NODE_(OPTIONS|PATH)$/i.test(key)) delete env[key];
  }
  const child = spawnSync(command, args, { input, timeout, maxBuffer: maxOutput, env,
    stdio: ['pipe', 'pipe', 'ignore'], killSignal: 'SIGKILL', windowsHide: true });
  if (child.error?.code === 'ETIMEDOUT') throw new Error('timeout');
  if (child.error || child.signal) throw new Error('process');
  return child;
}

/** Evita perdas silenciosas como a conversão de NaN para null. */
function strictValue(key, value) {
  if (['function', 'symbol', 'undefined', 'bigint'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isFinite(value))) throw Error('input');
  return value;
}

/** Observadores opcionais não mudam o resultado nem geram rejeição sem tratamento. */
function notify(callback, message, severity) {
  try {
    const pending = callback?.(message, severity);
    if (pending?.then) Promise.resolve(pending).catch(() => {});
  } catch { /* Observador opcional. */ }
}

/** Configuração por instância, sem descoberta automática de binários. */
export class DSLens {
  /** Configure library, cli ou ambos e um prazo inteiro entre 1 e 30000 ms. */
  constructor({ library, cli, timeoutMs = 30000 } = {}) {
    this.library = library;
    this.cli = cli;
    this.timeoutMs = timeoutMs;
  }

  /** Retorna o envelope canônico e registra todas as tentativas elegíveis. */
  execute(operation, args, format = 'json') {
    const attempts = [];
    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 30000) {
      return failure('INVALID_EXPRESSION', attempts);
    }
    const deadline = performance.now() + this.timeoutMs;
    let data;
    try {
      data = Buffer.from(JSON.stringify({ operation, args, format }, strictValue));
      if (data.length > maxInput) return failure('INVALID_EXPRESSION', attempts);
    } catch {
      return failure('INVALID_EXPRESSION', attempts);
    }
    for (const mode of ['library', 'cli']) {
      if (!this[mode]) continue;
      const attempt = { mode, stage: 'artifact' };
      attempts.push(attempt);
      try {
        const library = mode === 'library';
        const { path, sha256 } = checked(this[mode], library);
        attempt.stage = 'probe';
        if (!library && decode(run(path, [], probe, deadline)).value !== 'false') continue;
        attempt.stage = 'execute';
        const child = library ? run(process.execPath, [helper, path, sha256], data, deadline)
                              : run(path, [], data, deadline);
        if (library && child.status === 73 && child.stdout.equals(Buffer.from('preflight-unavailable'))) {
          attempt.stage = 'probe';
          continue;
        }
        const result = decode(child);
        result.metadata.attempts = attempts;
        return result;
      } catch (err) {
        if (err?.message === 'timeout') return failure('TIMEOUT', attempts);
        if (attempt.stage === 'execute') return failure('INTERNAL_FAILURE', attempts);
      }
    }
    return failure('UNSUPPORTED_CAPABILITY', attempts);
  }

  /** Detecta a expressão sem consultar a fonte. */
  hasParserExpression(source) {
    return this.execute('hasParserExpression', [source]).value === 'true';
  }

  /** Mantém a telemetria no consumidor e isola falhas do callback. */
  #resolve(operation, args, callback, format) {
    if (callback != null && typeof callback !== 'function') return null;
    const result = this.execute(operation, args, format);
    if (result.metadata.warning) notify(callback, result.metadata.warning, 'warning');
    if (!result.ok) notify(callback, result.error.code, 'error');
    return result.value;
  }

  /** Seleciona sobre um dado JSON local ou XML explícito. */
  resolveDslData(data, path, callback, format = 'json') {
    return this.#resolve('resolveDslData', [data, path], callback, format);
  }

  /** Resolve uma fonte com as permissões explícitas do perfil HTTP. */
  resolveParserExpression(source, options = {}, callback) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) return null;
    return this.#resolve('resolveParserExpression', [source, options], callback);
  }
}
