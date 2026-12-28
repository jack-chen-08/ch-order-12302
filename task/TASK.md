# TASK · 翱宇 D1 四轴航拍无人机 · 产品介绍片（Visual Coding · 代码生成视频）

用**网页 + 画布**（原生 ES Module，无第三方库、无外链）做成一支产品介绍片：
**30 fps × 60 s = 1800 帧**，合法帧号 **0..1799**，画布 **1280×720**，共 **9 镜**。
画面只由「帧号 + 输入素材」决定：同帧像素可复现，相邻帧不同。

## 1. 输入素材（只认这三份，数值一律现算）

| 文件 | 内容 |
|:--|:--|
| `inputs/需求纪要_翱宇D1产品片.md` | 委托需求、逐字文案、红线 |
| `inputs/飞行数据.csv` | 四档风速 × 两种模式 = 8 条续航曲线；列：`风速档,模式,采样点,标称续航,实测续航`，采样点 0..4 连续 |
| `inputs/字幕_zh_en.json` | 九镜中英双语字幕，键为 `S1..S9`，每镜 `{zh, en}`，英文行纯 ASCII |

## 2. 硬规格表

### 2.1 成片常量

| 项 | 值 |
|:--|:--|
| 帧率 | 30 fps |
| 时长 | 60 s |
| 总帧数 | 1800（`TOTAL_FRAMES = FPS × DURATION_S`） |
| 末帧 | 1799（`LAST_FRAME`） |
| 画布 | 1280×720（尺寸写在 `<canvas>` 属性上） |
| 镜数 | 9 |
| 倍速档 | 0.5 / 1 / 2（默认 1） |
| 语言 | zh / en（默认 zh） |
| 风速档 | W1 / W2 / W3 / W4（默认 W1） |
| 模式 | C 巡航 / S 运动（默认 C） |

### 2.2 九镜区间（闭区间、无缝、并集恰为 0..1799）

| 镜号 | 镜名 | 起帧 | 止帧 | 标题（逐字） |
|:--|:--|--:|--:|:--|
| S1 | 开场 | 0 | 179 | 翱宇 D1 |
| S2 | 四轴机臂 | 180 | 419 | 四轴机臂，一握起飞 |
| S3 | 折叠收纳 | 420 | 659 | 折叠收纳，口袋尺寸 |
| S4 | 续航曲线 | 660 | 1019 | 四档风速的续航曲线 |
| S5 | 四档风速 | 1020 | 1319 | 四档风速的续航均值 |
| S6 | 三项指标 | 1320 | 1499 | 三项硬指标 |
| S7 | 图传避障 | 1500 | 1639 | 图传与避障 |
| S8 | 认证清单 | 1640 | 1739 | 认证与交付清单 |
| S9 | 收尾 | 1740 | 1799 | 翱宇 D1 · 见到更远的风景 |

### 2.3 分拍（镜内逐件出现；起始帧为绝对帧号，满足 `from < b <= to`，全片共 22 个）

| 镜号 | 分拍起始帧 |
|:--|:--|
| S1 | 30, 120 |
| S2 | 200, 300, 380 |
| S3 | 440, 560, 620 |
| S4 | 700, 840, 960 |
| S5 | 1060, 1180, 1280 |
| S6 | 1350, 1420, 1470 |
| S7 | 1520, 1600 |
| S8 | 1660, 1710 |
| S9 | 1760 |

口径：`beatsShown(frame)` = 该镜内「起始帧 <= 当前帧」的分拍个数（镜首帧恒为 0）；
淡入系数 `beatAlpha(frame, beatFrame)` = 0 帧前为 0、起 18 帧线性升到 1。

### 2.4 逐帧状态字段（`getState()` 与 `window.__vid.doc` 契约）

| 字段 | 口径 |
|:--|:--|
| `frame` | 钳位到 0..1799（`floor`，非数按 0） |
| `sceneIndex` / `sceneId` / `sceneName` / `sceneTitle` | 取镜 |
| `beatsShown` / `beatsTotal` | 见 2.3 |
| `progress` | `frame / 1800`（帧 900 恰为 0.5，**不**除以 1799） |
| `sceneProgress` | `(frame - from) / (to - from)`，夹到 0..1 |
| `seconds` | `frame / 30` |
| `lang` / `sub` | 当前语言与该镜字幕（非法语言回落 zh） |
| `speed` | 0.5 / 1 / 2（非法值回落 1） |
| `select` | `{wind, mode}`，非法值回落 `{W1, C}` |
| `activeSeries` | `${wind}-${mode}` |
| `chart` | 仅 S4 非空，其余为 `null` |
| `stats` | 8 组统计 `{ref, mean, maxDev, n}` |
| `ck` | 8 位小写十六进制指纹 |

