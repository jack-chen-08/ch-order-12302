# 12302 · 翱宇 D1 四轴航拍无人机 · 产品介绍片（交付包）

订单：[客户代发] Visual Coding 代码生成视频·产品介绍·困难（平台托管 $110）
交付物：**用代码生成的一支产品介绍片**（网页 + Canvas，30 fps × 60 s = 1800 帧，九镜）
外加：任务书、四份虚构素材、初始态骨架、独立判分器（25 条真机 + 9 条体检）、18 条 rubric、全套证据。

## 一分钟看懂结构

| 目录 | 是什么 | 入口 |
|:--|:--|:--|
| `task/` | 任务书（硬规格 + 已知边界）与平台原文 | `task/TASK.md` |
| `inputs/` | 需求纪要 / 飞行数据 CSV / 字幕 zh+en JSON / 分镜线框 SVG（全部虚构） | `inputs/需求纪要_翱宇D1产品片.md` |
| `starter/` | 初始态骨架，能开不能交 | `starter/README.md` |
| `solution/` | 参考实现（零依赖 ES Module + Canvas）与 29 条纯函数单测 | `solution/README.md` |
| `verifier/` | 独立 oracle + 25 条真机用例 + 9 条包体检 + 6 变异体 + 等价变体 | `verifier/DESIGN.md` |
| `rubric.md` | 判分原件：18 条两态判据、权重 24 分 | `rubric.md` |
| `docs/` | 口径、红线、许可、复核意见、本单交付说明 | `docs/orders/12302.md` |
| `evidence/` | 逐条证据（含四态矩阵与原始输出） | `evidence/INDEX.md` |

## 三条命令验完

```bash
cd ~/桌面/clawhunt/中标交付_20261228/12302
export HOME=/home/ubuntuuser

cd solution && node --test tests/timeline.test.mjs && cd ..      # 期望：pass 29 / fail 0
python3 -m pytest verifier/test_visual_coding.py -q              # 期望：25 passed
python3 -m pytest verifier/test_package.py -q                     # 期望：9 passed
python3 scripts/run_matrix.py                                     # 期望：末行 mutants 6/6 CAUGHT
```

## 四态矩阵（最后一次实跑）

| 态 | 期望 | 实测 |
|:--|:--|:--|
| 初始态 starter | 红 | 5 passed / 20 failed |
| 空提交（无 solution） | 红 | 2 failed / 3 passed / 20 errors |
| 参考解 solution | 绿 | 25 passed＋node 29 pass |
| 等价实现 variant | 绿 | 25 passed＋node 29 pass |
| 6 个变异体 | 6/6 红 | 6/6 CAUGHT |

## 硬规格摘要

- 30 fps、60 s、1800 帧（0..1799）、画布 1280×720；九镜闭区间无缝并集，共 22 个分拍（镜首帧恒为 0 个）。
- 画面是「帧号 + 素材」的纯函数：禁随机数、禁系统时钟、禁外链。
- 交互：九镜章节按钮、帧滑块、播放/暂停、三档倍速、中英字幕、风速/模式切档、导出当前帧 PNG、键盘快捷键。
- 数据驱动：S4 续航曲线与 8 组统计全部由 `inputs/飞行数据.csv` 现算，源码里不得出现素材数值字面量。

## 许可

素材与代码均为本包原创/虚构，授权覆盖 AI 训练与评测并允许改写，见 `05_license/授权说明.md`
与 `docs/SOURCES_AND_LICENSES.md`。

## 已知边界

1. 只出静态帧 PNG 与逐帧绘制，不导出视频文件。
2. 像素一致依赖同机同字体（`Noto Sans CJK SC`）。
3. 无无头浏览器时，17 条真机用例无法复跑（降级口径见 `ENVIRONMENT.md`）。
