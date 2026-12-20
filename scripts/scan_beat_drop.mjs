/**
 * 20ms RMS 波形扫描工具：精准锁定配乐骤停留白与重拍爆发帧（50fps 单帧精度）
 *
 * 用法：
 *   node scripts/scan_beat_drop.mjs --audio ./03_audio/bgm.wav --from 8.5 --to 12.5 [--fps 50]
 */
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveFfmpeg, parseArgs } from './lib_env.mjs';

const args = parseArgs();
if (!args.audio) {
  throw new Error('请通过 --audio 指定配乐文件（.wav/.mp3/.mp4）');
}
const audioPath = path.resolve(args.audio);
const fromSec = parseFloat(args.from ?? '0');
const toSec = parseFloat(args.to ?? String(fromSec + 4));
const fps = parseFloat(args.fps ?? '50');
const dur = Math.max(0.1, toSec - fromSec);
const sr = 48000;
const winSamples = Math.round(sr / fps); // 50fps -> 20ms = 960 采样点

const ffmpeg = resolveFfmpeg();
const buf = execFileSync(ffmpeg, [
  '-v', 'error', '-ss', String(fromSec), '-t', String(dur),
  '-i', audioPath, '-vn', '-f', 'f32le', '-acodec', 'pcm_f32le',
  '-ar', String(sr), '-ac', '1', '-',
], { maxBuffer: 64 * 1024 * 1024 });

const pcm = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const rows = [];
for (let i = 0; i + winSamples <= pcm.length; i += winSamples) {
  let sumSq = 0;
  for (let j = 0; j < winSamples; j++) sumSq += pcm[i + j] * pcm[i + j];
  const rms = Math.sqrt(sumSq / winSamples);
  rows.push({ t: fromSec + i / sr, frame: Math.round((fromSec + i / sr) * fps), rms });
}

// 寻找能量跳变最大的重拍爆发点（当前帧 vs 前 3 帧均值）
let bestDrop = null;
for (let i = 3; i < rows.length; i++) {
  const prevAvg = (rows[i - 1].rms + rows[i - 2].rms + rows[i - 3].rms) / 3;
  const jump = rows[i].rms - prevAvg;
  if (!bestDrop || jump > bestDrop.jump) {
    bestDrop = { ...rows[i], jump, prevAvg };
  }
}

console.log(`=== 波形扫描 ${fromSec.toFixed(2)}s -> ${toSec.toFixed(2)}s (@${fps}fps) ===`);
for (const r of rows) {
  const bar = '#'.repeat(Math.min(40, Math.round(r.rms * 65)));
  const mark = bestDrop && r.frame === bestDrop.frame ? '  <-- ★ 建议重拍切镜点' : '';
  console.log(`${r.t.toFixed(2).padStart(6)}s (f=${String(r.frame).padStart(4)}) ${r.rms.toFixed(3)} ${bar}${mark}`);
}
if (bestDrop) {
  console.log(`\n[BEST DROP] t=${bestDrop.t.toFixed(2)}s | frame=${bestDrop.frame} | prev=${bestDrop.prevAvg.toFixed(3)} -> peak=${bestDrop.rms.toFixed(3)}`);
}
