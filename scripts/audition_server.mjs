/**
 * Web Audio 三轨独立混音试听台本地服务（支持 HTTP Range 206 视频流畅拖动）
 *
 * 用法：
 *   node scripts/audition_server.mjs --root ./03_audio/bgm_audition --port 4182
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib_env.mjs';

const args = parseArgs();
const rootDir = path.resolve(args.root || './03_audio/bgm_audition');
const port = Number(args.port || 4182);
const uiFallback = path.join(path.dirname(fileURLToPath(import.meta.url)), 'audition_ui', 'index.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath === '/' && !fs.existsSync(filePath)) filePath = uiFallback;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const stat = fs.statSync(filePath);
  const ctype = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    const start = m ? parseInt(m[1], 10) : 0;
    const end = m && m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': ctype,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': ctype, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(filePath).pipe(res);
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`TVC 3-Stem Audition Console running at http://127.0.0.1:${port}/`);
});
