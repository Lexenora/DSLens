/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readAsset } from '../../scripts/site/asset-file.mjs';
import { startValidation } from '../../scripts/test/serve-browser.mjs';

const server = await startValidation();
try {
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  const origin = 'http://' + address + ':' + port;

  /** Exercitar o servidor real com URLs exatas e sem seguir redirecionamentos. */
  function get(path, method = 'GET', headers = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ host: address, port, path, method, headers, agent: false,
        signal: AbortSignal.timeout(5000) }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.end();
    });
  }

  for (const path of ['/', '/tests/browser/index.html', '/tests/browser/validation.mjs',
    '/package/dslens/dist/javascript/browser.js']) {
    const file = path === '/' ? 'tests/browser/index.html' : path.slice(1);
    const bytes = await readAsset(file);
    const result = await get(path, 'GET', { Origin: origin, 'Sec-Fetch-Site': 'same-origin' });
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, bytes);
    assert.equal(result.headers['cache-control'], 'no-store');
    assert.equal(result.headers['x-content-type-options'], 'nosniff');
    assert.equal(result.headers['cross-origin-resource-policy'], 'same-origin');
    assert.equal(result.headers['access-control-allow-origin'], undefined);
    assert.equal(result.headers['content-type'], (file.endsWith('.html') ? 'text/html' : 'text/javascript') + '; charset=utf-8');
    assert.equal(result.headers['content-security-policy'],
      "default-src 'none'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const head = await get(path, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal(Number(head.headers['content-length']), bytes.length);
  }
  const page = (await get('/', 'GET', { 'Sec-Fetch-Site': 'none' })).body.toString();
  assert.ok(page.includes('src="../../tests/browser/validation.mjs"'));
  for (const path of ['/README.md', '/package.json', '/tests/browser/', '/?query', '/%ZZ',
    '/package/dslens/dist/javascript/browser.js.map', '/tests/browser/index.html?x']) {
    const result = await get(path);
    assert.equal(result.status, 404);
    assert.equal(result.body.length, 0);
  }
  for (const headers of [{ Host: 'example.invalid' }, { Origin: 'null' }, { Origin: 'https://example.invalid' },
    { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    const result = await get('/', 'GET', headers);
    assert.equal(result.status, 403);
    assert.equal(result.body.length, 0);
  }
  for (const method of ['POST', 'OPTIONS', 'PUT']) {
    const result = await get('/', method);
    assert.equal(result.status, 405);
    assert.equal(result.headers.allow, 'GET, HEAD');
    assert.equal(result.body.length, 0);
  }
  console.log('BROWSER_VALIDATION_OK');
} finally {
  await new Promise(resolve => server.close(resolve));
}
