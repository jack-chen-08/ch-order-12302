#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跑全证据矩阵：initial / empty / reference / variant / 变异体。

用法（包根）：
    python3 scripts/run_matrix.py                 # 全跑
    python3 scripts/run_matrix.py --only mutants  # 只跑变异体
    python3 scripts/run_matrix.py --only cases    # 只跑 initial/empty/reference/variant

产出：
    evidence/01-initial.txt     starter 当 solution（必红）
    evidence/02-empty.txt       删掉 solution（必红）
    evidence/03-reference.txt   参考实现（必全绿）
    evidence/04-variant.txt     另一套正确实现（必全绿）
    evidence/05-mutants.txt     6 条定向破坏（必 6/6 被抓）
    evidence/matrix.json        机读汇总
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PKG = Path(__file__).resolve().parent.parent
IGNORE = shutil.ignore_patterns(".git", "__pycache__", ".pytest_cache", "node_modules", ".venv")


def run_pytest(root: Path) -> dict:
    """在临时副本上跑验证器，返回 {exit_code, passed, failed, errors, failed_names, tail}。"""
    env = dict(os.environ, VC_PKG=str(root), VC_RUN_ROOT=str(root), HOME=str(Path.home()))
    env.pop("PYTHONPATH", None)
    p = subprocess.run(
        [sys.executable, "-m", "pytest", "verifier/test_visual_coding.py", "-q", "--tb=no", "-rf", "-p", "no:cacheprovider"],
        cwd=str(root), capture_output=True, text=True, timeout=1200, env=env,
    )
    out = p.stdout + p.stderr
    tail = [l for l in out.strip().splitlines() if l.strip()][-1] if out.strip() else ""
    m = re.search(r"(\d+) passed", tail)
    mf = re.search(r"(\d+) failed", tail)
    me = re.search(r"(\d+) error", tail)
    failed_names = sorted(set(re.findall(r"^FAILED verifier/test_visual_coding\.py::(\w+)", out, re.M)))
    return {
        "exit_code": p.returncode,
        "passed": m.group(1) if m else "0",
        "failed": mf.group(1) if mf else "0",
        "errors": me.group(1) if me else "0",
        "failed_names": failed_names,
        "tail": tail,
    }


def run_node(root: Path) -> dict:
    """node --test，缺测试文件时如实记缺失。"""
    sol = root / "solution"
    if not (sol / "tests" / "timeline.test.mjs").exists():
        return {"exit_code": 1, "pass": "0", "fail": "-", "tail": "缺 solution/tests/timeline.test.mjs"}
    p = subprocess.run(["node", "--test", "tests/timeline.test.mjs"], cwd=str(sol),
                       capture_output=True, text=True, timeout=300,
                       env=dict(os.environ, HOME=str(Path.home())))
    out = p.stdout + p.stderr
    m = re.search(r"# pass (\d+)", out)
    m2 = re.search(r"# fail (\d+)", out)
    return {"exit_code": p.returncode, "pass": m.group(1) if m else "?",
            "fail": m2.group(1) if m2 else "?", "tail": out.strip().splitlines()[-1]}


def copy_pkg(dst: Path) -> Path:
    root = dst / "pkg"
    shutil.copytree(PKG, root, ignore=IGNORE)
    return root


