/**
 * 统一跨平台环境与命令行参数工具
 * 支持通过环境变量 FFMPEG_PATH / CHROME_PATH / PYTHON_PATH 覆盖本机默认路径
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function resolveFfmpeg() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  const winCandidates = [
    path.join(process.env.USERPROFILE || '', '.gemini', 'antigravity', 'scratch', 'region-recorder', 'ffmpeg.exe'),
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
  ];
  for (const c of winCandidates) {
    if (c && fs.existsSync(c)) return c;
  }
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (probe.status === 0) return 'ffmpeg';
  throw new Error('未找到 ffmpeg，请设置环境变量 FFMPEG_PATH 指向可执行文件。');
}

export function resolveChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('未找到 Chrome/Chromium，请设置环境变量 CHROME_PATH 指向可执行文件。');
}

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

export function probeMedia(ffmpeg, filePath) {
  const res = spawnSync(ffmpeg, ['-i', filePath], { encoding: 'utf8' });
  const stderr = res.stderr || '';
  const dm = stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  const dur = dm ? (+dm[1]) * 3600 + (+dm[2]) * 60 + (+dm[3]) : 0;
  const rm = stderr.match(/Video:.*?,\s*(\d+)x(\d+)/);
  const w = rm ? parseInt(rm[1], 10) : 0;
  const h = rm ? parseInt(rm[2], 10) : 0;
  const fm = stderr.match(/,\s*([\d.]+)\s*fps/);
  const fps = fm ? parseFloat(fm[1]) : 0;
  const hasAudio = /Audio:/.test(stderr);
  return { dur, w, h, fps, hasAudio };
}
