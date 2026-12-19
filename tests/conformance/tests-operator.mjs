/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { startOperator } from '../../scripts/test/operator.mjs';

const revision = 'a'.repeat(40);
const receipt = { id: 123, attempt: 1, revision, verified: true, private: 'not-for-client' };
let time = 0;
await assert.rejects(startOperator({ revision: '<script>' }), /TESTS_REF/u);
async function exercise(start, test) {
  const { server, url } = await startOperator({ revision, start }, () => time);
  try {
    const { address, port } = server.address();
    const { origin, hash } = new URL(url);
    assert.equal(address, '127.0.0.1');
    assert.equal(origin, 'http://127.0.0.1:' + port);
    assert.match(hash, /^#[0-9a-f]{64}$/u);
    const auth = { Origin: origin, 'Sec-Fetch-Site': 'same-origin', 'X-DSLens-Session': hash.slice(1) };
    function send(path = '/start', method = 'POST', headers = auth, body = '') {
      return new Promise((resolve, reject) => {
        const req = request({ host: address, port, path, method, headers, agent: false,
          signal: AbortSignal.timeout(5000) }, res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
        });
        req.on('error', reject);
        req.end(body);
      });
    }
    await test(send, auth);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

let calls = 0;
await exercise(async (...args) => {
  calls++;
  assert.deepEqual(args, []);
  await new Promise(resolve => setTimeout(resolve, 25));
  return receipt;
}, async (send, auth) => {
  for (const path of ['/', '/start.js', '/suite.css', '/src/assets/ci.js']) {
    const { status, headers, text } = await send(path, 'GET', {});
    assert.equal(status, 200);
    assert.equal(headers['cache-control'], 'no-store');
    assert.equal(headers['referrer-policy'], 'no-referrer');
    assert.match(headers['content-security-policy'], /frame-ancestors 'none'/u);
    assert.equal(headers['access-control-allow-origin'], undefined);
    assert.ok(text && !text.includes(auth['X-DSLens-Session']));
    assert.doesNotMatch(text, /GH_TOKEN|GITHUB_TOKEN|node:child_process|Authorization|REVISION_SHA/u);
    if (path === '/') assert.ok(text.includes(revision));
    const head = await send(path, 'HEAD', {});
    assert.equal(head.text, '');
    assert.equal(Number(head.headers['content-length']), Buffer.byteLength(text));
  }
  for (const path of ['/start?ref=main', '/start/', '/dispatch.mjs', '/package.json', '/%2e%2e/'])
    assert.equal((await send(path)).status, 404);
  for (const method of ['GET', 'OPTIONS', 'PUT', 'HEAD'])
    assert.equal((await send('/start', method)).status, 405);
  for (const fields of [{ Host: 'localhost' }, { Origin: 'null' }, { Origin: 'https://example.invalid' },
    { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-DSLens-Session': '0' }])
    assert.equal((await send('/start', 'POST', { ...auth, ...fields })).status, 403);
  for (const field of Object.keys(auth)) {
    const headers = { ...auth };
    delete headers[field];
    assert.equal((await send('/start', 'POST', headers)).status, 403);
  }
  assert.equal((await send('/start', 'POST', auth, 'ref=main')).status, 400);
  assert.equal((await send('/cases')).status, 409);
  assert.equal((await send('/cases', 'POST', {})).status, 403);
  assert.equal((await send('/cases', 'GET')).status, 405);
  assert.equal((await send('/cases', 'POST', auth, '123')).status, 400);
  assert.equal(calls, 0);
  const replies = await Promise.all([send(), send()]);
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 410]);
  assert.deepEqual(JSON.parse(replies.find(r => r.status === 200).text), { id: 123, verified: true });
  assert.equal((await send()).status, 410);
  assert.equal(calls, 1);
});

await exercise(() => calls++, async send => {
  time += 300000;
  assert.equal((await send()).status, 410);
  assert.equal(calls, 1);
});
for (const fields of [{ verified: false }, { revision: 'b'.repeat(40) }, { attempt: 2 }])
  await exercise(() => ({ ...receipt, ...fields }), async send => {
    assert.deepEqual(JSON.parse((await send()).text), { id: 123, verified: false });
    assert.equal((await send('/cases')).status, 409);
  });
for (const reason of ['TESTS_BUSY', 'TESTS_CHANGED', 'TESTS_QUEUE', 'private']) {
  await exercise(() => { throw Error(reason); }, async send => {
    const reply = await send();
    assert.equal(reply.status, 409);
    assert.deepEqual(JSON.parse(reply.text), { code: reason === 'private' ? 'TESTS_UNCERTAIN' : reason });
    assert.equal((await send()).status, 410);
  });
}
console.log('OPERATOR_OK');
