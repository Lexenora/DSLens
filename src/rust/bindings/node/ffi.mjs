/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
/** Filho dedicado a uma única chamada da biblioteca C. */
import { readFileSync, realpathSync, writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checked, decode, maxInput, maxOutput, probe } from './protocol.mjs';

/** Mantém a biblioteca carregada e copia os bytes antes da liberação da resposta. */
async function open(path, sha256) {
  checked({ path, sha256 }, true);
  const entry = new URL('./node_modules/koffi/index.js', import.meta.url);
  const manifest = new URL('./package.json', entry);
  const expected = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).dependencies.koffi;
  if (realpathSync.native(entry) !== fileURLToPath(entry) ||
      JSON.parse(readFileSync(manifest)).version !== expected) throw Error('dependency');
  const { default: koffi } = await import(entry.href);
  const library = koffi.load(path);
  const abi = library.func('uint32_t dslens_abi_version(void)');
  if (abi() !== 1) throw Error('abi');
  const execute = library.func('int32_t dslens_execute_v1(const void *data, size_t length, void *out)');
  const free = library.func('void dslens_free_v1(void *out)');
  const layout = koffi.struct({ data: 'void *', length: 'size_t' });
  return function invoke(input) {
    const buffer = Buffer.alloc(koffi.sizeof(layout));
    const status = execute(input, input.length, buffer);
    try {
      const { data, length } = koffi.decode(buffer, layout);
      if (!data || !Number.isSafeInteger(length) || length < 1 || length > maxOutput) {
        throw Error('buffer');
      }
      const stdout = Buffer.from(new Uint8Array(koffi.view(data, length)));
      return { status, stdout };
    } finally {
      free(buffer);
    }
  };
}

/** Somente uma falha antes da operação pode habilitar a CLI alternativa. */
async function main() {
  let invoke;
  try {
    invoke = await open(process.argv[2], process.argv[3]);
    if (decode(invoke(probe)).value !== 'false') throw Error('probe');
  } catch {
    writeSync(1, 'preflight-unavailable');
    return 73;
  }
  const input = readFileSync(0);
  if (input.length > maxInput) return 2;
  const { status, stdout } = invoke(input);
  process.stdout.write(stdout);
  return [0, 1, 2].includes(status) ? status : 1;
}

process.exitCode = await main();
