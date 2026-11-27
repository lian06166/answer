import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { onRequest as handleAgentRequest } from '../agents/solver/index.js';
import { serveSolve } from './local-api.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
try { process.loadEnvFile(path.join(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const port = Number(process.env.PORT || 4173);
const app = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `localhost:${port}`}`);
    if (url.pathname === '/solver') {
      await serveSolve(req, res, url, (request) => handleAgentRequest({ request, env: { ...process.env, AI_RUNTIME: 'local-agent' } }), process.env); return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    if (['/agents/', '/edge-functions/', '/cloud-functions/'].some((prefix) => requested.startsWith(prefix))) { res.writeHead(404); res.end('Not Found'); return; }
    const target = path.resolve(dist, '.' + requested);
    if (!target.startsWith(dist + path.sep) || !(await stat(target)).isFile()) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : await readFile(target));
  } catch { res.writeHead(404); res.end('Not Found'); }
});
app.listen(port, '127.0.0.1', () => console.log(`Local preview: http://localhost:${port} (run npm run build after edits)`));
