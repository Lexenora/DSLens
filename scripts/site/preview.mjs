/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBrowserMap } from './browser-map.mjs';
import { readAsset, siteTarget } from './asset-file.mjs';

const entry = '/demo/offline/index.html';
export const offlineFiles = Object.freeze([
  entry, '/demo/offline/main.js', '/demo/offline/style.css', '/demo/shared/demo-core.js',
  '/demo/offline/fixtures/users.json', '/demo/offline/fixtures/catalog.xml', '/demo/offline/fixtures/users.yaml',
  '/package/dslens/dist/javascript/browser.js', '/package/dslens/dist/javascript/plugin.js',
  '/package/dslens/dist/javascript/browser.js.map', '/package/dslens/dist/javascript/plugin.js.map',
  '/package/dslens/dist/css/dslens-plugin.css',
]);
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.ico', 'image/x-icon'],
  ['.webmanifest', 'application/manifest+json'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.yaml', 'application/yaml; charset=utf-8'],
]);

/** A demo tem uma lista fechada. Nunca publicar o checkout como raiz HTTP. */
export async function createPreview(offline) {
  const assets = new Map();
  if (offline) {
    for (const path of offlineFiles) {
      const bytes = await readAsset(path.slice(1));
      if (path.endsWith('.js.map')) await verifyBrowserMap(path.slice(1), bytes);
      assets.set(path, bytes);
    }
  }
  const site = siteTarget('site/dist');
  return createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      if (offline && url.pathname === '/') {
        response.writeHead(307, { location: entry }).end();
        return;
      }
      const path = url.pathname === '/' ? '/index.html'
        : !offline && url.pathname === '/docs/' ? '/docs/index.html' : url.pathname;
      let data;
      if (offline) data = assets.get(path);
      else {
        const file = resolve(site, '.' + path);
        if (file.startsWith(site + sep)) data = await readAsset(file);
      }
      if (!data) throw Error('PREVIEW_MISSING');
      response.writeHead(200, {
        'content-type': types.get(extname(path)) ?? 'application/octet-stream',
        'content-length': data.length,
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch {
      response.writeHead(404).end('not found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--offline')) throw Error('PREVIEW_MODE');
  const server = await createPreview(args[0] === '--offline');
  server.listen(Number(process.env.PORT ?? 4000), '127.0.0.1', () => {
    console.log('site preview http://127.0.0.1:' + server.address().port);
  });
}
