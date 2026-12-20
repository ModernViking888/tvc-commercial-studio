/**
 * 0 代码合成音效 · 三轨独立分轨 + 轻电影空间回响旁白 + -14 LUFS 无损封片脚本
 * - Dry(94%) + Wet(24%, 260-3800Hz 单级短厅堂 7ms 立体声) 电影室空间回响，清晰磁性不发空
 * - 音乐 × 旁白 × 原生 ASMR 三条物理独立轨，导出至 03_audio/bgm_audition/
 * - 若存在静音视频底片，直接 -c:v copy 秒级无损封片到 05_最终整片/
 *
 * 用法：
 *   node scripts/mix_three_stems.mjs --config ./tvc_config.json --bgm ./03_audio/bgm.wav \
 *     [--voice us_male] [--reverb true] [--bgmVol 1.0] [--voVol 0.95] [--asmrVol 0.10]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveFfmpeg, parseArgs } from './lib_env.mjs';

const SR = 48000;
const args = parseArgs();
if (!args.config) throw new Error('请通过 --config 指定 tvc_config.json');

const cfgPath = path.resolve(args.config);
const cfgDir = path.dirname(cfgPath);
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const ffmpeg = resolveFfmpeg();

const totalSec = Number(cfg.durationSec || 21.0);
const totalSamples = Math.round(totalSec * SR);
const audioDir = path.resolve(cfgDir, cfg.paths?.audioDir || './03_audio');
const voDir = path.join(audioDir, 'vo_takes');
const audDir = path.join(audioDir, 'bgm_audition');
const finalDir = path.resolve(cfgDir, cfg.paths?.finalDir || './05_最终整片');
fs.mkdirSync(audDir, { recursive: true });
fs.mkdirSync(finalDir, { recursive: true });

const bgmSrc = path.resolve(args.bgm || cfg.audio?.bgmFile || path.join(audioDir, 'bgm.wav'));
const voiceId = String(args.voice || cfg.audio?.defaultVoice || 'us_male');
const useReverb = args.reverb !== 'false';
const bgmVol = Number(args.bgmVol ?? cfg.audio?.bgmVol ?? 1.0);
const voVol = Number(args.voVol ?? cfg.audio?.voVol ?? 0.95);
const asmrVol = Number(args.asmrVol ?? cfg.audio?.asmrVol ?? 0.10);

function decodeStereoF32(srcPath, durSec = 0, extraAf = '') {
  const ffArgs = ['-v', 'error', '-i', srcPath];
  if (durSec > 0) ffArgs.push('-t', String(durSec));
  if (extraAf) ffArgs.push('-af', extraAf);
  ffArgs.push('-vn', '-f', 'f32le', '-acodec', 'pcm_f32le', '-ar', String(SR), '-ac', '2', '-');
  const buf = execFileSync(ffmpeg, ffArgs, { maxBuffer: 64 * 1024 * 1024 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

function normalizePeak(pcm, targetPeak = 0.82) {
  let maxV = 1e-6;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > maxV) maxV = a;
  }
  const gain = Math.min(20, targetPeak / maxV);
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] * gain;
  return out;
}

function mixInto(bus, pcm, atSec, gain = 1.0, fadeInSec = 0.015, fadeOutSec = 0.22) {
  const startFrame = Math.round(atSec * SR);
  const frames = Math.floor(pcm.length / 2);
  const fi = Math.max(1, Math.round(fadeInSec * SR));
  const fo = Math.max(1, Math.round(fadeOutSec * SR));
  for (let i = 0; i < frames; i++) {
    const dst = startFrame + i;
    if (dst < 0 || dst >= totalSamples) continue;
    let env = 1.0;
    if (i < fi) env *= i / fi;
    if (i > frames - fo) env *= Math.max(0, (frames - i) / fo);
    bus[dst * 2] += pcm[i * 2] * gain * env;
    bus[dst * 2 + 1] += pcm[i * 2 + 1] * gain * env;
  }
}

function saveMp3(pcm, outPath, extraAf = '') {
  const ffArgs = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-'];
  if (extraAf) ffArgs.push('-af', extraAf);
  ffArgs.push('-c:a', 'libmp3lame', '-b:a', '256k', outPath);
  execFileSync(ffmpeg, ffArgs, { input: Buffer.from(pcm.buffer), maxBuffer: 64 * 1024 * 1024 });
}

// 1. 合成旁白轨（Dry/Wet 并行轻电影空间回响）
const voBus = new Float32Array(totalSamples * 2);
const duckEnv = new Float32Array(totalSamples).fill(1.0);
for (const line of cfg.voiceover?.lines || []) {
  const fpath = path.join(voDir, `${voiceId}_${line.id}.mp3`);
  if (!fs.existsSync(fpath)) {
    console.warn(`[warn] 缺少旁白文件: ${fpath}`);
    continue;
  }
  const dryAf = 'highpass=f=75,equalizer=f=145:t=q:w=1.1:g=2.4,equalizer=f=3600:t=q:w=1.4:g=1.2,apad=pad_dur=1.2';
  const dry = normalizePeak(decodeStereoF32(fpath, 0, dryAf), 0.80);
  const frames = Math.floor(dry.length / 2);
  let combined = dry;

  if (useReverb) {
    const wetAf = 'highpass=f=260,lowpass=f=3800,apad=pad_dur=1.2,aecho=0.72:0.78:38|73|121|181:0.22|0.15|0.10|0.06';
    const wet = normalizePeak(decodeStereoF32(fpath, 0, wetAf), 0.34);
    const len = Math.min(dry.length, wet.length);
    const shiftSamples = Math.round(0.007 * SR);
    const mixFrames = Math.floor(len / 2);
    combined = new Float32Array(len);
    for (let f = 0; f < mixFrames; f++) {
      const fR = Math.max(0, f - shiftSamples);
      combined[f * 2] = dry[f * 2] * 0.94 + wet[f * 2] * 0.24;
      combined[f * 2 + 1] = dry[f * 2 + 1] * 0.94 + wet[fR * 2 + 1] * 0.24;
    }
  }
  const atSec = Number(line.atSec ?? 0.5);
  mixInto(voBus, combined, atSec, 1.0, 0.015, 0.22);

  // 配乐侧链柔和让位区间
  const activeDur = Math.max(1.2, frames / SR - 1.05);
  const i0 = Math.max(0, Math.round((atSec - 0.15) * SR));
  const i1 = Math.min(totalSamples - 1, Math.round((atSec + activeDur + 0.20) * SR));
  for (let i = i0; i <= i1; i++) duckEnv[i] = 0.78;
}
for (let i = 1; i < totalSamples; i++) duckEnv[i] = duckEnv[i - 1] * 0.9985 + duckEnv[i] * 0.0015;
for (let i = totalSamples - 2; i >= 0; i--) duckEnv[i] = duckEnv[i + 1] * 0.9985 + duckEnv[i] * 0.0015;

const outVoName = useReverb ? `vo_${voiceId}_reverb.mp3` : `vo_${voiceId}.mp3`;
saveMp3(voBus, path.join(audDir, outVoName));

// 2. 合成纯净配乐轨（自动无缝循环/截断 + 首尾柔和淡入淡出）
const bgmBus = new Float32Array(totalSamples * 2);
if (fs.existsSync(bgmSrc)) {
  const polishAf = 'highpass=f=32,equalizer=f=90:t=q:w=1.0:g=1.4,equalizer=f=7500:t=q:w=1.2:g=1.0';
  const rawMusic = normalizePeak(decodeStereoF32(bgmSrc, 0, polishAf), 0.84);
  const mFrames = Math.max(1, Math.floor(rawMusic.length / 2));
  for (let i = 0; i < totalSamples; i++) {
    const t = i / SR;
    let env = 1.0;
    if (t < 0.35) env *= t / 0.35;
    if (t > totalSec - 2.2) env *= Math.max(0, (totalSec - t) / 2.2);
    const srcIdx = i % mFrames;
    const g = env * duckEnv[i];
    bgmBus[i * 2] = (rawMusic[srcIdx * 2] || 0) * g;
    bgmBus[i * 2 + 1] = (rawMusic[srcIdx * 2 + 1] || 0) * g;
  }
  saveMp3(bgmBus, path.join(audDir, 'pure_bgm_active.mp3'), 'loudnorm=I=-14:TP=-1.5:LRA=9');
} else {
  console.warn(`[warn] 未找到配乐文件: ${bgmSrc}，配乐轨留空。`);
}

// 3. 合成纯净原生 ASMR 轨（从各镜 raw_*.wav 读取，绝不添加代码合成电子音效）
const asmrBus = new Float32Array(totalSamples * 2);
for (const sc of cfg.scenes || []) {
  if (!sc.clipFile || sc.muteAsmr) continue;
  const tag = path.basename(sc.clipFile, path.extname(sc.clipFile));
  const rawWav = path.join(audioDir, `raw_${tag}.wav`);
  if (!fs.existsSync(rawWav)) continue;
  const dur = Number(sc.end) - Number(sc.start);
  const segPcm = normalizePeak(decodeStereoF32(rawWav, dur, 'highpass=f=80'), 0.65);
  mixInto(asmrBus, segPcm, Number(sc.start), Number(sc.asmrGain ?? 0.6), 0.08, 0.12);
}
saveMp3(asmrBus, path.join(audDir, 'pure_asmr_only.mp3'));

// 4. 三轨总母带混音并归一化至 -14 LUFS / TP -1.2 dBFS
const master = new Float32Array(totalSamples * 2);
for (let i = 0; i < totalSamples * 2; i++) {
  const s = (bgmBus[i] || 0) * bgmVol * 0.96 + (voBus[i] || 0) * voVol * 0.94 + (asmrBus[i] || 0) * asmrVol;
  master[i] = Math.tanh(s * 0.96);
}
const rawMaster = path.join(audDir, '_master_raw.wav');
const normMaster = path.join(audDir, 'final_master_mix.wav');
execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-acodec', 'pcm_s16le', rawMaster], {
  input: Buffer.from(master.buffer),
  maxBuffer: 64 * 1024 * 1024,
});
execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', rawMaster, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', String(SR), '-ac', '2', '-acodec', 'pcm_s16le', normMaster]);
fs.rmSync(rawMaster, { force: true });

// 5. 若已有静音视频底片，直接 -c:v copy 无损秒级封片！
const mutedMp4 = path.join(audDir, 'preview_video_muted.mp4');
if (fs.existsSync(mutedMp4)) {
  const outName = cfg.outputName || 'TVC_FINAL_50fps.mp4';
  const outMp4 = path.join(finalDir, outName);
  execFileSync(ffmpeg, [
    '-v', 'error', '-y',
    '-i', mutedMp4, '-i', normMaster,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart',
    outMp4,
  ]);
  console.log(`[DONE] 无损封片完成: ${outMp4}`);
} else {
  console.log(`[DONE] 三轨与母带已生成: ${normMaster}（等待 render_50fps.mjs 输出画面底片）`);
}
