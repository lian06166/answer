import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { onRequest } from '../dist/agents/solver/index.js';
import { readSolveResponse } from '../shared/api-response.js';
import { samples } from '../samples.js';

const headers = { 'Makers-Conversation-Id': 'conv_0123456789abcdef0123456789a', 'Origin': 'https://example.com', 'Sec-Fetch-Site': 'same-origin' };
const payload = { subject: '数学', grade: '高二', style: '循序渐进', showMistakes: true, text: '求解题目' };
const env = { AI_API_KEY: 'mock-secret', AI_BASE_URL: 'https://mock.example/v1', AI_MODEL: 'mock-vision' };
const request = () => new Request('https://example.com/solver', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });

test('built Agent streams waiting before a delayed upstream result and preserves original images', async (t) => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const bytes = Buffer.from([137, 80, 78, 71, 0, 255, 1]);
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.stream, true);
    assert.deepEqual(Buffer.from(body.messages[1].content[1].image_url.url.split(',')[1], 'base64'), bytes);
    await pending;
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(samples[0]) } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  });
  const form = new FormData();
  for (const [key, value] of Object.entries(payload)) form.set(key, String(value));
  form.set('imageFile', new File([bytes], 'original.png', { type: 'image/png' }));
  const response = await onRequest({ request: new Request('https://example.com/solver', { method: 'POST', headers, body: form }), env });
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const [first, second] = response.body.tee();
  const reader = first.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value), /waiting/);
  void reader.cancel();
  release();
  const result = await readSolveResponse(new Response(second, { headers: response.headers }));
  assert.equal(result.answer, samples[0].answer);
});
test('Agent surfaces upstream errors and interrupted streams', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 504 }));
  await assert.rejects(readSolveResponse(await onRequest({ request: request(), env })), /HTTP 504/);
  const stream = new Response('data: {"type":"waiting"}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  await assert.rejects(readSolveResponse(stream), /提前中断/);
});
test('Agent rejects malformed conversation headers before model calls', async () => {
  for (const value of ['', 'abc', 'conv_' + 'a'.repeat(32), 'bad/id']) {
    const req = new Request('https://example.com/solver', { headers: { 'Makers-Conversation-Id': value } });
    assert.equal((await onRequest({ request: req, env })).status, 400);
  }
});
test('build keeps credentials out of static files and excludes obsolete cloud routes', async () => {
  const files = await readdir(new URL('../dist/', import.meta.url), { recursive: true });
  assert.ok(!files.some((file) => file.includes('.env') || file.includes('cloud-functions') || file.includes('edge-functions')));
  const entry = await readFile(new URL('../dist/agents/solver/index.js', import.meta.url), 'utf8');
  assert.ok(!/^import /m.test(entry));
  for (const file of files) {
    if (file.startsWith('agents/') || file.startsWith('agents\\') || !/\.(js|json|html|css)$/.test(file)) continue;
    const contents = await readFile(new URL('../dist/' + file.replaceAll('\\', '/'), import.meta.url), 'utf8');
    assert.ok(!/sk-[a-zA-Z0-9]{20,}/.test(contents), 'Static assets must not contain an API key');
  }
  const config = JSON.parse(await readFile(new URL('../edgeone.json', import.meta.url), 'utf8'));
  assert.equal(config.agents.timeout, 3600); assert.equal(config.agents.dir, 'agents');
});
