# CHANGES · 从 starter 骨架到参考实现（12302）

起点 `starter/`：画布 1280×720 + 4 个空签名文件，`window.__vid` 返回 `{}`，无控件、无测试。

## src/timeline.mjs（骨架 → 191 行）

- 常量：`FPS=30`、`DURATION_S=60`、`TOTAL_FRAMES=1800`、`LAST_FRAME=1799`、`CANVAS={1280,720}`、`CHART_SCENE='S4'`
- `SCENES`：9 镜闭区间（0–179 / 180–419 / 420–659 / 660–1019 / 1020–1319 / 1320–1499 / 1500–1639 /
  1640–1739 / 1740–1799）+ 逐字标题 + 22 个分拍起始帧
- 纯函数：`clampFrame`（floor + 钳位 + 非法输入回落 0）、`frameAt`、`secondsAt`、`sceneIndexAt`、`sceneAt`、
  `sceneFirstFrame`、`beatsTotal`、`beatsShown`（起始帧 ≤ 当前帧即计入）、`beatAlpha`（18 帧线性淡入）、
  `progress`（`frame/1800`）、`sceneProgress`、`seriesKey`、`speedLabel`
- 指纹：`fnv1a(text)`（FNV-1a 32 位）+ `ckOf(state)` = 8 位小写十六进制；`ck` 进读数行与
  `getState().ck` 同源
- 组装：`stateAt`（14 字段 + `chart`/`stats` 由调用方注入）、`readoutLine`（9 段逐字读数行）、
  `badgeLine`（`S4 0900/1799`）

## src/data.mjs（骨架 → 104 行）

- `parseCsv`：去 BOM、跳 `#` 注释行与空行、缺列即抛错
- `seriesFrom`：8 条曲线 × 5 点，键 `风速-模式`（`W1-C` … `W4-S`），采样点必须从 0 连续，否则抛错
- `chartAt`：仅 S4 返回 `{reveal, pos, lastIdx: 4, series}`；`reveal=(frame-660)/359` 钳 0..1、
  `pos=reveal×4`、`lerp` 线性插值；S4 外返回 `null`
- `groupStats`：8 组 `{ref, mean, maxDev, n}`（`ref` 取首行标称，`mean` 为 5 点均值，`maxDev` 为对 `ref`
  的最大绝对偏差）

## src/render.mjs（骨架 → 652 行）

- `drawFrame(ctx, st, env)`：深空蓝底 + 网格 + 顶部标题带（逐字镜标题）+ 九镜主体
  （S1 机体轮廓与机位卡 / S2 四轴机臂逐条亮起 / S3 折叠过程 / S4 续航曲线 8 条 + 坐标轴 + reveal 裁切 /
  S5 四档风速均值柱 / S6 三项指标卡 / S7 图传链路与避障波 / S8 认证勾选 / S9 落版）
- 分拍：`beatA(st, n, env)` 按 `beatAlpha` 给分拍元素逐件淡入（像素可测的渐进变化）
- 字幕条：`SUB_BAR` 夜空蓝底（非纯黑）+ 中英字幕 + 全片进度条 + 右上角角标（四位补零）
- 确定性：不掺随机数、不读系统时钟、不引用外部字体或图片

## src/app.mjs（骨架 → 206 行）

- 素材加载：`../inputs/飞行数据.csv`、`../inputs/字幕_zh_en.json`（Promise.all）
- 单一绘制出口 `paint()`：画布 + `#meta` 读数行 + `#sub` 字幕 + 滑块值 + 全部按钮 `.on` 高亮
- `requestAnimationFrame` 播放循环：`elapsed × FPS × speed`，到末帧自停；`play/pause/isPlaying`
- 事件：滑块 `input`、9 章节、3 倍速、4 风速、2 模式、双语、导出、键盘（空格 / ← → / Shift+← → / 1–9 /
  L / E；焦点在输入控件或带修饰键时不响应）
- `window.__vid`：`ready`、`doc`、`frameAt`、`secondsAt`、`setFrame`、`getState`、`setLang`、`setSpeed`、
  `setSelect`、`play`、`pause`、`isPlaying`、`fingerprints`、`exportPng`
  —— `setFrame / setLang / setSpeed / setSelect` 一律返回**整帧状态对象**（contract：调用方按 dict 取字段）
- 导出：`AOYU_D1_<四位帧号>.png`，`data:image/png;base64,` 写进 `#download`

## tests/timeline.test.mjs（29 条 `node --test`）

T01 规格常量、T02 九镜无缝、T03 分拍合法且合计 22、T04 钳位与非法输入、T05 换算互逆、T06 镜首帧、
T07 分拍计数口径、T08 淡入系数、T09 全片进度、T10 镜内进度、T11 CSV 缺列加固、T12 8 条曲线解析、
T13 chartAt 边界、T14 线性插值、T15 分组统计、T16 stateAt 默认值、T17 读数行逐字、T18 角标补零、
T19 指纹格式与邻帧差异、T20 1800 帧指纹互异、T21 切语言、T22 切档位、T23 倍速、T24 非法输入回落、
T25 状态幂等、T26–T28 源码卫生（无随机/时钟、无外部资源、无硬编码素材数值）、T29 素材自洽

## index.html

`<canvas id="stage" width="1280" height="720">` + `#play` `#pause` + `#frame`（0..1799）+ 9×`.scene-btn` +
3×`.speed-btn` + 4×`.wind-btn` + 2×`.mode-btn` + `#lang-zh` `#lang-en` + `#export` `#download` +
`#meta` `#sub`（+ `<link rel="icon" href="data:,">` 避免 favicon 404 报控制台错）

## 交付前修的两处（本轮对账发现）

| 缺陷 | 根因 | 修法 |
|:--|:--|:--|
| `window.__vid.setFrame(900)['frame']` 取不到值（10 条用例红） | setter 返回标量（帧号/语言/倍速）而非整帧状态对象，与 TASK 契约不符 | 四个 setter 统一 `return paint()`，返回 `stateAt` 的整帧状态 |
| S3 标题写成「折叠收纳，掌心尺寸」 | 手抄规格表时改字，与 TASK 第 2.2 节和 oracle 不一致 | 改回「折叠收纳，口袋尺寸」，全仓已无「掌心尺寸」残留 |
