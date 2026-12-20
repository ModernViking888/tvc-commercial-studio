---
name: tvc-commercial-studio
description: 品牌中立的电影实拍级商业 TVC 大片全流程制作 Skill（基于「AI 只拍真实物理质感 + 代码 50fps 矢量锁字锁标 + 三道防翻车质检闸门 + Web Audio 三轨独立混音试听台」架构）。When to use：只要用户提到「拍商业大片 / 做产品广告片 / 商业 TVC / 调用 TVC Skill / 用 Google Flow 做广告 / 给产品做 3:4 或 9:16 电影宣传片 / 扩充 pack_02」，一律调用本 Skill；严格遵循 0 积分先定调、12 帧抽检截断、20ms 波形重拍卡点、0 代码合成音效与零结尾黑屏红线。
---

# TVC Commercial Studio · 电影实拍级商业大片总控 Skill

> **核心哲学（彻底解决纯 AI 广告翻车三大死穴）**：
> 纯 AI 视频模型直接生整条广告，必出现 **① 商标变形融字、② 中文乱码、③ 节奏卡不上鼓点**。
> 本 Skill 强制将工作流劈成互不越界的三层：
> - **AI 静帧层（0 积分）**：锁定产品真实外观、同一桌面物理透视、暗奢光影与 0° 水平平拍构图；
> - **AI 视频层（极低积分 / 或免费外部工具）**：只拍真实物理动作、光影流转、原料微距、烟雾与流体，绝不让视频模型自己画标题字；
> - **代码合片层（¥0 本地渲染）**：HTML/CSS/SVG 50fps 矢量叠加全部杂志大字、中英文排版与品牌 SVG Logo，搭配 20ms 波形重拍卡点、纯正轻电影回响旁白与广播级封装。

---

## 一、快速路由与目录结构

```text
tvc-commercial-studio/
├── SKILL.md                          # 唯一总控入口（本文件）
├── README.md                         # 开源使用说明、环境依赖与一键调用示例
├── .gitignore                        # 过滤大体积视频缓存、帧序列与浏览器临时目录
├── rules/
│   ├── physics_and_cinematography.md # 4 种质地分级、透视/构图红线、5 块英文 Prompt 公式
│   └── qa_gates_and_audio.md         # 三道质检闸门、12 帧抽检、20ms 重拍卡点、三轨混音规范
├── scripts/
│   ├── inspect_clips_12frames.mjs    # 闸门 #2：12 帧抽检拼图 + 原生音轨剥离与纯度检测
│   ├── prep_sequences.mjs            # 按 config.json 抽取 50fps 黄金窗口帧序列 + 电影融帧提顺
│   ├── scan_beat_drop.mjs            # 20ms RMS 音频能量扫描，精准定位音乐重拍爆发帧
│   ├── gen_luxury_vo.py              # edge-tts 多声线高级英文/中文旁白批量录制
│   ├── mix_three_stems.mjs           # 并行 Dry/Wet 轻电影空间回响 + 三轨分轨 + -14 LUFS 无损封片
│   ├── render_50fps.mjs              # 4 核并行 Chrome CDP 50fps 渲染 + 9 宫格终审 + blackdetect 校验
│   ├── audition_server.mjs           # Web Audio 采样级锁相三轨试听台本地服务（支持 HTTP Range 206）
│   └── audition_ui/index.html        # 三轨独立混音试听台前端界面（音乐 × 旁白 × 原生 ASMR）
└── packs/
    ├── PACK_AUTHORING_GUIDE.md       # 新增 pack_02 / pack_03 扩包与路由注册规范
    └── pack_01_cinema_realism/       # 1 号剪辑包：电影实拍暗奢杂志风（3:4 & 9:16 双画幅）
        ├── manifest.json             # 剪辑包元数据、支持画幅与节奏规格
        ├── config.example.json       # 品牌中立参数模板（文案、色盘、字体、镜头时间轴、旁白）
        └── stage.html                # 参数化 50fps 电影舞台与巨幅杂志排版引擎
```

---

## 二、本机精确工具路径与依赖清单

> ⚠️ 在 Windows 环境中执行脚本前，支持通过环境变量覆盖；默认使用以下已验证路径（详见各脚本顶部）：

- **Node.js**：`v20+`（推荐 `v24+`，内置原生 `WebSocket` 与 `fetch`，无需额外安装 Puppeteer/Playwright）
- **FFmpeg**：可通过 `FFMPEG_PATH` 环境变量指定；默认回退 `ffmpeg` 或本机录屏工具目录 `ffmpeg.exe`
- **Python 3.13+（含 `edge-tts`）**：可通过 `PYTHON_PATH` 指定（Windows 上请避开 Microsoft Store 的 `python` 占位 stub，直接指向真实解释器）
- **Chrome / Chromium**：可通过 `CHROME_PATH` 指定（Headless 渲染强制带 `--headless=new --disable-gpu`）

---

## 三、双路径生视频 & 积分透明红线

| 路径 | 适用场景 | 成本与分工 |
| :--- | :--- | :--- |
| **主路径 · Google Flow MCP（全自动）** | 追求一条龙自动化出片 | `Nano Banana 3` 生成 2K 首帧/尾帧 **`0` 积分**；`Omni 1.2 Flash` 720p 视频 **`3` 积分/秒** + 免费 `1080p` 超分下载；**任何扣视频积分操作前，必须先汇报预计总积分并获用户确认** |
| **纯免费备选 · 外部工具（如 Muse / 网页端）** | 铁了心零积分支出 | 用户在外部工具按提示词生成片段放入项目 `02_clips/` 后，本 Skill 无缝接管 12 帧验片、代码排版、重拍卡点、混音与 50fps 渲染 |

