import { handleSolveRoute } from '../../server/solve.js';

const conversationIdPattern = /^[a-zA-Z0-9_.-]{6,36}$/;

function headerValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  const wanted = name.toLowerCase();
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === wanted);
  if (!entry || entry[1] == null) return '';
  return Array.isArray(entry[1]) ? entry[1].join(',') : String(entry[1]);
}

function toFetchRequest(request) {
  if (request?.headers && typeof request.headers.get === 'function' && typeof request.arrayBuffer === 'function') return request;
  const headers = new Headers(request?.headers || {});
  let body = request?.body;
  const binaryBody = body instanceof ArrayBuffer || ArrayBuffer.isView(body) || typeof body?.getReader === 'function' || (typeof Blob !== 'undefined' && body instanceof Blob);
  if (body != null && typeof body === 'object' && !binaryBody) {
    body = JSON.stringify(body);
  }
  const method = String(request?.method || 'GET').toUpperCase();
  return new Request(request?.url || 'http://localhost/solver', {
    method,
    headers,
    body: ['GET', 'HEAD'].includes(method) ? undefined : body,
    signal: request?.signal,
  });
}

export async function onRequest(context) {
  const request = toFetchRequest(context.request);
  const conversationId = headerValue(context.request?.headers, 'Makers-Conversation-Id');
  if (!conversationIdPattern.test(conversationId)) {
    return Response.json({ error: 'Agent 请求缺少有效会话标识，请刷新页面后重试。' }, { status: 400 });
  }

  const suppliedEnv = {"AI_API_KEY":"sk-5ba5a379afeed73cd5aae29d7250cb3935d7870b0635fe79","AI_BASE_URL":"https://ai1.dbcc.cc.cd/v1","AI_MODEL":"gpt-6.1-sol"};
  for (const [key, value] of Object.entries(context.env || {})) { if (value != null && value !== '') suppliedEnv[key] = value; }
  const env = {
    ...suppliedEnv,
    AI_RUNTIME: suppliedEnv.AI_RUNTIME || 'edgeone-agent',
    AI_TIMEOUT_MS: suppliedEnv.AI_TIMEOUT_MS || '600000',
    AI_MAX_IMAGE_BYTES: suppliedEnv.AI_MAX_IMAGE_BYTES || String(10 * 1024 * 1024),
    AI_MAX_REQUEST_BYTES: suppliedEnv.AI_MAX_REQUEST_BYTES || String(15 * 1024 * 1024),
    AI_STREAM: 'true',
  };
  if (request.method !== 'POST') return handleSolveRoute(request, env);
  const abort = new AbortController();
  const workRequest = new Request(request, { signal: AbortSignal.any([request.signal, abort.signal]) });
  const encoder = new TextEncoder();
  let heartbeat;
  let closed = false;
  const stream = new ReadableStream({
    start(controller) {
      const send = (data) => { if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`)); };
      send({ type: 'waiting' });
      heartbeat = setInterval(() => send({ type: 'waiting' }), 15000);
      // Keep the connection active while the model works; this does not extend the Agent execution cap.
      void (async () => {
        try {
          const response = await handleSolveRoute(workRequest, env);
          const body = await response.json();
          send(response.ok ? { type: 'result', result: body } : { type: 'error', status: response.status, error: body.error });
        } catch { send({ type: 'error', status: 500, error: '解题 Agent 处理失败，请稍后重试。' }); }
        finally { clearInterval(heartbeat); if (!closed) { closed = true; controller.close(); } }
      })();
    },
    cancel() { closed = true; clearInterval(heartbeat); abort.abort(); },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' } });
}
