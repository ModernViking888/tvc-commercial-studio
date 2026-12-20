/**
 * 多核并行 Chrome CDP 50fps 确定性渲染引擎（含 9 宫格终审 & blackdetect 0 黑帧验收）
 *
 * 用法：
 *   node scripts/render_50fps.mjs --config ./tvc_config.json --grid
 *   node scripts/render_50fps.mjs --config ./tvc_config.json --full
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { resolveFfmpeg, resolveChrome, parseArgs } from './lib_env.mjs';

const args = parseArgs();
if (!args.config) throw new Error('请通过 --config 指定项目 tvc_config.json');
const mode = args.full ? 'full' : 'grid';

const cfgPath = path.resolve(args.config);
const cfgDir = path.dirname(cfgPath);
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

const ffmpeg = resolveFfmpeg();
const chromeBin = resolveChrome();
const W = Number(cfg.width || 1080);
const H = Number(cfg.height || 1440);
const FPS = Number(cfg.fps || 50);
const TOTAL_SEC = Number(cfg.durationSec || 21.0);
const TOTAL_FRAMES = Math.round(TOTAL_SEC * FPS);
const WORKERS = Number(args.workers || cfg.workers || 4);

const stageDir = path.resolve(cfgDir, cfg.paths?.stageDir || './04_stage');
const stageHtml = path.resolve(cfgDir, cfg.paths?.stageHtml || path.join(stageDir, 'stage.html'));
const seqRoot = path.resolve(cfgDir, cfg.paths?.framesSeqDir || path.join(stageDir, 'frames_seq'));
const renderFramesDir = path.join(stageDir, '_render_frames');
const audDir = path.resolve(cfgDir, cfg.paths?.audioDir || './03_audio', 'bgm_audition');
const finalDir = path.resolve(cfgDir, cfg.paths?.finalDir || './05_最终整片');
fs.mkdirSync(stageDir, { recursive: true });
fs.mkdirSync(audDir, { recursive: true });
fs.mkdirSync(finalDir, { recursive: true });

// 统计每镜帧数量
const frameCounts = {};
for (const sc of cfg.scenes || []) {
  const dir = path.join(seqRoot, sc.id);
  frameCounts[sc.id] = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).length : 0;
}

// 轻量本地静态服务，兼容任意跨目录相对引用
function startServer(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.otf': 'font/otf', '.ttf': 'font/ttf' };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = cleanUrl === '/__stage__.html' ? stageHtml : path.join(rootDir, cleanUrl.replace(/^\/+/, ''));
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function startWorker(port, userDir, pageUrl) {
  fs.mkdirSync(userDir, { recursive: true });
  const proc = spawn(chromeBin, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files',
    `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
    `--window-size=${W},${H}`, 'about:blank',
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!wsUrl) { proc.kill(); throw new Error(`Chrome CDP port ${port} 超时`); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let msgId = 1;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const data = JSON.parse(ev.data);
    if (data.id && pending.has(data.id)) {
      const { res, rej } = pending.get(data.id);
      pending.delete(data.id);
      data.error ? rej(new Error(data.error.message)) : res(data.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = msgId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pageUrl });
  await new Promise((r) => setTimeout(r, 850));

  const payload = JSON.stringify({ ...cfg, frameCounts });
  await send('Runtime.evaluate', {
    expression: `(async () => { await document.fonts.ready; window.USE_SEQ = true; window.FRAME_COUNTS = ${JSON.stringify(frameCounts)}; if (typeof window.applyConfig === 'function') window.applyConfig(${payload}); return true; })()`,
    awaitPromise: true,
  });

  async function captureFrame(frameIdx, outPath) {
    await send('Runtime.evaluate', {
      expression: `(async () => {
        window.renderFrame(${frameIdx});
        const imgs = Array.from(document.querySelectorAll('.scene.active img'));
        await Promise.all(imgs.map((im) => im.complete ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; })));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return true;
      })()`,
      awaitPromise: true,
    });
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  }

  function close() {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
  }
  return { captureFrame, close };
}

const { server, port } = await startServer(cfgDir);
const pageUrl = `http://127.0.0.1:${port}/__stage__.html`;

try {
  if (mode === 'grid') {
    const tmpDir = path.join(stageDir, '_grid9_tmp');
    fs.mkdirSync(tmpDir, { recursive: true });
    const wk = await startWorker(9480, path.join(stageDir, '_prof_grid'), pageUrl);
    const paths = [];
    for (let i = 0; i < 9; i++) {
      const f = Math.min(TOTAL_FRAMES - 1, Math.round(((i + 0.5) / 9) * TOTAL_FRAMES));
      const p = path.join(tmpDir, `k_${i}.jpg`);
      await wk.captureFrame(f, p);
      paths.push(p);
    }
    wk.close();

    const cellH = Math.round((360 * H) / W);
    const outGrid = path.join(stageDir, 'final_9grid.jpg');
    const filter = [
      ...paths.map((_, i) => `[${i}:v]scale=360:${cellH}[v${i}]`),
      '[v0][v1][v2]hstack=inputs=3[r0]',
      '[v3][v4][v5]hstack=inputs=3[r1]',
      '[v6][v7][v8]hstack=inputs=3[r2]',
      '[r0][r1][r2]vstack=inputs=3[out]',
    ].join(';');
    execFileSync(ffmpeg, ['-v', 'error', '-y', ...paths.flatMap((p) => ['-i', p]), '-filter_complex', filter, '-map', '[out]', '-q:v', '2', outGrid], { stdio: 'inherit' });
    console.log(`[grid9] 已输出 9 宫格终审图: ${outGrid}`);
  } else {
    const t0 = Date.now();
    fs.rmSync(renderFramesDir, { recursive: true, force: true });
    fs.mkdirSync(renderFramesDir, { recursive: true });
    const workers = [];
    for (let w = 0; w < WORKERS; w++) {
      workers.push(await startWorker(9490 + w, path.join(stageDir, `_prof_w${w}`), pageUrl));
    }
    let done = 0;
    await Promise.all(workers.map(async (wk, wi) => {
      for (let f = wi; f < TOTAL_FRAMES; f += WORKERS) {
        await wk.captureFrame(f, path.join(renderFramesDir, `frame_${String(f + 1).padStart(5, '0')}.jpg`));
        done++;
        if (done % 150 === 0 || done === TOTAL_FRAMES) {
          console.log(`[render] ${done}/${TOTAL_FRAMES} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        }
      }
      wk.close();
    }));

    // 1. 输出无声母版底片（供三轨试听台及后续秒级无损换音）
    const mutedMp4 = path.join(audDir, 'preview_video_muted.mp4');
    execFileSync(ffmpeg, [
      '-v', 'error', '-y', '-framerate', String(FPS),
      '-i', path.join(renderFramesDir, 'frame_%05d.jpg'),
      '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16',
      '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-movflags', '+faststart', mutedMp4,
    ], { stdio: 'inherit' });

    // 2. 自动执行 0 黑帧机检
    const bd = spawnSync(ffmpeg, ['-i', mutedMp4, '-vf', 'blackdetect=d=0.05:pix_th=0.10', '-an', '-f', 'null', '-'], { encoding: 'utf8' });
    const blackHits = (bd.stderr || '').split('\n').filter((l) => /blackdetect/i.test(l));
    console.log(blackHits.length ? `[WARN] 检测到黑帧:\n${blackHits.join('\n')}` : '[QA] blackdetect 通过：全程 0 黑帧！');

    // 3. 若已有母带音频，直接封装唯一终版整片
    const masterWav = path.join(audDir, 'final_master_mix.wav');
    if (fs.existsSync(masterWav)) {
      const outMp4 = path.join(finalDir, cfg.outputName || 'TVC_FINAL_50fps.mp4');
      execFileSync(ffmpeg, [
        '-v', 'error', '-y', '-i', mutedMp4, '-i', masterWav,
        '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k',
        '-shortest', '-movflags', '+faststart', outMp4,
      ], { stdio: 'inherit' });
      console.log(`[DONE] 终版成片交付: ${outMp4}`);
    }
  }
} finally {
  server.close();
}
