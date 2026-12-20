/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';

export const version = '0.1.1';
export const maxInput = 1024 ** 2;
export const maxOutput = 16 * maxInput;
export const probe = Buffer.from('{"operation":"hasParserExpression","args":["plain"]}');

/** Confere o binário nativo do alvo atual sem pesquisar nomes no PATH. */
export function checked({ path, sha256 }, library) {
  if (!isAbsolute(path) || realpathSync.native(path) !== path ||
      !['x64', 'arm64'].includes(process.arch)) throw Error('path');
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > 256 * maxInput) throw Error('size');
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('digest');
  const arm = process.arch === 'arm64';
  let valid = false;
  if (process.platform === 'win32') {
    const pe = bytes.readUInt32LE(60);
    valid = bytes.readUInt16LE() === 0x5a4d && bytes.readUInt32LE(pe) === 0x4550 &&
      bytes.readUInt16LE(pe + 4) === (arm ? 0xaa64 : 0x8664) &&
      bytes.readUInt16LE(pe + 24) === 0x20b &&
      Boolean(bytes.readUInt16LE(pe + 22) & 0x2000) === library;
  } else if (process.platform === 'linux') {
    valid = bytes.readUInt32LE() === 0x464c457f && bytes.readUInt16LE(4) === 0x0102 &&
      bytes.readUInt16LE(18) === (arm ? 183 : 62) &&
      (library ? [3] : [2, 3]).includes(bytes.readUInt16LE(16)) &&
      path.endsWith('.so') === library;
  } else if (process.platform === 'darwin') {
    valid = bytes.readUInt32LE() === 0xfeedfacf &&
      bytes.readUInt32LE(4) === (arm ? 0x100000c : 0x1000007) &&
      bytes.readUInt32LE(12) === (library ? 6 : 2);
  }
  if (!valid) throw Error('format');
  return { path, sha256 };
}

/** Decodifica apenas um envelope da versão prevista e valida o status do processo. */
export function decode({ status, stdout }) {
  if (![0, 1, 2].includes(status) || stdout.length > maxOutput) throw Error('status');
  const reply = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(stdout));
  const { metadata, ok, value, error } = reply;
  if (metadata.implementation !== 'rust' || metadata.version !== version ||
      typeof metadata.network !== 'boolean' || ok !== (status === 0) ||
      (value !== null && typeof value !== 'string') ||
      (ok ? error !== null : value !== null ||
        !['code', 'stage', 'message'].every(key => typeof error?.[key] === 'string'))) {
    throw Error('protocol');
  }
  return reply;
}
