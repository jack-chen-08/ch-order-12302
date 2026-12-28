#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""一键复跑证据：node 单测 + pytest 验证器（reference）+ 包体检。

用法（包根）：
    python3 scripts/run_evidence.py
产出：
    evidence/06-node-tests.txt       node --test 逐条结果
    evidence/07-verifier-reference.txt
    evidence/包体检.txt
"""
from __future__ import annotations

import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

PKG = Path(__file__).resolve().parent.parent
EV = PKG / "evidence"


def sh(cmd, cwd, timeout=900):
    p = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, timeout=timeout,
                       env=dict(os.environ, HOME=str(Path.home())))
    return p.returncode, p.stdout + p.stderr


def main():
    EV.mkdir(parents=True, exist_ok=True)
    rc1, out1 = sh(["node", "--test", "tests/timeline.test.mjs"], PKG / "solution")
    (EV / "06-node-tests.txt").write_text(
        "复跑命令：cd solution && node --test tests/timeline.test.mjs\n"
        "期望末行：# fail 0\n"
        f"实跑 exit={rc1}\n\n" + out1, encoding="utf-8")

    rc3, out3 = sh([sys.executable, "-m", "pytest", "verifier/test_visual_coding.py",
                    "-q", "--tb=short", "-p", "no:cacheprovider"], PKG)
    out3 = re.sub(r" in \d+\.\d+s", "", out3)
    (EV / "07-verifier-reference.txt").write_text(
        "复跑命令：python3 -m pytest verifier/test_visual_coding.py -q\n"
        "期望末行：25 passed\n"
        f"实跑 exit={rc3}\n\n" + out3, encoding="utf-8")

    # 先刷新 SHA256SUMS（evidence 刚更新），再做包体检，保证同一次复跑自洽
    _files = [p for p in PKG.rglob("*") if p.is_file() and p.name != "SHA256SUMS.txt"
              and ".git" not in p.parts and "__pycache__" not in p.parts
              and ".pytest_cache" not in p.parts]
    _files.sort(key=lambda p: p.relative_to(PKG).as_posix())
    (PKG / "SHA256SUMS.txt").write_text(
        "\n".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(PKG).as_posix()}" for p in _files) + "\n",
        encoding="utf-8")

    rc4, out4 = sh([sys.executable, "-m", "pytest", "verifier/test_package.py",
                    "-q", "--tb=short", "-p", "no:cacheprovider"], PKG)
    out4 = re.sub(r" in \d+\.\d+s", "", out4)
    (EV / "包体检.txt").write_text(
        "复跑命令：python3 -m pytest verifier/test_package.py -q\n"
        "期望末行：全部 passed\n"
        f"实跑 exit={rc4}\n\n" + out4, encoding="utf-8")

    # 包体检会写 evidence/包体检.txt，所以哈希清单要在它落盘之后再算最后一遍
    _files = [p for p in PKG.rglob("*") if p.is_file() and p.name != "SHA256SUMS.txt"
              and ".git" not in p.parts and "__pycache__" not in p.parts
              and ".pytest_cache" not in p.parts]
    _files.sort(key=lambda p: p.relative_to(PKG).as_posix())
    (PKG / "SHA256SUMS.txt").write_text(
        "\n".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(PKG).as_posix()}" for p in _files) + "\n",
        encoding="utf-8")

    print(f"node={rc1} pytest={rc3} package={rc4}")
    sys.exit(0 if (rc1 == rc3 == rc4 == 0) else 1)


if __name__ == "__main__":
    main()
