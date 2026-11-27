import test from 'node:test';
import assert from 'node:assert/strict';
import { handleSolve, handleSolveRoute } from '../server/solve.js';
import { onRequest as agentRequest } from '../agents/solver/index.js';
import { validateResult } from '../shared/result.js';
import { samples } from '../samples.js';
import { readSolveResponse } from '../shared/api-response.js';
const payload = { subject: '数学', grade: '高二', style: '循序渐进', showMistakes: true, text: '求 x² − 2x + 3 的最小值。', image: null };
const request = (data = payload, headers = {}) => new Request('https://example.com/solver', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });
const env = { AI_API_KEY: 'test-secret', AI_BASE_URL: 'https://provider.example/v1', AI_MODEL: 'vision-test' };
test('Agent requires a valid conversation id and reports configuration/authentication errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 401 }));
  const missing = await agentRequest({ request: request() , env: {} }); assert.equal(missing.status, 400);
  const diagnostics = await agentRequest({ request: new Request('https://example.com/solver', { headers: { 'Makers-Conversation-Id': 'conv_1234567890' } }), env: {} });
  const configured = (await diagnostics.json()).configured;
  const response = await agentRequest({ request: request(payload, { 'Makers-Conversation-Id': 'conv_1234567890' }), env: {} });
  await assert.rejects(readSolveResponse(response), configured ? /认证失败/ : /尚未配置/);
});
test('Agent entry validates requests without external SDK dependencies', async () => {
  const invalid = await agentRequest({ request: request({ ...payload, text: '' }, { 'Makers-Conversation-Id': 'conv_1234567890' }), env: { AI_API_KEY: 'unused' } });
  await assert.rejects(readSolveResponse(invalid), /上传图片或输入题目/);
});
test('waits ten minutes before cancelling the model request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  const pending = handleSolve(request(), env, async (_url, options) => {
    signal = options.signal;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true }));
  });
  // Allow request parsing to complete and install the timeout.
  while (!signal) await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(599_999); assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  const response = await pending; assert.equal(response.status, 504);
  assert.match((await response.json()).error, /10 分钟/);
});
test('Agent diagnostics expose limits only and enforce the ten-minute model timeout', async (t) => {
  const response = await agentRequest({ request: new Request('https://example.com/solver', { headers: { 'Makers-Conversation-Id': 'conv_1234567890' } }), env: {} });
  const config = await response.json();
  assert.equal(config.environment, 'edgeone-agent'); assert.equal(config.timeoutSeconds, 600); assert.equal(config.maxImageBytes, 10 * 1024 * 1024);
  assert.ok(!JSON.stringify(config).includes('AI_API_KEY'));
  const local = await handleSolveRoute(new Request('http://localhost/solver'), {});
  assert.equal((await local.json()).timeoutSeconds, 600);
  t.mock.timers.enable({ apis: ['setTimeout'] }); let signal;
  const pending = handleSolve(request(), { ...env, AI_RUNTIME: 'edgeone-agent', AI_TIMEOUT_MS: '600000' }, async (_url, options) => {
    signal = options.signal;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')), { once: true }));
  });
  while (!signal) await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(599999); assert.equal(signal.aborted, false); t.mock.timers.tick(1);
  const timeout = await pending; assert.equal(timeout.status, 504); assert.match((await timeout.json()).error, /600 秒/);
});
test('cloud image boundary rejects 6 MB raw images without recompression or upstream call', async () => {
  const form = new FormData(); for (const [key, value] of Object.entries(payload)) if (key !== 'image') form.set(key, String(value));
  form.set('imageFile', new File([Buffer.alloc(6 * 1024 * 1024)], 'large.png', { type: 'image/png' }));
  const response = await handleSolve(new Request('https://example.com/solver', { method: 'POST', body: form }), { ...env, AI_MAX_IMAGE_BYTES: String(5 * 1024 * 1024), AI_MAX_REQUEST_BYTES: String(6 * 1024 * 1024) }, () => assert.fail('No real model call'));
  assert.equal(response.status, 413); assert.match((await response.json()).error, /5 MB/);
});
test('rejects invalid inputs before model call', async () => {
  const invalid = [ { ...payload, subject: '英语' }, { ...payload, image: 'data:text/html,<img>' }, { ...payload, text: '' }, { ...payload, text: 'x'.repeat(4001) } ];
  for (const data of invalid) assert.equal((await handleSolve(request(data), env, () => assert.fail('must not call upstream'))).status, 400);
});
test('enforces request size and same-origin boundary', async () => {
  assert.equal((await handleSolve(request(payload, { Origin: 'https://other.example' }), env)).status, 403);
  assert.equal((await handleSolve(request(payload, { 'Content-Length': String(15 * 1024 * 1024 + 1) }), env)).status, 413);
  assert.equal((await handleSolve(new Request('https://example.com/solver'), env)).status, 405);
});
test('accepts proxy-rewritten browser same-origin requests without calling model', async () => {
  const response = await handleSolve(request({ ...payload, text: '' }, { Origin: 'https://public.example', 'Sec-Fetch-Site': 'same-origin' }), env, () => assert.fail('No model call'));
  assert.equal(response.status, 400);
});
test('allows local loopback aliases only at the same port and protocol', async () => {
  const make = (origin) => new Request('http://localhost:4173/solver', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, text: '' }) });
  for (const origin of ['http://127.0.0.1:4173', 'http://[::1]:4173', 'http://localhost:4173']) assert.equal((await handleSolve(make(origin), env)).status, 400);
  for (const origin of ['http://127.0.0.1:4174', 'https://localhost:4173', 'http://localhost.evil.example:4173']) assert.equal((await handleSolve(make(origin), env)).status, 403);
});
test('rejects malformed and explicitly cross-site requests; allowlist matches exact origins', async () => {
  for (const origin of ['null', 'invalid', 'https://example.com/path', 'https://example.com.evil']) assert.equal((await handleSolve(request(payload, { Origin: origin }), env)).status, 403);
  assert.equal((await handleSolve(request(payload, { Origin: 'https://example.com', 'Sec-Fetch-Site': 'cross-site' }), env)).status, 403);
  const configured = { ...env, AI_ALLOWED_ORIGINS: 'https://public.example, https://second.example' };
  assert.equal((await handleSolve(request({ ...payload, text: '' }, { Origin: 'https://public.example' }), configured)).status, 400);
  assert.equal((await handleSolve(request(payload, { Origin: 'https://public.example.evil' }), configured)).status, 403);
});
test('passes image + options to vision model and validates reply', async () => {
  const response = await handleSolve(request({ ...payload, image: 'data:image/jpeg;base64,/9j/AA==' }), env, async (url, options) => {
    assert.equal(url, 'https://provider.example/v1/chat/completions'); assert.equal(options.headers.Authorization, 'Bearer test-secret');
    const body = JSON.parse(options.body); assert.equal(body.model, 'vision-test'); assert.equal(body.messages[1].content[1].type, 'image_url'); assert.match(body.messages[1].content[0].text, /高二/);
    return Response.json({ choices: [{ message: { content: '```json\n' + JSON.stringify(samples[0]) + '\n```' } }] });
  });
  assert.equal(response.status, 200); const result = await response.json(); assert.equal(result.answer, samples[0].answer); assert.ok(!JSON.stringify(result).includes('test-secret'));
});
test('consumes chunked upstream SSE and returns the validated full solution', async () => {
  const answer = JSON.stringify(samples[0]);
  const split = Math.floor(answer.length / 2);
  const encoder = new TextEncoder();
  const events = [answer.slice(0, split), answer.slice(split)].map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
  const stream = new ReadableStream({ start(controller) { controller.enqueue(encoder.encode(events.slice(0, 41))); controller.enqueue(encoder.encode(events.slice(41))); controller.close(); } });
  const response = await handleSolve(request(), { ...env, AI_STREAM: 'true' }, async () => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(response.status, 200); assert.equal((await response.json()).answer, samples[0].answer);
});
test('multipart uploads preserve original bytes larger than the former edge limit', async () => {
  const bytes = Buffer.alloc(2 * 1024 * 1024, 137);
  const form = new FormData();
  for (const [key, value] of Object.entries(payload)) if (key !== 'image') form.set(key, String(value));
  form.set('imageFile', new File([bytes], 'original.png', { type: 'image/png' }));
  const response = await handleSolve(new Request('https://example.com/solver', { method: 'POST', body: form }), env, async (_url, options) => {
    const url = JSON.parse(options.body).messages[1].content[1].image_url.url;
    assert.ok(url.startsWith('data:image/png;base64,'));
    assert.deepEqual(Buffer.from(url.split(',')[1], 'base64'), bytes);
    return Response.json({ choices: [{ message: { content: JSON.stringify(samples[0]) } }] });
  });
  assert.equal(response.status, 200);
});
test('rejects oversize and invalid multipart files without degrading or calling model', async () => {
  for (const [size, type, expected] of [[10 * 1024 * 1024 + 1, 'image/png', 413], [10, 'text/html', 400]]) {
    const form = new FormData(); for (const [key, value] of Object.entries(payload)) if (key !== 'image') form.set(key, String(value));
    form.set('imageFile', new File([Buffer.alloc(size)], 'test.png', { type }));
    const response = await handleSolve(new Request('https://example.com/solver', { method: 'POST', body: form }), env, () => assert.fail('No upstream request allowed'));
    assert.equal(response.status, expected);
  }
});
test('returns understandable failures for unclear, broken and busy model results', async () => {
  for (const [upstream, expected] of [ [Response.json({ choices: [{ message: { content: JSON.stringify({ status: 'unclear', message: '缺少图形' }) } }] }), 422], [Response.json({ choices: [{ message: { content: '{}' } }] }), 502], [new Response('', { status: 429 }), 429], [new Response('', { status: 401 }), 502] ]) {
    assert.equal((await handleSolve(request(), env, async () => upstream)).status, expected);
  }
});
test('all local samples contain coherent complete result structures', () => { for (const sample of samples) assert.equal(validateResult(sample).steps.length, 3); assert.throws(() => validateResult({ steps: 'bad' })); });
test('summaries survive validation while older history stays readable', () => {
  const current = validateResult(samples[0]); assert.deepEqual(current.summary, samples[0].summary);
  const legacy = { ...samples[0] }; delete legacy.summary;
  assert.equal(validateResult(legacy).summary, undefined);
  assert.equal(validateResult({ ...samples[0], summary: { focus: '只有考点' } }).summary, undefined);
});
test('fresh model responses must include the complete question-specific summary', async () => {
  const incomplete = { ...samples[0] }; delete incomplete.summary;
  const response = await handleSolve(request(), env, async () => Response.json({ choices: [{ message: { content: JSON.stringify(incomplete) } }] }));
  assert.equal(response.status, 502); assert.match((await response.json()).error, /考查总结/);
});
