# 物理质感、构图透视与 Google Flow Prompt 规范

本规范提炼自多轮真实商业大片翻车与返工教训，所有剪辑包（`pack_01`、`pack_02`…）无条件共用。

---

## 一、构图与色调 5 条铁律

1. **高反光产品绝不硬套亮白电商棚拍**
   - 拉丝金属、深色玻璃、磨砂陶瓷、腕表、香水等高反光主体，强打亮白光会发白廉价像电商白底图；
   - 默认采用**暗调单侧柔和窗光（45° 侧逆光）+ 冷灰/铁灰石板微水泥质感环境**，让材质本身的高光边缘立起来。
2. **多件产品绝不用 2D 抠图硬拼**
   - 严禁把两张单独生成的静帧抠图后在平面里拼摆，极易产生透视错位、地影冲突和“假贴图感”；
   - 必须**在同一张 0 积分 2K 首帧里一次性生成真实同桌透视与接触阴影**，再交给视频模型演绎光影缓慢转动。
3. **结尾定版海报坚持 0° 水平平拍 + 50% 顶部留白**
   - 避免监控式重俯拍（桌面占大半屏、主体显矮小局促）；
   - 相机平齐桌面主体中线（0° eye-level），主体控制在下半区偏稳重比例，**上方预留 ~48%–52% 纯净暗调/墙面空间**，用于承接巨幅衬线杂志主标题与袅袅热气/光影呼吸。
4. **严禁像素拉边拉伸凑画幅**
   - 从 `9:16` 改为 `3:4` 或 `16:9` 时，绝不允许通过横向拉伸/镜像补边硬凑比例（会导致人物/器物变形穿帮）；
   - 正确做法：按目标画幅**拉远中景构图原生裁切**，或直接重拍匹配画幅的干净中景首帧。
5. **需要人手入画时的卫生与自然度红线**
   - 常规食品/原料特写默认 `ZERO hands`（零手入画）；
   - 确需手冲/倾倒/扶签等优雅互动镜头时，提前在 2K 首帧中定好入画边界与器物握姿；食品切割类必须戴食品级手套高握器具顶端留空隙，避免触碰食材或手指畸形。

---

## 二、4 种质地分级速查表（严禁错套）

| 质地类型 | 代表产品 | 正确物理表现 | 严禁出现的翻车表现 |
| :--- | :--- | :--- | :--- |
| **稀液态** | 鲜奶、茶汤、冷萃、果汁、精华水 | 底部连续腾浪、通透折光与自然飞溅水珠 | 凝固泥块、塑胶拉丝、白底白液糊成一团 |
| **浓酱态** | 浓缩油脂、焦糖、蜂蜜、果泥、面霜 | 缓慢挂壁流淌、丝绒波纹与厚重光泽 | 稀薄水雾乱喷、溅成廉价清水 |
| **实心厚酪** | 酸奶酪、芝士、黄油、厚冰淇淋 | 哑光实心块面、器具切/挖出平滑凹坑 | 像牛奶一样翻浪、假裱花螺圈纹 |
| **打发奶油/沫** | 雪顶奶油、慕斯、奶泡 | 蓬松云朵软尖峰、轻盈边缘 | 稀液滴落、僵硬石膏感 |
| **干态烘焙/颗粒** | 咖啡豆、坚果、茶叶、谷物、矿石 | **100% 干态碰撞弹跳翻滚**，带自然粉尘/反光 | 泡水冒泡、粘连成泥糊 |

---

## 三、Google Flow 5 块英文 Prompt 通用公式

每段视频 Prompt 严格按以下 5 块拼装，一条 4–5 秒镜头**只做 1 个单一连续物理动作**：

```text
[1. 摄影规格 + 比例 + 暗调反差底 + 留白区]
Commercial cinema 1000fps macro / eye-level shot, <aspect_ratio>. Dark charcoal matte slate/wall backdrop with 45-degree soft directional window light, clean uncluttered upper <leave_pct>% for editorial typography.

[2. 主体与真实物理材质]
<Detailed subject material, surface finish, grain, realistic reflections — strictly matching the locked reference/first-frame still.>

[3. 单一连续动作]
<ONE unbroken natural physical motion or slow light sweep over 4–5 seconds, zero sudden camera whips.>

[4. 硬性禁词]
ZERO text, ZERO floating letters, ZERO watermarks, <ZERO hands if not needed>, ZERO plastic CG gloss.

[5. 纯干声 ASMR 控音咒语（必加！）]
Pure close-up dry ASMR foley ONLY: <specific physical sound, e.g., crisp dry beans tumbling on slate / delicate hot water pour and ceramic drip>, strictly NO background music, NO piano, NO synth, NO voices.
```

---

## 四、高难度镜头与品牌文字双保险策略

1. **首帧 / 首尾双帧锁定（I2V）**：
   - 凡涉及**特殊造型产品**（瓶罐、异形甜品、精密硬件）或**高难度隐喻变形**（如“散落颗粒磁性聚拢成某个具象符号并点亮微光”），**必须先生成 0 积分 2K 首帧（及尾帧）**，再喂入视频模型做双帧插值，避免自由发挥跑偏。
2. **商标与字体 0 崩坏双保险**：
   - **第一道锁**：0 积分 2K 首帧中把产品商标清清楚楚生成/校正到位；长镜头里静止不动的产品商标区，可用 FFmpeg 精确叠加 2K 首帧锐利局部（⚠️ **叠加单帧图片务必加 `-loop 1` 参数**，否则 `-shortest` 会导致视频只有 1 帧并黑屏）；
   - **第二道锁**：全片所有杂志主标题、副标、中英文说明及品牌矢量 **SVG Logo**，一律交给 `stage.html` 在浏览器引擎里按 **50fps 矢量叠加**，永远锐利无锯齿、字距锁死不乱码。
