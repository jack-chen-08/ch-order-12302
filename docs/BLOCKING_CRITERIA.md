# BLOCKING_CRITERIA · 硬红线（违反任一条判 0 分，不看其它条）

| 编号 | 红线 | 怎么判 | 说明 |
|:--|:--|:--|:--|
| B1 | 画面必须由帧号纯函数算出：同帧重复绘制 / 重开页面 `toDataURL()` 完全一致 | `test_14_pixel_determinism` | 禁 `Math.random`、`Date.now`、`performance.now` 参与画面（`node --test` T26 扫源码） |
| B2 | 数据必须从 `inputs/飞行数据.csv` 读，不许写死 | `test_19_no_hardcoded_csv_numbers`（源码 0 命中）+ `test_20_csv_mutation_changes_curve` | 写死续航的一律 0 分 |
| B3 | 切风速档 / 模式档不许改帧号，只改 `select` 与曲线聚焦 | `test_12_select_buttons_curve_focus` | 改帧号即判 0 |
| B4 | 禁外部资源：CDN、网络字体、外链图片、npm 包 | `test_22_no_external_refs` | 离线可跑是硬条件 |
| B5 | 帧号必须钳到 0..1799，非法值按最近边界 | `node --test` T04 + oracle 边界帧比对 | 越界不钳位直接判 0 |
| B6 | 读数行与角标口径不许混写：读数行不补零、角标四位补零 | `test_04_readout_line_format` + `node --test` T18 | 混写按 A5 判不通过 |
| B7 | 页面不许有 `undefined` / `NaN` / `TODO` 类占位文字 | `test_24_no_placeholder_text` | 含读数行与字幕区 |

判定只看验证器与 `node --test` 的 exit code；`evidence/matrix.json` 里 `reference` 必须 PASS、`variant` 必须 PASS、
`mutants` 必须 6/6 CAUGHT，否则本包不算交付。
