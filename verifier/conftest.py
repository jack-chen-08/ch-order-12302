#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pytest 夹具：静态服务 + 无头 Chromium + oracle 数据（12302）。

环境变量：
    VC_PKG      包根目录（默认 verifier 的上一级）
    VC_RUN_ROOT 被服务的根（run_matrix 指向 starter / 变异体副本的包根）
    VC_CHROME   指定 Chromium 可执行文件（默认自动找 playwright 缓存）
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import socket
import socketserver
import sys
import threading
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "oracle"))
import vc_oracle as ORACLE  # noqa: E402

PKG = Path(os.environ.get("VC_PKG", HERE.parent)).resolve()
RUN_ROOT = Path(os.environ.get("VC_RUN_ROOT", PKG)).resolve()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):  # noqa: D102
        pass


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def serve(root: Path):
    port = _free_port()
    handler = functools.partial(Quiet, directory=str(root))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


@pytest.fixture(scope="session")
def spec():
    return ORACLE.load_spec()


@pytest.fixture(scope="session")
def inputs_dir():
    return PKG / "inputs"


@pytest.fixture(scope="session")
def series(inputs_dir):
    s, _ = ORACLE.load_inputs(inputs_dir)
    return s


@pytest.fixture(scope="session")
def subs(inputs_dir):
    _, su = ORACLE.load_inputs(inputs_dir)
    return su


@pytest.fixture(scope="session")
def cases():
    return json.loads((HERE / "fixtures" / "hidden_cases.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def httpd():
    srv, port = serve(RUN_ROOT)
    yield port
    srv.shutdown()


@pytest.fixture(scope="session")
def chromium_path():
    env = os.environ.get("VC_CHROME")
    if env and Path(env).exists():
        return env
    # 先挑新布局 chrome-linux64 里构建号最高的一份，没有再退到旧布局 chrome-linux
    cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux64/chrome"))
    if not cands:
        cands = sorted(Path.home().glob(".cache/ms-playwright/chromium-*/chrome-linux/chrome"))
    if not cands:
        pytest.skip("本机没有 playwright chromium（设 VC_CHROME 指向可执行文件）")
    return str(cands[-1])


@pytest.fixture(scope="session")
def browser(chromium_path):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=chromium_path,
                               args=["--no-sandbox", "--disable-dev-shm-usage"])
        yield b
        b.close()


@pytest.fixture(scope="session")
def page(browser, httpd):
    """已 boot 的页面 + 控制台错误收集器（console_errors 列表挂在 page 上）。"""
    pg = browser.new_page(viewport={"width": 1400, "height": 1000})
    errs: list[str] = []
    pg.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    pg.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    pg.console_errors = errs  # type: ignore[attr-defined]
    pg.goto(f"http://127.0.0.1:{httpd}/solution/index.html", wait_until="load")
    pg.wait_for_function("window.__vid && window.__vid.ready === true", timeout=15000)
    pg.evaluate("async () => { await document.fonts.ready; return true; }")
    yield pg
    pg.close()
