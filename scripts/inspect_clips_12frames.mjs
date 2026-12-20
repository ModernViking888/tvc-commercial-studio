/**
 * 闸门 #2：批量 12 帧高密度验片拼图 + 原生 ASMR 音轨剥离与纯度检测
 *
 * 用法：
 *   node scripts/inspect_clips_12frames.mjs --clips ./02_clips --audio ./03_audio
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolveFfmpeg, parseArgs, probeMedia } from './lib_env.mjs';

const args = parseArgs();
const clipsDir = path.resolve(args.clips || './02_clips');
const audioDir = path.resolve(args.audio || './03_audio');
const ffmpeg = resolveFfmpeg();

if (!fs.existsSync(clipsDir)) {
  throw new Error(`找不到视频目录: ${clipsDir}`);
}
fs.mkdirSync(audioDir, { recursive: true });

const fontCandidates = [
  'C:/Windows/Fonts/consolab.ttf',
  '/System/Library/Fonts/Menlo.ttc',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
];
const fontFile = fontCandidates.find((p) => fs.existsSync(p));

const mp4s = fs.readdirSync(clipsDir)
  .filter((f) => /\.(mp4|mov|mkv)$/i.test(f))
  .sort();

if (!mp4s.length) {
  console.log(`[inspect] 目录 ${clipsDir} 下暂无视频文件。`);
  process.exit(0);
}

for (const filename of mp4s) {
  const fullPath = path.join(clipsDir, filename);
  const tag = path.basename(filename, path.extname(filename));
  const info = probeMedia(ffmpeg, fullPath);
  console.log(`\n[inspect] ${tag}: ${info.w}x${info.h} @ ${info.fps}fps, dur=${info.dur.toFixed(2)}s, audio=${info.hasAudio}`);

  // 1. 均匀抽 12 帧拼成 4x3（可选烧录精确时间戳）
  const fpsSample = 12 / Math.max(info.dur, 0.5);
  const cellW = info.w > info.h ? 440 : 270;
  const outGrid = path.join(clipsDir, `qa_12f_${tag}.jpg`);
  const textFilter = fontFile
    ? `,drawbox=x=6:y=6:w=112:h=34:color=black@0.72:t=fill,drawtext=fontfile='${fontFile.replace(':', '\\:')}':text='%{pts\\:hms}':x=14:y=13:fontsize=20:fontcolor=0xE2B378`
    : '';
  const vf = `fps=${fpsSample.toFixed(4)},scale=${cellW}:-2${textFilter},tile=4x3:padding=8:margin=8:color=0x111214`;
  execFileSync(ffmpeg, [
    '-v', 'error', '-y', '-i', fullPath,
    '-frames:v', '1', '-vf', vf, '-q:v', '3', outGrid,
  ], { stdio: 'inherit' });
  console.log(`  -> 12 帧拼图: ${outGrid}`);

  // 2. 剥离原生音轨并做能量与 >2kHz 高频纯度检测（辅助识别混入音乐/嗡声的脏轨）
  if (info.hasAudio) {
    const outWav = path.join(audioDir, `raw_${tag}.wav`);
    execFileSync(ffmpeg, [
      '-v', 'error', '-y', '-i', fullPath,
      '-vn', '-acodec', 'pcm_s16le', '-ar', '48000', '-ac', '2', outWav,
    ]);
    const rAll = spawnSync(ffmpeg, ['-i', outWav, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
    const rHi = spawnSync(ffmpeg, ['-i', outWav, '-af', 'highpass=f=2000,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
    const mean = (rAll.stderr || '').match(/mean_volume:\s*([-\d.]+)\s*dB/)?.[1] ?? '?';
    const max = (rAll.stderr || '').match(/max_volume:\s*([-\d.]+)\s*dB/)?.[1] ?? '?';
    const hiMean = (rHi.stderr || '').match(/mean_volume:\s*([-\d.]+)\s*dB/)?.[1] ?? '?';
    console.log(`  -> 原生音轨: mean=${mean}dB | max=${max}dB | >2kHz=${hiMean}dB -> ${outWav}`);
  }
}