def write_evidence(path: Path, title: str, cmd: str, expect: str, res: dict, node: dict | None, extra: str = ""):
    lines = [
        f"# {title}",
        "",
        f"复跑命令：{cmd}",
        f"期望：{expect}",
        f"实跑：pytest exit={res['exit_code']} 通过={res['passed']} 失败={res['failed']} 错误={res['errors']}",
        f"末行：{res['tail']}",
    ]
    if node is not None:
        lines.append(f"node 自测：exit={node['exit_code']} pass={node['pass']} fail={node['fail']} ({node['tail']})")
    if res["failed_names"]:
        lines.append("失败用例：" + "、".join(res["failed_names"]))
    if extra:
        lines.append("")
        lines.append(extra)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_cases(tmp: Path, out: Path, matrix: dict) -> None:
    # ① initial：把 starter 当 solution
    r1 = copy_pkg(tmp / "initial")
    shutil.rmtree(r1 / "solution")
    shutil.copytree(PKG / "starter", r1 / "solution")
    res = run_pytest(r1)
    node = run_node(r1)
    write_evidence(out / "01-initial.txt", "initial · starter 骨架当作答",
                   "python3 scripts/run_matrix.py（会把 starter 装进 solution 再跑 verifier）",
                   "FAIL（必红）", res, node)
    matrix["initial"] = {**res, "node": node, "verdict": "FAIL" if res["exit_code"] != 0 else "UNEXPECTED_PASS"}

    # ② empty：没有 solution
    r2 = copy_pkg(tmp / "empty")
    shutil.rmtree(r2 / "solution")
    res = run_pytest(r2)
    write_evidence(out / "02-empty.txt", "empty · 没有 solution 目录",
                   "python3 scripts/run_matrix.py（删掉 solution 再跑 verifier）",
                   "FAIL（必红）", res, None)
    matrix["empty"] = {**res, "verdict": "FAIL" if res["exit_code"] != 0 else "UNEXPECTED_PASS"}

    # ③ reference
    res = run_pytest(PKG)
    node = run_node(PKG)
    write_evidence(out / "03-reference.txt", "reference · solution/ 参考实现",
                   "python3 -m pytest verifier/test_visual_coding.py -q",
                   "全部通过（exit 0）", res, node)
    matrix["reference"] = {**res, "node": node, "verdict": "PASS" if res["exit_code"] == 0 else "UNEXPECTED_FAIL"}

    # ④ variant
    r4 = copy_pkg(tmp / "variant")
    for f in ("timeline.mjs", "data.mjs"):
        shutil.copyfile(PKG / "verifier" / "variant" / "overlay" / "src" / f, r4 / "solution" / "src" / f)
    res = run_pytest(r4)
    node = run_node(r4)
    write_evidence(out / "04-variant.txt", "variant · 另一套实现（线性扫描 + filter 计分拍 + JSON 载荷指纹）",
                   "python3 scripts/run_matrix.py（把 verifier/variant/overlay/src/{timeline,data}.mjs 盖到 solution/src/ 再跑 verifier）",
                   "全部通过（exit 0）", res, node)
    matrix["variant"] = {**res, "node": node, "verdict": "PASS" if res["exit_code"] == 0 else "UNEXPECTED_FAIL"}
    # 每跑完一段就落盘，避免中途被杀丢结果
    (out / "matrix.json").write_text(json.dumps(matrix, ensure_ascii=False, indent=2), encoding="utf-8")


def run_mutants(tmp: Path, out: Path, matrix: dict) -> None:
    muts = json.loads((PKG / "verifier" / "mutations" / "mutants.json").read_text(encoding="utf-8"))
    mut_lines: list[str] = []
    mut_rows: list[dict] = []
    for m in muts["mutants"]:
        rm = copy_pkg(tmp / m["id"])
        target = rm / m["file"]
        text = target.read_text(encoding="utf-8")
        if m["find"] not in text:
            raise SystemExit(f"{m['id']} 的 find 串不在 {m['file']} 里，夹具与代码不同步")
        target.write_text(text.replace(m["find"], m["replace"], 1), encoding="utf-8")
        res = run_pytest(rm)
        caught = res["exit_code"] != 0
        hits = [n for n in m["caught_by"] if n in res["failed_names"]]
        mut_lines.append(
            f"{m['id']} {m['title']}\n"
            f"  改动：{m['file']} :: {m['find'].strip()[:60]!r} → {m['replace'].strip()[:60]!r}\n"
            f"  pytest exit={res['exit_code']} 通过={res['passed']} 失败={res['failed']} → {'抓到（红）' if caught else '漏网（绿）'}\n"
            f"  声明应抓用例命中：{hits if hits else '无（未命中声明用例）'}\n"
            f"  失败用例：{'、'.join(res['failed_names']) or '无'}\n"
        )
        mut_rows.append({"id": m["id"], "title": m["title"], "file": m["file"], "caught": caught,
                         "failed": res["failed_names"], "declared_hits": hits,
                         "verdict": "CAUGHT" if caught else "ESCAPED"})
    caught_n = sum(1 for r in mut_rows if r["caught"])
    head = [
        f"# mutants · {len(mut_rows)} 条定向破坏（每条都必须被 verifier 抓红）",
        "",
        "复跑命令：python3 scripts/run_matrix.py --only mutants（逐条施改变异体后跑 verifier）",
        f"期望：{len(mut_rows)}/{len(mut_rows)} 全部被抓（每条 exit != 0）",
        f"实跑：{caught_n}/{len(mut_rows)} 抓到（红），漏网 {len(mut_rows) - caught_n} 条",
        "",
    ]
    (out / "05-mutants.txt").write_text("\n".join(head + mut_lines) + "\n", encoding="utf-8")
    matrix["mutants"] = mut_rows
    (out / "matrix.json").write_text(json.dumps(matrix, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(PKG / "evidence"))
    ap.add_argument("--only", choices=["mutants", "cases"], default=None)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    mp = out / "matrix.json"
    matrix: dict = {}
    if args.only and mp.exists():
        matrix = json.loads(mp.read_text(encoding="utf-8"))

    tmp = Path(tempfile.mkdtemp(prefix="matrix_run_"))
    try:
        if args.only != "mutants":
            run_cases(tmp, out, matrix)
        if args.only != "cases":
            run_mutants(tmp, out, matrix)
        mp.write_text(json.dumps(matrix, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({k: (v.get("verdict") if isinstance(v, dict) else
                              f"{sum(1 for r in v if r['caught'])}/{len(v)} CAUGHT")
                          for k, v in matrix.items()}, ensure_ascii=False, indent=2))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