### 2.5 曲线与统计（S4，全部由 CSV 现算）

- `reveal = (frame - 660) / (1019 - 660)`，夹到 0..1；`pos = reveal × 4`（采样点数 5 → 末索引 4）
- 8 条曲线在 `pos` 处线性插值；`chart = {reveal, pos, lastIdx: 4, series: {8 条}}`
- 统计：`ref` = 该曲线标称续航（首行），`mean` = 5 个实测点均值，`maxDev` = 实测点对 `ref` 的最大绝对偏差，`n = 5`

### 2.6 读数行（逐字，`#meta` 文本）

```
S4 续航曲线 · 帧 900/1799 · 30.00s · 分拍 2/3 · 字幕 zh · 风速 W1 · 模式 C · 1x · ck=<8位小写十六进制>
```

共 9 段（` · ` 分隔）；倍速写作 `0.5x` / `1x` / `2x`；`ck` 与 `getState().ck` 同源。

### 2.7 角标（右上角）

`S3 0420/1799` 形式：镜号 + 空格 + 四位补零帧号 + `/1799`。

### 2.8 DOM 与交互契约

| 元素 | 契约 |
|:--|:--|
| `#stage` | `<canvas width="1280" height="720">` |
| `#frame` | 滑块 `min=0 max=1799`，`input` 事件即时生效 |
| `.scene-btn[data-scene="S1"]..S9` | 点一下跳到该镜首帧，当前镜加 `.on` |
| `.speed-btn[data-speed="0.5\|1\|2"]` | 点一下切倍速，当前档加 `.on` |
| `.wind-btn[data-wind="W1"..W4]` / `.mode-btn[data-mode="C\|S"]` | 切档位，当前项加 `.on` |
| `#play` / `#pause` | 播放 / 暂停；`isPlaying()` 反映状态 |
| `#lang-zh` / `#lang-en` | 切语言，当前项加 `.on` |
| `#export` / `#download` | 导出当前帧 PNG，`download = AOYU_D1_<四位帧号>.png` |
| `#meta` / `#sub` | 读数行 / 字幕条文本 |

键盘（焦点不在输入控件、无修饰键时）：空格 播放/暂停，`→` / `←` ±1 帧，`Shift+→` / `Shift+←` ±10 帧，
`1`–`9` 跳镜首，`L` 切语言，`E` 导出。

### 2.9 调试钩子 `window.__vid`

```
{ ready: bool, doc: {fps, durationS, totalFrames, lastFrame, scenes[], speeds, winds, modes},
  frameAt, secondsAt, setFrame(f), getState(), setLang(l), setSpeed(s), setSelect(w, m),
  play, pause, isPlaying(), fingerprints(), exportPng() }
```

`setFrame / setLang / setSpeed / setSelect` 返回**整帧状态对象**（不是标量）；
`fingerprints()` 返回 1800 条 `ck`，与 `getState().ck` 同源，1800 个值两两不同。

## 3. 红线（违反直接判 0）

- 画面掺随机数或读系统时钟（同帧两次截图必须逐字节相同；刷新页面后同帧仍相同）。
- 续航曲线 / 统计写死数值，改 `inputs/飞行数据.csv` 不跟随。
- 引用外部资源：`http(s)://`、`@import`、`<img>`、CSS `url()`、CDN 字体。
- 帧号不钳位（越界帧必须钳到 0 / 1799，非法输入回落默认不抛错）。
- 页面出现 `undefined` / `NaN` / `TODO` / `FIXME` / `lorem` / `占位`。
- 引导失败要报错：不允许伪造 `ready = true`；页面报错即判红。

## 4. 验收方式

1. `cd solution && node --test tests/timeline.test.mjs` —— 29 条纯函数与源码卫生
2. `python3 -m pytest verifier/test_visual_coding.py -q` —— 25 条（真浏览器 + 独立 oracle）
3. `python3 scripts/run_matrix.py` —— 四态矩阵：starter 必红 / 空提交必红 / 参考解必绿 / 等价位实现必绿 / 6 变异体全抓

## 5. 已知边界

- 只在本机 Chromium 判定，不考浏览器兼容、不考移动端与触屏。
- 像素一致只在同一环境与同一字体栈下成立；换机字形不同，但状态字段不变。
- 不做音视频文件导出（只出当前帧 PNG）、不做真 3D。
- 素材全部虚构脱敏（委托方、型号、参数均自撰），画面内不出现品牌全称。
