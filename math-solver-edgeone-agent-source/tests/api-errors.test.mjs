import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { serveSolve } from '../scripts/local-api.mjs';
import { handleSolve } from '../server/solve.js';
import { readSolveResponse } from '../shared/api-response.js';

test('non-JSON responses retain status and distinguish routing from timeouts', async () => {
  for (const status of [200, 404, 405, 413, 500, 502, 504, 524]) {
    await assert.rejects(readSolveResponse(new Response('<html>proxy error</html>', { status, headers: { 'Content-Type': 'text/html' } })), new RegExp(`HTTP ${status}`));
  }
  await assert.rejects(readSolveResponse(Response.json({ error: '模型不存在' }, { status: 502 })), /模型不存在/);
  await assert.rejects(readSolveResponse(new Response('broken', { headers: { 'Content-Type': 'application/json' } })), /无法读取的 JSON/);
});
test('local HTTP API returns JSON for exceptions and multipart failures', async () => {
  let fail = true;
  const server = http.createServer((req, res) => serveSolve(req, res, new URL(req.url, 'http://' + req.headers.host), fail ? async () => { throw new Error('private exception'); } : handleSolve, {}));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const url = `http://127.0.0.1:${server.address().port}/solver`;
    const error = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(error.status, 500); assert.match(error.headers.get('content-type'), /application\/json/);
    assert.ok(!(await error.text()).includes('private exception'));
    fail = false;
    const form = new FormData(); form.set('subject', 'invalid'); form.set('showMistakes', 'true');
    form.set('imageFile', new File([Buffer.alloc(2 * 1024 * 1024)], 'test.png', { type: 'image/png' }));
    const invalid = await fetch(url, { method: 'POST', body: form });
    assert.equal(invalid.status, 400); assert.match(invalid.headers.get('content-type'), /application\/json/);
    const malformed = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'multipart/form-data' }, body: 'missing-boundary' });
    assert.equal(malformed.status, 400); assert.match(malformed.headers.get('content-type'), /application\/json/);
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
