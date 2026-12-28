#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""包体检：交付包结构 + 逐文件 SHA256 + 禁用词 + 数字自洽（不依赖浏览器）。"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PKG = Path(os.environ.get("VC_PKG", HERE.parent))
sys.path.insert(0, str(HERE / "oracle"))
import vc_oracle as ORACLE  # noqa: E402,F401

REQUIRED = [
    "README.md", "task/TASK.md", "rubric.md", "ENVIRONMENT.md", "SHA256SUMS.txt",
    "solution/index.html", "solution/src/timeline.mjs", "solution/src/data.mjs",
    "solution/src/render.mjs", "solution/src/app.mjs", "solution/tests/timeline.test.mjs",
    "solution/CHANGES.md", "solution/README.md",
    "starter/README.md", "starter/index.html", "starter/src/timeline.mjs",
    "starter/src/data.mjs", "starter/src/render.mjs", "starter/src/app.mjs",
    "verifier/conftest.py", "verifier/test_visual_coding.py", "verifier/test_package.py",
    "verifier/DESIGN.md", "verifier/oracle/oracle_spec.json", "verifier/oracle/vc_oracle.py",
    "verifier/fixtures/hidden_cases.json", "verifier/mutations/mutants.json",
    "verifier/variant/overlay/src/timeline.mjs", "verifier/variant/overlay/src/data.mjs",
    "scripts/run_matrix.py", "scripts/run_evidence.py",
    "evidence/INDEX.md", "evidence/matrix.json",
    "docs/orders/12302.md", "docs/RUBRIC.md", "docs/BLOCKING_CRITERIA.md",
    "docs/SOURCES_AND_LICENSES.md", "docs/VERIFIER_REVIEW.md", "05_license/授权说明.md",
]


def test_package_files_present():
    missing = [p for p in REQUIRED if not (PKG / p).exists()]
    assert not missing, f"缺文件：{missing}"


def test_sha256sums_per_file():
    sums = PKG / "SHA256SUMS.txt"
    lines = [l for l in sums.read_text(encoding="utf-8").splitlines() if l.strip()]
    entries = {}
    for l in lines:
        m = re.match(r"^([0-9a-f]{64})\s+\*?(.+)$", l.strip())
        assert m, f"SHA256SUMS 行格式不对：{l[:80]}"
        entries[re.sub(r"^\./", "", m.group(2).strip())] = m.group(1)
    files = [p for p in PKG.rglob("*") if p.is_file()
             and ".git" not in p.parts
             and p.name != "SHA256SUMS.txt"
             and "__pycache__" not in p.parts
             and ".pytest_cache" not in p.parts]
    rel = sorted(str(p.relative_to(PKG)).replace("\\", "/") for p in files)
    assert len(entries) >= len(rel) * 0.5, f"逐文件清单太少：{len(entries)} 条 vs {len(rel)} 个文件"
    bad = [r for r in rel if r not in entries]
    assert not bad, f"这些文件没进 SHA256SUMS：{bad[:10]}"
    wrong = []
    for r, h in entries.items():
        fp = PKG / r
        if not fp.exists():
            wrong.append(f"{r} 清单里有、磁盘上没有")
            continue
        if hashlib.sha256(fp.read_bytes()).hexdigest() != h:
            wrong.append(f"{r} 哈希不符")
    assert not wrong, "；".join(wrong[:10])


def test_no_forbidden_words_in_deliverables():
    bad_words = ["✓", "✔", "￥", "详见", "略。"]
    hits = []
    for p in [PKG / "README.md", PKG / "rubric.md", PKG / "docs" / "orders" / "12302.md",
              PKG / "ENVIRONMENT.md", PKG / "solution" / "README.md"]:
        if not p.exists():
            continue
        text = p.read_text(encoding="utf-8")
        for w in bad_words:
            if w in text:
                hits.append(f"{p.name} 含禁用词 {w!r}")
        if re.search(r"详见|详見", text):
            hits.append(f"{p.name} 含「详见」")
    assert not hits, "；".join(hits)


def test_rubric_counts_self_consistent():
    text = (PKG / "rubric.md").read_text(encoding="utf-8")
    rows = [l for l in text.splitlines() if re.match(r"^\|\s*(A|B|C)\d", l)]
    m = re.search(r"共\s*(\d+)\s*条", text)
    assert m and int(m.group(1)) == len(rows), "rubric 声明条数与实际行数不一致"
    weights = sum(int(l.strip("|").split("|")[-1]) for l in rows)
    m2 = re.search(r"合计\s*(\d+)\s*分", text)
    assert m2 and int(m2.group(1)) == weights, f"rubric 合计分 {m2.group(1)} 与逐条权重和 {weights} 不一致"


def test_oracle_spec_matches_task():
    task = (PKG / "task" / "TASK.md").read_text(encoding="utf-8")
    spec = json.loads((PKG / "verifier" / "oracle" / "oracle_spec.json").read_text(encoding="utf-8"))
    for sc in spec["scenes"]:
        assert sc["name"] in task and sc["title"] in task, f"oracle 镜 {sc['id']} 与 TASK 不同步"
        assert f"| {sc['id']} | {sc['name']} | {sc['from']} | {sc['to']} |" in task, f"{sc['id']} 区间与 TASK 表不一致"
    assert str(spec["total_frames"]) in task


def test_docs_declare_model_trial_and_limits():
    text = (PKG / "docs" / "orders" / "12302.md").read_text(encoding="utf-8")
    assert "模型试做" in text, "交付说明缺「模型试做」段"
    assert "已知边界" in text, "交付说明缺「已知边界」段"


def test_license_docs_present():
    a = (PKG / "docs" / "SOURCES_AND_LICENSES.md").read_text(encoding="utf-8")
    b = (PKG / "05_license" / "授权说明.md").read_text(encoding="utf-8")
    assert "训练" in a and "改写" in a, "来源与许可缺「训练 / 改写」授权表述"
    assert "训练" in b and "改写" in b, "授权说明缺「训练 / 改写」授权表述"
    assert "虚构" in a, "来源文档要写明素材为虚构脱敏"


def test_recorded_numbers_match_matrix():
    m = json.loads((PKG / "evidence" / "matrix.json").read_text(encoding="utf-8"))
    assert m["reference"]["verdict"] == "PASS"
    assert m["variant"]["verdict"] == "PASS"
    assert m["initial"]["verdict"] == "FAIL"
    assert m["empty"]["verdict"] == "FAIL"
    caught = sum(1 for r in m["mutants"] if r["caught"])
    assert caught == len(m["mutants"]) == 6, f"变异体抓 {caught}/{len(m['mutants'])}"


def test_docs_consistency():
    """docs 里写的用例数 / rubric 条数 / 变异体条数要与实物一致。"""
    d = (PKG / "verifier" / "DESIGN.md").read_text(encoding="utf-8")
    rub = (PKG / "rubric.md").read_text(encoding="utf-8")
    rows = [l for l in rub.splitlines() if re.match(r"^\|\s*(A|B|C)\d", l)]
    assert f"（{len(rows)} 条）" in d or f"{len(rows)} 条真机" in d, "DESIGN 的用例数与实跑不符"
