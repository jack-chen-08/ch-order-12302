# solution · 翱宇 D1 产品介绍片（参考实现）

## 怎么跑

```bash
# 1) 从包根起静态服务（页面用相对路径 ../inputs/ 取素材）
cd <包根> && python3 -m http.server 8017
# 打开 http://127.0.0.1:8017/solution/index.html

# 2) 纯函数单测（不起浏览器）
cd solution && node --test tests/timeline.test.mjs

# 3) 验证器（独立判分器，起自己的静态服务 + 无头 Chromium）
cd .. && python3 -m pytest verifier/test_visual_coding.py -q
```

## 文件职责

| 文件 | 职责 | 对应判据 |
|:--|:--|:--|
| `index.html` | 页面壳：`<canvas id="stage" width="1280" height="720">` + 控件（`#play` `#frame` `.scene-btn` `.speed-btn` `.wind-btn` `.mode-btn` `#export` `#lang-zh` `#lang-en`）+ `#meta` / `#sub` | A1 / B1–B6 |
| `src/timeline.mjs` | 纯函数时间轴：`FPS=30`、`DURATION_S=60`、`TOTAL_FRAMES=1800`、九镜表、22 个分拍、`beatsShown` / `beatAlpha` / `ckOf`、`stateAt` / `readoutLine` / `badgeLine` | C1 / C2 / C3 / C6 |
| `src/data.mjs` | CSV 解析（缺列 / 非数值 / 采样点不连续都报错）、`seriesFrom`、`chartAt`（reveal/pos/series 线性插值）、`groupStats`（ref/mean/maxDev） | C4 / C5 |
| `src/render.mjs` | 逐帧绘制（九镜各自画法 + 分拍逐件淡入 + 字幕条夜空蓝 + 进度条 + 右上角标），不掺随机数、不读时钟 | A1–A6 / C6 |
| `src/app.mjs` | DOM 接线、`requestAnimationFrame` 播放循环、三档倍速、键盘快捷键、`window.__vid` 调试钩子、素材加载 | B1–B6 |
| `tests/timeline.test.mjs` | 29 条 `node --test` 单测 | 见 `rubric.md` |
| `CHANGES.md` | 从 starter 骨架到参考实现改了什么 | — |

## 数字怎么来

- 帧率/时长/镜表/分拍：`task/TASK.md` 规格表 → `src/timeline.mjs`（唯一来源）
- 续航标定 / 曲线 / 统计：`inputs/飞行数据.csv` → `src/data.mjs::seriesFrom` → `chartAt` / `groupStats`
- 字幕：`inputs/字幕_zh_en.json` → `stateAt().sub`
- 读数行格式：`readoutLine()` 逐字拼，`ck` 是状态字段的 FNV-1a 指纹（8 位小写十六进制）

## 口径要点（容易踩的三处）

1. **分拍**：帧 ≥ 分拍起始帧就计入，所以镜首帧恒为 0 拍（S4 帧 660 → 0/3，帧 780 → 3/3）。
2. **续航曲线**：`reveal = (frame-660)/(1319-660)`，`pos = reveal*4`；镜外（帧 < 660 或 > 1319）`chart.series` 为 `null`。
3. **切档**：只换 `select` 与曲线聚焦，`frame` 不动。
