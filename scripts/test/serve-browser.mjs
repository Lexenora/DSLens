/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { once } from 'node:events';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { readAsset } from '../site/asset-file.mjs';

/** Carregar apenas o exemplo e seus dois módulos, sem converter a URL recebida em caminho físico. */
export async function startValidation(port = 0) {
  const page = 'tests/browser/index.html';
  const assets = new Map();
  for (const path of [page, 'tests/browser/validation.mjs', 'package/dslens/dist/javascript/browser.js']) {
    assets.set('/' + path, { bytes: await readAsset(path), type: path === page ? 'text/html' : 'text/javascript' });
  }
  assets.set('/', assets.get('/' + page));
  const server = createServer({ headersTimeout: 5000, requestTimeout: 10000, keepAliveTimeout: 2000 },
    (req, res) => {
      const host = '127.0.0.1:' + req.socket.localPort;
      const headers = req.headers;
      const site = headers['sec-fetch-site'];
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy',
        "default-src 'none'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      if (headers.host !== host || (headers.origin !== undefined && headers.origin !== 'http://' + host) ||
        (site !== undefined && site !== 'none' && site !== 'same-origin')) {
        res.writeHead(403).end();
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      const asset = assets.get(req.url);
      if (!asset) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': asset.type + '; charset=utf-8',
        'Content-Length': asset.bytes.length,
      }).end(req.method === 'HEAD' ? undefined : asset.bytes);
    });
  server.maxConnections = 16;
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startValidation(4173);
  console.log('Validação do navegador em http://127.0.0.1:4173/');
}
