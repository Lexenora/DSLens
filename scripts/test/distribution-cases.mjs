/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createHash } from 'node:crypto';

const targets = new Map([
  ['ubuntu-latest', ['x86_64-unknown-linux-gnu', 'linux']],
  ['ubuntu-24.04-arm', ['aarch64-unknown-linux-gnu', 'linux']],
  ['windows-latest', ['x86_64-pc-windows-msvc', 'win32']],
  ['windows-11-arm', ['aarch64-pc-windows-msvc', 'win32']],
  ['macos-latest', ['aarch64-apple-darwin', 'darwin']],
  ['macos-26-intel', ['x86_64-apple-darwin', 'darwin']],
].map(([os, profile]) => ['Rust / ' + os, profile]));

export const nativeProfiles = [...targets.keys()];
const stages = ['host', 'native', 'python', 'node', 'clients', 'process', 'guide', 'distribution'];
const command = '##[group]Run python -I -B tests/conformance/rust_distribution.py';
const version = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/u;

function check(ok) {
  if (!ok) throw Error('RUST_DISTRIBUTION');
}

// Os oito emissores usam JSON de uma linha. Conferir a serialização também recusa chaves repetidas.
function decode(line, index) {
  check(line.length <= 8192);
  const record = JSON.parse(line);
  check(record.stage === 'rust-' + stages[index]);
  const compact = JSON.stringify(record);
  const printed = record.stage === 'rust-node' ? compact : compact.replaceAll('":', '": ').replaceAll(',', ', ');
  check(printed === line);
  return record;
}

/** Extrai somente contadores e identificadores verificados da instalação, sem expor o log. */
export function distributionCases(stdout, profile) {
  check(typeof stdout === 'string' && stdout.length <= 262144 && targets.has(profile));
  const lines = stdout.split(/\r?\n/u).map(line =>
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z /u.test(line) ? line.slice(29) : '');
  const start = lines.indexOf(command);
  check(start >= 0 && start === lines.lastIndexOf(command));
  const records = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('##[group]Run ') || line === 'Post job cleanup.') break;
    if (line.startsWith('{')) records.push(decode(line, records.length));
  }
  check(records.length === stages.length);
  const [host, native, python, node, clients, process, guide, distribution] = records;
  const [target, os] = targets.get(profile);
  const meta = distribution.metadata;
  check(host.target === target && meta.target === target && distribution.runner === os && native.os === os);
  check(typeof meta.version === 'string' && version.test(meta.version) && meta.profile === 'release' &&
    meta.abi === 1 && clients.abi === 1 && JSON.stringify(meta.features) === '["http"]');
  check([native, python, node].every(item => item.version === meta.version && item.abi === 1));
  check([python, node].every(item => JSON.stringify(item.modes) === '["library","cli"]'));
  check(JSON.stringify(process.consumers) === '["c11","cpp17"]');
  const digest = createHash('sha256').update(JSON.stringify(meta, null, 2) + '\n').digest('hex');
  check(distribution.sha256 === digest);
  const roles = ['cli', 'library', 'process', 'header', 'bindings'];
  if (os === 'win32') roles.push('import');
  check(Array.isArray(meta.artifacts) && meta.artifacts.length === roles.length &&
    meta.artifacts.every((entry, i) => entry.role === roles[i] && Number.isSafeInteger(entry.size) &&
      entry.size > 0 && typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/u.test(entry.sha256)));
  check(Array.isArray(native.artifacts) && native.artifacts.length === 2);
  for (const [i, used] of [process.cli, clients.library].entries()) {
    const asset = meta.artifacts[i];
    for (const item of [native.artifacts[i], used])
      check(typeof asset.install === 'string' && item.name === asset.install && item.arch === target.split('-')[0] &&
        item.size === asset.size && item.sha256 === asset.sha256);
  }
  const totals = {
    processes: native.processes, calls: native.calls, c11: clients.c11, cpp17: clients.cpp17,
    pythonPosts: python.posts, pythonTimeouts: python.timeouts, nodePosts: node.posts,
    nodeTimeouts: node.timeouts, processPosts: process.posts, examples: guide.examples,
  };
  check(Object.values(totals).every(n => Number.isSafeInteger(n) && n > 0 && n <= 9999999));
  return { target, version: meta.version, files: roles.length, ...totals };
}
