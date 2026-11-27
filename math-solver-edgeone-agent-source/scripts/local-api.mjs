export async function serveSolve(req, res, url, handler, env) {
  try {
    const chunks = []; let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 15 * 1024 * 1024) {
        res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: '请求过大，请上传不超过 10 MB 的原图。' })); return;
      }
      chunks.push(chunk);
    }
    const request = new Request(url.href, { method: req.method, headers: req.headers, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Buffer.concat(chunks) }) });
    const response = await handler(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.flushHeaders();
    if (response.body) {
      const reader = response.body.getReader();
      const cancel = () => { void reader.cancel().catch(() => {}); };
      res.on('close', cancel);
      try {
        while (!res.destroyed) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!res.write(value)) await new Promise((resolve) => { const finish = () => { res.off('drain', finish); res.off('close', finish); resolve(); }; res.once('drain', finish); res.once('close', finish); });
        }
      } finally { res.off('close', cancel); reader.releaseLock(); }
    }
    res.end();
  } catch {
    // Do not expose exceptions that may contain upstream credentials or image data.
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: '本地解题接口处理异常（HTTP 500）。请重新选择图片并重试。' }));
    } else res.destroy();
    console.error('Local Agent handler failed (HTTP 500); request contents omitted.');
  }
}
