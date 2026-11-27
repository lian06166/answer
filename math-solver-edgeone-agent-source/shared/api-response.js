import { readEvents } from './sse.js';

export async function readSolveResponse(response) {
  const status = response.status;
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.ok && contentType.includes('text/event-stream')) {
    for await (const data of readEvents(response.body)) {
      let event;
      try { event = JSON.parse(data); } catch { throw new Error('解题 Agent 响应格式有误，请重试。'); }
      if (event.type === 'result') return event.result;
      if (event.type === 'error') throw new Error(event.error || '解题 Agent 处理失败，请重试。');
    }
    throw new Error('解题连接提前中断，尚未收到解析结果，请重试。');
  }
  if (!contentType.includes('application/json')) {
    if (status === 413) throw new Error('服务器拒绝了这张原图的大小（HTTP 413）。请检查云函数上传额度或手动截取题目区域；网站不会自动降低清晰度。');
    if ([408, 504, 524].includes(status)) throw new Error(`服务器或代理提前结束等待（HTTP ${status}）。请检查 EdgeOne Agent 运行状态、超时设置和上游模型服务。`);
    if ([404, 405].includes(status)) throw new Error(`解题 Agent 路由未找到或不支持提交（HTTP ${status}）。本地请运行 npm run dev；部署时确认 agents/solver 已部署。`);
    if (status >= 500) throw new Error(`解题服务器返回异常页面（HTTP ${status}）。请检查服务或部署日志。`);
    throw new Error(`解题 Agent 返回了非 JSON 内容（HTTP ${status}）。请刷新页面，并检查 /solver 路由是否被静态页面或代理重写。`);
  }
  let body;
  try { body = await response.json(); } catch { throw new Error(`解题接口返回了无法读取的 JSON（HTTP ${status}）。请稍后重试。`); }
  if (!response.ok) throw new Error(typeof body?.error === 'string' ? body.error : `解题接口失败（HTTP ${status}）。请检查服务状态。`);
  return body;
}
