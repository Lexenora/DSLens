/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { sourceBytes } from '../site/home-assets.mjs';
import { prepareTests } from './dispatch.mjs';

const failures = new Set(['TESTS_QUEUE', 'TESTS_BUSY', 'TESTS_CHANGED', 'TESTS_REF', 'TESTS_USED']);

/** Servir somente o operador local. Uma sessão autoriza no máximo uma solicitação em cinco minutos. */
export async function startOperator(session, now = () => performance.now()) {
  const { revision } = session;
  if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/u.test(revision)) throw Error('TESTS_REF');
  const assets = new Map();
  for (const [route, source, mime] of [
    ['/', 'site/operator/index.html', 'text/html'],
    ['/start.js', 'site/operator/start.ts', 'text/javascript'],
    ['/src/assets/ci.js', 'site/src/assets/ci.ts', 'text/javascript'],
    ['/suite.css', 'site/src/assets/suite.scss', 'text/css'],
  ]) {
    const data = await sourceBytes(source);
    const bytes = route === '/' ? Buffer.from(data.toString().replace('REVISION_SHA', revision)) : data;
    assets.set(route, { bytes, mime });
  }
  const key = randomBytes(32).toString('hex');
  const deadline = now() + 300000;
  let used = false;
  let confirmed = false;
  const server = createServer({ headersTimeout: 5000, requestTimeout: 10000, keepAliveTimeout: 2000 },
    async (req, res) => {
      const host = '127.0.0.1:' + req.socket.localPort;
      const origin = 'http://' + host;
      const headers = req.headers;
      const site = headers['sec-fetch-site'];
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; " +
        "connect-src 'self' https://api.github.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      if (headers.host !== host || (headers.origin !== undefined && headers.origin !== origin) ||
        (site !== undefined && site !== 'none' && site !== 'same-origin')) return res.writeHead(403).end();
      if (req.url !== '/start' && req.url !== '/cases') {
        const asset = assets.get(req.url);
        if (!asset) return res.writeHead(404).end();
        if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return res.writeHead(200, {
          'Content-Type': asset.mime + '; charset=utf-8',
          'Content-Length': asset.bytes.length,
        }).end(req.method === 'HEAD' ? undefined : asset.bytes);
      }
      if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end();
      if (headers.origin !== origin || site !== 'same-origin' || headers['x-dslens-session'] !== key ||
        req.headersDistinct.host?.length !== 1) return res.writeHead(403).end();
      if (headers['content-length'] !== '0' || headers['transfer-encoding'] !== undefined)
        return res.writeHead(400).end();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (req.url === '/cases') {
        if (!confirmed) return res.writeHead(409).end();
        try {
          res.end(JSON.stringify(await session.cases()));
        } catch {
          res.writeHead(409).end();
        }
        return;
      }
      if (used || now() >= deadline) return res.writeHead(410).end();
      used = true;
      try {
        const result = await session.start();
        const { id } = result;
        if (!Number.isSafeInteger(id) || id < 1) throw Error('TESTS_UNCERTAIN');
        const verified = result.verified === true && result.attempt === 1 && result.revision === revision;
        confirmed = verified;
        res.end(JSON.stringify({ id, verified }));
      } catch (error) {
        const code = failures.has(error?.message) ? error.message : 'TESTS_UNCERTAIN';
        res.writeHead(409).end(JSON.stringify({ code }));
      }
    });
  server.maxConnections = 16;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const timer = setTimeout(() => server.close(), 35 * 60000);
  server.once('close', () => clearTimeout(timer));
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/#' + key };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { url } = await startOperator(await prepareTests());
    console.log('Tests em dev · Abra o endereço privado em até cinco minutos. Não compartilhe o link.\n' + url);
  } catch {
    console.error('Operador indisponível. Confira a instalação local e o acesso do GitHub CLI a Lexenora/DSLens.');
    process.exitCode = 1;
  }
}
