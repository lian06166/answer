import { mkdir, copyFile, cp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
await mkdir(dist, { recursive: true });
for (const file of ['index.html', 'styles.css', 'ui.css', 'app.js', 'icons.js', 'samples.js', 'favicon.svg', 'edgeone.json']) await copyFile(path.join(root, file), path.join(dist, file));
await mkdir(path.join(dist, 'shared'), { recursive: true });
for (const file of ['result.js', 'api-response.js', 'sse.js']) await copyFile(path.join(root, 'shared', file), path.join(dist, 'shared', file));
await cp(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
// All browser dependencies and fonts are vendored: no runtime CDN calls.
const vendor = path.join(dist, 'vendor/katex'); await mkdir(vendor, { recursive: true });
await copyFile(path.join(root, 'node_modules/lucide/dist/umd/lucide.min.js'), path.join(dist, 'vendor/lucide.min.js'));
await copyFile(path.join(root, 'node_modules/lucide/LICENSE'), path.join(dist, 'vendor/LUCIDE-LICENSE'));
await copyFile(path.join(root, 'node_modules/katex/dist/katex.min.js'), path.join(vendor, 'katex.min.js'));
await copyFile(path.join(root, 'node_modules/katex/dist/katex.min.css'), path.join(vendor, 'katex.min.css'));
await copyFile(path.join(root, 'node_modules/katex/dist/contrib/auto-render.min.js'), path.join(vendor, 'auto-render.min.js'));
await cp(path.join(root, 'node_modules/katex/dist/fonts'), path.join(vendor, 'fonts'), { recursive: true });
await copyFile(path.join(root, 'node_modules/katex/LICENSE'), path.join(vendor, 'LICENSE'));
for (const type of ['edge-functions', 'cloud-functions']) {
  try { await unlink(path.join(dist, type, 'api/solve.js')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const directory of [`${type}/api`, type]) { try { await rmdir(path.join(dist, directory)); } catch (error) { if (!['ENOENT', 'ENOTEMPTY'].includes(error.code)) throw error; } }
}
// Inline local modules so the Agent entry is portable and has no npm runtime dependencies.
const inline = async (file) => (await readFile(path.join(root, file), 'utf8')).replace(/^import[^\n]*\n/gm, '').replace(/^export /gm, '');
const modules = [];
for (const file of ['shared/result.js', 'shared/sse.js', 'server/solve.js']) modules.push(await inline(file));
const entry = (await readFile(path.join(root, 'agents/solver/index.js'), 'utf8')).replace(/^import[^\n]*\n/gm, '');
await mkdir(path.join(dist, 'agents/solver'), { recursive: true });
await writeFile(path.join(dist, 'agents/solver/index.js'), modules.join('\n') + '\n' + entry);
await writeFile(path.join(dist, 'package.json'), JSON.stringify({ name: 'photo-tutor-agent-runtime', private: true, type: 'module', engines: { node: '>=20.12' } }, null, 2) + '\n');
console.log('Build complete: dist/ with static frontend and EdgeOne Agent /solver (no embedded credentials)');
