/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const fixture = fileURLToPath(new URL('./head-http-powershell.ps1', import.meta.url));
const calls = [];
let streamClosed;
const closed = new Promise(resolve => { streamClosed = resolve; });
const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  calls.push([request.method, request.url, request.headers['x-key'], Buffer.concat(chunks).toString()]);
  switch (request.url) {
    case '/missing?page=2':
      response.writeHead(404, { 'x-visible': 'fixture', 'set-cookie': 'fixture=private' }).end();
      break;
    case '/private':
      response.writeHead(204).end();
      break;
    case '/redirect':
      response.writeHead(302, { location: '/forbidden' }).end();
      break;
    case '/stream':
      // O servidor conserva o corpo pendente. O cliente deve liberar a resposta após os headers.
      response.once('close', streamClosed);
      response.writeHead(200, { 'content-length': '100000' }).flushHeaders();
      break;
    case '/done':
      response.writeHead(204).end();
      break;
    case '/unsupported':
      response.writeHead(405, { 'x-repeated': ['first', 'second'], 'content-type': 'text/plain', psobject: 'chave' }).end();
      break;
    case '/drop':
      response.destroy();
      break;
    case '/stall':
      // Aguarda o prazo real do cliente antes de produzir qualquer header.
      break;
    default:
      response.writeHead(400).end();
  }
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
let deadline;
try {
  const runtime = process.argv[2] === '--windows-powershell' ? 'powershell.exe' : 'pwsh';
  const origin = 'http://127.0.0.1:' + server.address().port;
  await run(runtime, ['-NoProfile', '-NonInteractive', '-File', fixture, '-Origin', origin],
    { timeout: 50000, windowsHide: true });
  await Promise.race([closed, new Promise((_, reject) => {
    deadline = setTimeout(() => reject(new Error('Resposta ainda aberta')), 3000);
  })]);
  assert.deepEqual(calls, [
    ...Array.from({ length: 5 }, () => ['HEAD', '/missing?page=2', undefined, '']),
    ['POST', '/private', 'one', ''],
    ['POST', '/private', 'two', ''],
    ['POST', '/redirect', 'one', ''],
    ['POST', '/stream', undefined, '{"id":7}'],
    ['HEAD', '/done', undefined, ''],
    ...Array.from({ length: 4 }, () => ['HEAD', '/unsupported', undefined, '']),
    ['POST', '/drop', undefined, 'fixture'],
    ['POST', '/stall', undefined, 'fixture'],
  ]);
  console.log('POWERSHELL_HEAD_OK');
} finally {
  clearTimeout(deadline);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
