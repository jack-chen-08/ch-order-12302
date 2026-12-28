# ENVIRONMENT · 12302 交付包运行环境

## 版本实测（2026-12-28 本机实跑）

| 项 | 版本 | 获取路径 | 离线降级 |
|:--|:--|:--|:--|
| 系统 | Linux 6.6.87.2-microsoft-standard-WSL2 | WSL2（Ubuntu 用户态） | — |
| Python | 3.12.13 | 系统 python3 | — |
| Node | v22.24.0 | 系统 node（自带 `node --test`） | 无 npm 依赖，离线可跑 |
| pytest | 9.1.1 | 已装 | 离线可用 |
| playwright | 1.66.0 | 已装 | 浏览器二进制随 `.cache/ms-playwright/` 落盘，离线可用 |
| Chromium | 161.0.8219.4 | `~/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome`（本机另有 131.0.6778.33 的 `chromium-1148`，**不吃**：夹具只取 `chrome-linux64` 里构建号最高的一份） | `VC_CHROME` 环境变量可指到别的 chromium |
| 中文字体 | 系统自带 Noto Sans CJK SC | 系统 | 缺字体回落 `system-ui`（字形变但不出乱码） |
| Pillow | 12.2.0 | 已装 | 像素解码用 |
| numpy | 2.4.6 | 已装 | 像素均差 / 颜色数用 |

## 交付物本身的依赖

**零第三方依赖**：`solution/` 只有 `index.html` + 4 个原生 ES Module + 1 个测试文件；
不引 CDN、不引 npm 包、不引网络字体、不引外链图片（`test_22_no_external_refs` 守着）。

## 跑法

```bash
# 从包根起静态服务后打开（页面用相对路径 ../inputs/ 取素材）
cd <包根> && python3 -m http.server 8017
# 单测 / 验证器 / 包体检 / 矩阵
cd solution && node --test tests/timeline.test.mjs
cd .. && python3 -m pytest verifier/test_visual_coding.py -q
python3 -m pytest verifier/test_package.py -q
python3 scripts/run_evidence.py
python3 scripts/run_matrix.py
```

## 移植到别的机器

- 只要装了 `pytest` + `playwright`（含 chromium）+ `Pillow` + `numpy`，五条命令即可复跑。
- 若 chromium 装在别处：`export VC_CHROME=/path/to/chrome`。
- 无浏览器时：`node --test`（29 条）与 `verifier/test_package.py`（9 条）仍可跑；
  像素类与交互类 17 条无法替代，交付说明第 8 节已写明。
- `HOME` 必须显式设成真实用户主目录（本机写成 `HOME=/home/ubuntuuser python3 …`），
  否则 playwright 会去 `$HOME/.cache/ms-playwright` 找不到 chromium。
