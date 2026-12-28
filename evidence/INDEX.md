# 证据索引（12302）

一条命令复跑全部：`HOME=/home/ubuntuuser python3 scripts/run_matrix.py`（四态矩阵）
与 `HOME=/home/ubuntuuser python3 scripts/run_evidence.py`（主路径 + 包体检 + 哈希）。

| 文件 | 是什么 | 期望 |
|:--|:--|:--|
| `01-initial.txt` | initial：把 starter 装进 solution 再跑验证器 | FAIL（5 passed / 20 failed） |
| `02-empty.txt` | empty：删掉 solution 目录再跑验证器 | FAIL（2 failed / 3 passed / 20 errors） |
| `03-reference.txt` | reference：solution 参考解跑验证器 | PASS（25 passed） |
| `04-variant.txt` | variant：等价实现（overlay 覆盖 timeline/data） | PASS（25 passed） |
| `05-mutants.txt` | 6 个变异体逐个施加并跑验证器 | 6/6 CAUGHT |
| `06-node-tests.txt` | `node --test tests/timeline.test.mjs` | pass 29 / fail 0 |
| `07-verifier-reference.txt` | 复跑命令 + 原始输出 | 25 passed |
| `matrix.json` | 四态矩阵的机器可读结果（含每条变异体命中用例） | 供 `test_package.py` 对账 |
| `包体检.txt` | `pytest verifier/test_package.py -q` 原始输出 | 9 passed |

复跑命令逐条：

```bash
cd ~/桌面/clawhunt/中标交付_20261228/12302 && export HOME=/home/ubuntuuser
python3 scripts/run_matrix.py
python3 scripts/run_evidence.py
cd solution && node --test tests/timeline.test.mjs
```

包体检对账口径：`matrix.json` 里 `reference/variant` 必须 PASS、`initial/empty` 必须 FAIL、
`mutants` 里 6 条 `caught` 全为真。
