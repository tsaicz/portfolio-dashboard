// 只供在自己電腦上預覽。網址刻意多一層資料夾，模擬 GitHub Pages。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PREFIX = '/portfolio-dashboard/';
const PORT = Number(process.env.PORT) || 4173;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/') return res.writeHead(302, { Location: PREFIX }).end();
  try {
    if (!path.startsWith(PREFIX)) throw new Error('outside prefix');
    const file = normalize(join(ROOT, decodeURIComponent(path.slice(PREFIX.length)) || 'index.html'));
    const type = TYPES[extname(file)];
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) || !type) throw new Error('not allowed');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('找不到');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}${PREFIX}`));
