export async function* readEvents(body) {
  if (!body) throw new Error('响应数据流为空。');
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = (block) => block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, '\n');
      if (buffer.length > 1_000_000) throw new Error('响应数据过大。');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const data = parse(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        if (data) yield data;
      }
      if (done) { const data = parse(buffer); if (data) yield data; break; }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
