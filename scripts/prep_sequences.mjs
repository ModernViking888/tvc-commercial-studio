/**
 * 按 tvc_config.json 精确抽取全部镜头的 50fps 超清帧序列
 * - 支持倍速调整（speed）与原生裁切（cropFilter，严禁拉伸凑画幅）
 * - 支持 blend=true 开启 FFmpeg minterpolate=fps=50:mi_mode=blend 电影融帧，彻底消除 24fps->50fps 顿挫
 * - 支持 overlayLock（可选）：将 2K 首帧锐利商标区域通过 -loop 1 贴合锁定到动态长镜头
 *
 * 用法：
 *   node scripts/prep_sequences.mjs --config ./tvc_config.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveFfmpeg, parseArgs } from './lib_env.mjs';

const args = parseArgs();
if (!args.config) {
  throw new Error('请通过 --config 指定项目 tvc_config.json');
}
const cfgPath = path.resolve(args.config);
const cfgDir = path.dirname(cfgPath);
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

const ffmpeg = resolveFfmpeg();
const W = cfg.width || 1080;
const H = cfg.height || 1440;
const FPS = cfg.fps || 50;
const clipsDir = path.resolve(cfgDir, cfg.paths?.clipsDir || './02_clips');
const seqRoot = path.resolve(cfgDir, cfg.paths?.framesSeqDir || './04_stage/frames_seq');
fs.mkdirSync(seqRoot, { recursive: true });

for (const sc of cfg.scenes || []) {
  if (!sc.clipFile) continue;
  const srcClip = path.join(clipsDir, sc.clipFile);
  if (!fs.existsSync(srcClip)) {
    console.warn(`[skip] 未找到镜头文件: ${srcClip}`);
    continue;
  }
  const outDir = path.join(seqRoot, sc.id);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const ss = Number(sc.clipStartSec ?? 0);
  const dur = Number(sc.end) - Number(sc.start);
  const speed = Number(sc.speed ?? 1.0);
  const srcDur = dur * speed;

  const filters = [];
  if (speed !== 1.0) filters.push(`setpts=PTS/${speed.toFixed(4)}`);
  if (sc.blendSmooth) {
    filters.push(`minterpolate=fps=${FPS}:mi_mode=blend`);
  } else {
    filters.push(`fps=${FPS}`);
  }
  if (sc.cropFilter) {
    // 自定义原生无拉伸裁切（例如 9:16 宽中景裁 3:4：crop=1080:1440:0:320）
    filters.push(sc.cropFilter);
  } else {
    filters.push(`scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`);
  }

  const ffArgs = ['-v', 'error', '-y', '-ss', ss.toFixed(3), '-t', srcDur.toFixed(3), '-i', srcClip];
  if (sc.logoLock && sc.logoLock.stillFile) {
    // 叠加单帧 2K 首帧局部防长镜头商标发糊（务必加 -loop 1！）
    const stillPath = path.resolve(cfgDir, cfg.paths?.stillsDir || './01_stills', sc.logoLock.stillFile);
    if (fs.existsSync(stillPath)) {
      const { crop, x, y } = sc.logoLock;
      ffArgs.push('-loop', '1', '-i', stillPath);
      ffArgs.push(
        '-filter_complex',
        `[0:v]${filters.join(',')}[bg];[1:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},crop=${crop}[lbl];[bg][lbl]overlay=${x}:${y}:shortest=1[out]`,
        '-map', '[out]'
      );
    } else {
      console.warn(`[warn] 未找到商标锁帧图: ${stillPath}`);
      ffArgs.push('-vf', filters.join(','));
    }
  } else {
    ffArgs.push('-vf', filters.join(','));
  }

  ffArgs.push('-q:v', '2', path.join(outDir, 'f_%04d.jpg'));
  execFileSync(ffmpeg, ffArgs, { stdio: 'inherit' });
  const count = fs.readdirSync(outDir).filter((f) => f.endsWith('.jpg')).length;
  console.log(`[seq] ${sc.id} (${sc.clipFile}, ${ss}s+${srcDur.toFixed(2)}s, blend=${Boolean(sc.blendSmooth)}) -> ${count} frames`);
}