> 21 秒 8 幕商业片（7×4s + 1×5s）标准净消耗约 **`99` 积分**（约 `100` 积分/条）。

---

## 四、5 阶段标准闭环流水线（含 3 道防翻车质检闸门）

### 阶段 1 · 0 积分定调、首帧分镜与字体盲审（⛔ 闸门 #1）
1. 初始化项目目录（大体积视频/缓存一律放数据盘，如 `01_stills/`、`02_clips/`、`03_audio/`、`04_stage/`、`05_最终整片/`、`06_tutorial_assets/`）。
2. 复制 `packs/pack_01_cinema_realism/config.example.json` 为项目 `tvc_config.json`，**彻底按本次产品真实材质、配料与品牌调性定制色盘、文案和镜头表**（绝不照搬旧品类颜色）。
3. **0 积分生成全部首帧/尾帧静帧与字体对比卡**：
   - 高反光金属/玻璃严禁硬套亮白电商棚拍，严禁 2D 抠图硬拼多件产品；
   - 结尾海报坚持 **0° 水平平拍**，上方预留 ~50% 干净留白区供巨幅杂志标题呼吸；
   - 创意变形或特殊造型镜头同步准备首帧 + 尾帧。
4. **⏸️ 闸门 #1 必停**：把全部首帧图、色调对比与提示词草案交用户盲审确认，**未确认前严禁扣任何视频积分**。

### 阶段 2 · 按风险批量拍摄“肉片”
- 先报总积分预算并获确认，随后按镜头画幅（3:4/9:16 选竖屏原生构图，严禁后期拉伸凑比例）逐镜投产。
- 严格套用 `rules/physics_and_cinematography.md` 的 **5 块英文 Prompt 公式** 与 **纯干声 ASMR 控音咒语**。

### 阶段 3 · 12 帧高密度验片、截断与重拍卡点（⛔ 闸门 #2）
1. 运行 `node scripts/inspect_clips_12frames.mjs --clips <02_clips> --audio <03_audio>`，自动生成每镜 `4×3`（12 帧带精确时间戳）拼图并剥离原生音轨。
2. 人工+脚本找出零穿帮黄金窗口，**0 积分截断后半段变形/跳变废尾**；若 24fps 源片在 50fps 舞台出现轻微顿挫，开启 `minterpolate=fps=50:mi_mode=blend` 电影融帧提顺。
3. 拿到配乐后运行 `node scripts/scan_beat_drop.mjs --audio <bgm.wav> --from <start> --to <end>`，以 20ms RMS 精准锁定全片重拍爆发帧，把核心高潮镜头一帧不差卡死在重拍切入。
4. 运行 `node scripts/prep_sequences.mjs --config <tvc_config.json>` 导出 50fps 帧序列。

### 阶段 4 · 0 代码音效三轨混音 & 50fps 渲染（⛔ 闸门 #3）
1. **旁白与三轨独立试听台**：
   - 运行 `python scripts/gen_luxury_vo.py --config <tvc_config.json> --out <03_audio/vo_takes>` 生成多声线候选；
   - 运行 `node scripts/mix_three_stems.mjs --config <tvc_config.json>` 生成 **纯净配乐 / 轻电影回响旁白（Dry 94% + Wet 24%）/ 独立原生 ASMR（默认 10%）** 三条物理独立轨（**严禁廉价程序化代码合成电子音效**）；
   - 启动 `node scripts/audition_server.mjs --root <03_audio/bgm_audition> --port 4182`，用户可在网页内零卡顿实时调节三轨比例与声线，确认后 2 秒 `-c:v copy` 无损封片（`-14 LUFS`）。
2. **代码舞台渲染与终审**：
   - 先跑 `node scripts/render_50fps.mjs --config <tvc_config.json> --grid` 生成 **9 宫格终审图**（确认无裁字、居中、商标清晰、无遮挡）；
   - 通过后跑 `node scripts/render_50fps.mjs --config <tvc_config.json> --full` 启动 4 核并行 Chrome CDP 渲染 50fps 成片，自动执行 FFmpeg `blackdetect` 检验 **全程 0 黑屏（严禁结尾加淡黑遮罩！）**。
   - 编码强制锁定标准广播色域 **`yuv420p (tv, bt709)`**，输出唯一干净成片至 `05_最终整片/`。

### 阶段 5 · 交付与过程素材沉淀
- 回复置顶给出 `05_最终整片/` 下的最终 MP4 与文件夹链接；
- 保留对比图、12 帧验片图与 9 宫格至 `06_tutorial_assets/`，方便用户复盘或录制教程。

---

## 五、新开对话一句话调用示例

```text
请用我的 tvc-commercial-studio Skill（默认 pack_01_cinema_realism，3:4 画幅 50fps），
帮「[品牌名] · [产品名]」制作一条约 20–22 秒的电影实拍级商业大片。
产品参考图在：[图片路径]。
请先走阶段 1（0 积分）：产出全部首帧分镜、色盘、字体对比卡和提示词草案给我盲审确认，先不要扣任何视频积分。
```

### 扩充新风格剪辑包（`pack_02` / `pack_03`）
详见 `packs/PACK_AUTHORING_GUIDE.md`：底层的物理红线、质检闸门与通用脚本保持不动，新增风格只需在 `packs/` 下添加独立品牌中立模板目录并登记 `manifest.json` 即可。
