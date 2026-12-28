# starter · 翱宇 D1 产品介绍片（12302）

初始骨架：**能打开、不能交**。只保留了画布与两个文本节点，判分点全缺。

## 现状

| 文件 | 状态 |
|:--|:--|
| `index.html` | 画布 1280×720 + `#meta` / `#sub`；**没有**控件区（#play / #frame / .scene-btn / .speed-btn / .wind-btn / .mode-btn / #lang-* / #export / #download） |
| `src/timeline.mjs` | 常量全 0、函数返回空壳：`FPS=0`、`SCENES=[]`、`stateAt()={}` |
| `src/data.mjs` | 曲线解析与统计空壳：`seriesFrom()` / `chartAt()` / `groupStats()` 返回空 |
| `src/render.mjs` | `drawFrame()` 空实现（不画任何东西） |
| `src/app.mjs` | 只挂 `window.__vid` 空壳（`ready=true`、四个 setter 返回 `{}`），不落状态 |

## 怎么用

```bash
cd solution && node --test tests/timeline.test.mjs
# starter 当前状态：缺 tests/ 与全部实现 → 直接红

python3 -m pytest verifier/test_visual_coding.py -q
# starter 当 solution 跑：25 条里 1 条（rubric 存在性）以外全红，详见 evidence/01-initial.txt
```

## 要做的事（按 rubric 顺序）

1. `src/timeline.mjs`：九个镜的区间与标题、22 个分拍、`beatsShown` / `progress` / `sceneProgress` / `stateAt` / `readoutLine` / `badgeLine` / `ck`
2. `src/data.mjs`：解析 `inputs/飞行数据.csv`、S4 曲线线性插值、8 组统计
3. `src/render.mjs`：九镜画法 + 分拍逐件淡入 + 字幕条 + 进度条 + 角标
4. `src/app.mjs`：DOM 接线（滑块 / 章节 / 倍速 / 风速 / 模式 / 语言 / 播放暂停 / 导出）+ 键盘 + `window.__vid`
5. `tests/timeline.test.mjs`：把纯函数与源码卫生写成可复跑的 node 测试
