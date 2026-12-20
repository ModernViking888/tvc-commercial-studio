# 🎬 TVC Commercial Studio

> 一套可复用的 **AI 电影实拍级商业大片（TVC）制作 Skill 与开源工程管线**。
> 适用于 **Google Antigravity / Claude Code / Gemini** 等智能体工作台，也可独立运行 Node.js + Python + FFmpeg 管线脚本。

## 为什么做这套工作流？

直接让单个 AI 视频模型生成整条商业广告，几乎必然翻车在三件事上：
1. **商标与包装小字融化变形**
2. **中文字体乱码、笔画粘连**
3. **镜头时长失控、卡不上音乐重鼓点**

本 Skill 采用经过实测验证的 **三层分工架构**：
- **0 积分静帧层**：先用 2K 首帧/尾帧定死产品真实外观、同一桌面物理透视、暗调光影与 0° 水平平拍构图；
- **视频拍摄层**（Google Flow MCP 全自动 / 或 Muse 等外部免费工具）：只负责拍摄真实物理动作、光影流转、微距原料与烟雾流体；
- **50fps 代码合片层**：HTML/CSS/SVG 矢量叠加全部杂志大字与品牌 Logo，配合 12 帧抽检截断、20ms 波形重拍卡点、轻电影回响旁白与 Web Audio 采样级三轨混音试听台，导出广播级 **`yuv420p (tv, bt709)`** 无黑屏成片。

## 核心亮点

- **0 积分定调 + 透明积分账**：2K 首帧/尾帧生图与 1080p 超分均为 0 积分；仅视频生成扣分（如 21s 8 幕约 99 积分 / 条）。
- **4 种质地分级 + 物理红线**：内置稀液态、浓酱态、实心厚酪、打发奶油与干态烘焙防翻车速查表及 5 块英文 Prompt 公式。
- **双保险锁字锁标**：支持 FFmpeg 叠加 2K 首帧锐利商标区 + 50fps 矢量排版/SVG Logo。
- **12 帧验片 + 电影融帧**：自动出 `4×3` 带时间戳验片拼图，支持 `minterpolate=fps=50:mi_mode=blend` 消除 `24fps → 50fps` 顿挫。
- **20ms 波形重拍神卡点**：自动扫描配乐 RMS 能量峰，将全片高潮镜头精准对齐重鼓点第一帧。
- **Web Audio 三轨独立试听台**：配乐 × 轻电影空间回响旁白 × 极低原生 ASMR 三轨物理分离、采样级零漂移实时混音，满意后 2 秒无损封片（`-14 LUFS`）。
- **品牌中立可扩包**：自带 `pack_01_cinema_realism`（支持 `3:4` & `9:16`），支持按规范无限扩充 `pack_02`、`pack_03`。

## 环境依赖

- **Node.js** `v20+`（推荐 `v24+`，内置原生 `WebSocket` 与 `fetch`）
- **FFmpeg**（可配置环境变量 `FFMPEG_PATH`）
- **Python** `3.10+` + `edge-tts`（`pip install edge-tts`，可配置 `PYTHON_PATH`）
- **Chrome / Chromium**（Headless 渲染带 `--headless=new --disable-gpu`，可配置 `CHROME_PATH`）

## 安装到 Antigravity Skills

```bash
git clone https://github.com/ModernViking888/tvc-commercial-studio.git \
  ~/.gemini/config/skills/tvc-commercial-studio
```

或 Windows PowerShell：

```powershell
git clone https://github.com/ModernViking888/tvc-commercial-studio.git "$env:USERPROFILE\.gemini\config\skills\tvc-commercial-studio"
```

## 快速调用示例

新开任意对话框直接说：

> 请用我的 `tvc-commercial-studio` Skill（`pack_01_cinema_realism`，`3:4` 画幅 `50fps`），帮「[品牌名] · [产品名]」制作一条 20–22 秒的电影实拍商业大片。产品参考图：`[路径]`。先跑阶段 1（0 积分）出首帧、色盘、字体卡和提示词草案给我盲审，先不要扣视频积分。

## 单独运行核心脚本

```bash
# 1) 12 帧高密度验片拼图 + 原声剥离
node scripts/inspect_clips_12frames.mjs --clips ./02_clips --audio ./03_audio

# 2) 20ms RMS 波形重拍检测
node scripts/scan_beat_drop.mjs --audio ./03_audio/bgm.wav --from 8 --to 13

# 3) 按配置抽取 50fps 帧序列（支持融帧提顺）
node scripts/prep_sequences.mjs --config ./tvc_config.json

# 4) 生成多声线高级旁白
python scripts/gen_luxury_vo.py --config ./tvc_config.json --out ./03_audio/vo_takes

# 5) 轻电影回响 + 三轨分轨 + 无损封片（-14 LUFS）
node scripts/mix_three_stems.mjs --config ./tvc_config.json --bgm ./03_audio/bgm.wav --voice us_male_reverb

# 6) 启动 Web Audio 三轨独立混音试听台
node scripts/audition_server.mjs --root ./03_audio/bgm_audition --port 4182

# 7) 9 宫格终审 & 4 核并行 50fps 全片渲染 + 0 黑帧验收
node scripts/render_50fps.mjs --config ./tvc_config.json --grid
node scripts/render_50fps.mjs --config ./tvc_config.json --full
```

## License

MIT License
