# 剪辑包扩包与路由注册规范（`pack_02` / `pack_03`）

本 Skill 将「底层不变的物理/质检/音频工程能力」与「可无限扩展的视觉剪辑风格包」彻底解耦：

- **不变底座**：`rules/` + `scripts/`（12 帧抽检、融帧提顺、20ms 波形卡点、三轨混音台、多核 Chrome CDP 渲染、0 黑帧验收）
- **可扩展风格包**：`packs/<pack_id>/`

---

## 一、已有剪辑包

| Pack ID | 名称 | 支持画幅 | 帧率 | 适用调性 |
| :--- | :--- | :---: | :---: | :--- |
| `pack_01_cinema_realism` | 电影实拍暗奢杂志风 | `3:4` / `9:16` | `50fps` | 高奢快消、精品饮品、数码硬件、香氛美妆、极简生活方式 |

---

## 二、新增 `pack_02` / `pack_03` 标准 4 步

1. **拆解新参考片（先分析，不改代码）**：
   - 抽帧拆出幕数、单镜时长、节奏鼓点、转场语法（硬切 / 擦除 / 甩镜 / 分屏）、色调字体体系。
2. **创建品牌中立剪辑包目录**：
   ```text
   packs/pack_02_<style_slug>/
   ├── manifest.json         # 声明 id、name、aspectRatios、fps、recommendedDurationSec、sceneSlots
   ├── config.example.json   # 所有文案、色盘、字体、镜头时间轴、旁白脚本与资源路径占位符
   └── stage.html            # 只读取 window.__TVC_CONFIG__，严禁写死任何真实品牌名/产品文案
   ```
3. **必备接口契约（兼容 `scripts/render_50fps.mjs`）**：
   - `window.applyConfig(cfg)`：注入品牌配置（标题、色盘、字体路径、各镜帧数、时间轴）；
   - `window.renderFrame(frameIdx)`：纯确定性时间函数，根据 `frameIdx`（0-based）精确渲染单帧，严禁依赖 `setTimeout` / `Date.now()` / CSS 随机动画；
   - `window.USE_SEQ = true` 时按 `./frames_seq/<sceneId>/f_0001.jpg` 读取预抽帧序列；
   - **结尾严禁加淡黑遮罩**，最后一帧必须保持完整明亮海报定格。
4. **登记与自检**：
   - 在本文件「已有剪辑包」表格与 `SKILL.md` 中新增一行路由说明；
   - 对新包执行零旧品牌词检索、`node --check` 语法校验，并用 `render_50fps.mjs --grid` 输出 9 宫格确认构图无误。
