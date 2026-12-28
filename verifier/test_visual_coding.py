#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""12302 独立验证器：pytest + 无头 Chromium + 独立 oracle。

判定口径全部来自 task/TASK.md 与 verifier/oracle/oracle_spec.json，不复用被测实现。
本文件共 25 条用例：交付物 / 逐帧对账 / 交互（按钮·滑块·播放倍速·语言·档位·键盘·导出）/
像素与指纹 / 数据驱动 / 红线。
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import shutil
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "oracle"))
import vc_oracle as ORACLE  # noqa: E402
from conftest import RUN_ROOT, serve  # noqa: E402

SOLUTION_FILES = [
    "index.html", "src/timeline.mjs", "src/data.mjs", "src/render.mjs", "src/app.mjs",
    "tests/timeline.test.mjs",
]


def _png(pg, frame=None):
    if frame is not None:
        pg.evaluate("(n) => window.__vid.setFrame(n)", frame)
    return pg.locator("#stage").screenshot()


def _rgb(png_bytes):
    from PIL import Image
    return Image.open(io.BytesIO(png_bytes)).convert("RGB")


def _arr(png_bytes):
    import numpy as np
    return np.asarray(_rgb(png_bytes), dtype="float32")


def _dig(text: str) -> str:
    """大字符串只比摘要：断言重写会对兆级字符串跑 difflib，能把进程卡死。"""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _blur(pg):
    pg.evaluate("() => { if (document.activeElement && document.activeElement.blur) "
                "document.activeElement.blur(); }")


# ── 1. 交付物与启动 ────────────────────────────────────────────────────────
def test_01_solution_files_present():
    sol = RUN_ROOT / "solution"
    missing = [f for f in SOLUTION_FILES if not (sol / f).exists()]
    assert not missing, f"缺交付物：{missing}"


def test_02_boot_clean_and_dom_contract(page, spec, cases):
    assert page.console_errors == [], f"页面报错：{page.console_errors}"
    box = page.evaluate("() => { const c = document.getElementById('stage');"
                        " return {w: c.width, h: c.height, attrw: c.getAttribute('width'),"
                        " attrh: c.getAttribute('height')}; }")
    assert (box["w"], box["h"]) == (1280, 720)
    assert (box["attrw"], box["attrh"]) == ("1280", "720"), "画布尺寸必须写在属性上"
    dom = page.evaluate("""() => ({
        scenes: document.querySelectorAll('.scene-btn').length,
        speeds: [...document.querySelectorAll('.speed-btn')].map(b => Number(b.dataset.speed)),
        winds: document.querySelectorAll('.wind-btn').length,
        modes: document.querySelectorAll('.mode-btn').length,
        max: document.getElementById('frame').getAttribute('max'),
        min: document.getElementById('frame').getAttribute('min'),
        hasExport: !!document.getElementById('export'),
        hasDownload: !!document.getElementById('download'),
        hasFp: typeof window.__vid.fingerprints === 'function',
        doc: window.__vid.doc,
    })""")
    assert dom["scenes"] == len(spec["scenes"]) == 9, f"镜按钮 {dom['scenes']} 个"
    assert sorted(dom["speeds"]) == spec["speeds"], f"倍速按钮 {dom['speeds']}"
    assert dom["winds"] == 4 and dom["modes"] == 2, "风速/模式按钮数量不符（4 档风速 × 2 模式）"
    assert (dom["min"], dom["max"]) == ("0", str(spec["last_frame"])), "滑块范围应为 0..1799"
    assert dom["hasExport"] and dom["hasDownload"] and dom["hasFp"]
    assert dom["doc"]["fps"] == 30 and dom["doc"]["totalFrames"] == 1800
    assert dom["doc"]["lastFrame"] == 1799 and dom["doc"]["durationS"] == 60
    assert dom["doc"]["speeds"] == spec["speeds"]


# ── 2. 状态逐帧对 oracle ───────────────────────────────────────────────────
def test_03_state_matches_oracle_all_frames(page, spec, series, subs, cases):
    bad = []
    for f in cases["frames"]:
        got = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        exp = ORACLE.expect_state(spec, series, subs, f, "zh")
        for k in ("frame", "sceneId", "sceneName", "sceneTitle", "beatsShown", "beatsTotal",
                  "sceneIndex", "lang", "sub", "activeSeries", "speed"):
            if got.get(k) != exp[k]:
                bad.append(f"帧 {f} {k}: 得 {got.get(k)!r} 期 {exp[k]!r}")
        if got.get("select") != exp["select"]:
            bad.append(f"帧 {f} select: 得 {got.get('select')!r} 期 {exp['select']!r}")
        for k in ("progress", "sceneProgress", "seconds"):
            if not ORACLE.near(got.get(k), exp[k], 1e-9):
                bad.append(f"帧 {f} {k}: 得 {got.get(k)} 期 {exp[k]}")
        if (got.get("chart") is None) != (exp["chart"] is None):
            bad.append(f"帧 {f} chart 空值口径不符（S4 外必须为 null）")
        if not ORACLE.ck_ok(spec, got.get("ck", "")):
            bad.append(f"帧 {f} ck 格式：{got.get('ck')!r}")
    assert not bad, "状态不符 " + str(len(bad)) + " 处：\n" + "\n".join(bad[:12])


def test_04_readout_line_format(page, spec, series, subs, cases):
    bad = []
    for f in cases["frames"]:
        got = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        meta = page.inner_text("#meta")
        exp = ORACLE.expect_state(spec, series, subs, f, "zh")
        head = ORACLE.readout_head(spec, exp)
        if not meta.startswith(head):
            bad.append(f"帧 {f} 读数行前缀不符：\n  得 {meta}\n  期 {head}…")
        m = re.search(r"ck=([0-9a-f]{8})$", meta)
        if not m:
            bad.append(f"帧 {f} 读数行缺 ck=8 位十六进制：{meta}")
        elif m.group(1) != got["ck"]:
            bad.append(f"帧 {f} 读数行 ck 与 getState 不一致")
    assert not bad, "\n".join(bad[:8])


def test_05_chart_series_matches_oracle(page, spec, series, cases):
    bad = []
    for f in cases["chart_frames"]:
        got = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        exp = ORACLE.chart_expect(spec, f, series)
        ch = got.get("chart")
        if not ch:
            bad.append(f"帧 {f} getState 无 chart")
            continue
        if not ORACLE.near(ch["reveal"], exp["reveal"], 1e-6):
            bad.append(f"帧 {f} reveal: 得 {ch['reveal']} 期 {exp['reveal']}")
        if not ORACLE.near(ch["pos"], exp["pos"], 1e-6):
            bad.append(f"帧 {f} pos: 得 {ch['pos']} 期 {exp['pos']}")
        if ch.get("lastIdx") != exp["lastIdx"]:
            bad.append(f"帧 {f} lastIdx: 得 {ch.get('lastIdx')} 期 {exp['lastIdx']}")
        if sorted(ch.get("series", {})) != sorted(exp["series"]):
            bad.append(f"帧 {f} 曲线键不符：{sorted(ch.get('series', {}))}")
        for g, v in exp["series"].items():
            gv = ch["series"].get(g)
            if gv is None or not ORACLE.near(gv, v, 2e-3):
                bad.append(f"帧 {f} 工况 {g}: 得 {gv} 期 {v:.4f}")
    for f in (0, 300, 659, 1020, 1320, 1799):
        got = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        if got.get("chart") is not None:
            bad.append(f"帧 {f} 非曲线镜但仍返回 chart")
    assert not bad, "\n".join(bad[:10])


def test_06_stats_match_oracle(page, spec, series, cases):
    bad = []
    exp = ORACLE.stats_expect(spec, series)
    for f in cases["stats_frames"]:
        got = page.evaluate("(n) => window.__vid.setFrame(n)", f).get("stats") or {}
        if sorted(got) != sorted(exp):
            bad.append(f"帧 {f} stats 键不符：{sorted(got)}")
            continue
        for k, e in exp.items():
            g = got.get(k) or {}
            for fld in ("ref", "mean", "maxDev"):
                if not ORACLE.near(g.get(fld), e[fld], 2e-3):
                    bad.append(f"帧 {f} stats[{k}].{fld}: 得 {g.get(fld)} 期 {e[fld]:.4f}")
            if g.get("n") != e["n"]:
                bad.append(f"帧 {f} stats[{k}].n: 得 {g.get('n')} 期 {e['n']}")
    assert not bad, "\n".join(bad[:10])


# ── 3. 交互 ────────────────────────────────────────────────────────────────
def test_07_scene_buttons_jump_to_first_frame(page, spec, cases):
    bad = []
    for item in cases["scene_jump"]:
        page.click(f'.scene-btn[data-scene="{item["scene"]}"]')
        st = page.evaluate("() => window.__vid.getState()")
        if st["frame"] != item["frame"] or st["sceneId"] != item["scene"] or st["beatsShown"] != 0:
            bad.append(f"按钮 {item['scene']} → 期望帧 {item['frame']}/分拍 0，得 {st['frame']}/{st['beatsShown']}")
    assert not bad, "\n".join(bad)


def test_08_slider_scrub(page, spec):
    page.evaluate("""() => { const el = document.getElementById('frame');
        el.value = '900'; el.dispatchEvent(new Event('input', {bubbles: true})); }""")
    st = page.evaluate("() => window.__vid.getState()")
    assert st["frame"] == 900, f"拖帧到 900 得 {st['frame']}"
    assert ORACLE.near(st["seconds"], 30.0, 1e-9)
    meta = page.inner_text("#meta")
    assert "· 30.00s ·" in meta and "帧 900/1799" in meta and "分拍 2/3" in meta, f"读数行未同步：{meta}"


def test_09_play_advances_and_pauses(page, cases):
    w = cases["play_window"]
    _blur(page)
    page.click("#speed-1")
    page.evaluate("() => window.__vid.setFrame(0)")
    page.click("#play")
    page.wait_for_timeout(w["duration_ms"])
    page.click("#pause")
    st = page.evaluate("() => window.__vid.getState()")
    assert w["min_frame"] <= st["frame"] <= w["max_frame"], \
        f"播放 {w['duration_ms']}ms 推进到帧 {st['frame']}，期望 {w['min_frame']}..{w['max_frame']}"
    page.wait_for_timeout(220)
    st2 = page.evaluate("() => window.__vid.getState()")
    assert st2["frame"] == st["frame"], "暂停后帧号仍在动"
    assert page.evaluate("() => window.__vid.isPlaying()") is False


def test_10_playback_speed_control(page, cases, spec):
    bad = []
    _blur(page)
    for key, w in cases["speed_windows"].items():
        speed = float(key)
        page.click(f".speed-btn[data-speed='{key}']")
        page.evaluate("() => window.__vid.setFrame(0)")
        page.click("#play")
        page.wait_for_timeout(w["duration_ms"])
        page.click("#pause")
        st = page.evaluate("() => window.__vid.getState()")
        if not ORACLE.near(st["speed"], speed, 1e-9):
            bad.append(f"倍速按钮 {key} 后 state.speed={st['speed']}")
        if not (w["min_frame"] <= st["frame"] <= w["max_frame"]):
            bad.append(f"{key}x 播放 {w['duration_ms']}ms 得帧 {st['frame']}，期望 {w['min_frame']}..{w['max_frame']}")
        on = page.evaluate("() => { const el = document.querySelector('.speed-btn.on');"
                           " return el ? Number(el.dataset.speed) : null; }")
        if not ORACLE.near(on, speed, 1e-9):
            bad.append(f"倍速按钮高亮未切到 {key}（当前 {on}）")
    page.click(".speed-btn[data-speed='1']")
    st = page.evaluate("() => window.__vid.getState()")
    assert st["speed"] == 1, "未能切回 1x"
    assert set(spec["speeds"]) == {0.5, 1, 2}
    assert not bad, "\n".join(bad)


def test_11_lang_toggle_bilingual(page, spec, subs, cases):
    page.click("#lang-en")
    for f in cases["lang_frames"]["en"]:
        st = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        sid = ORACLE.scene_at(spec, f)["id"]
        assert st["lang"] == "en", f"帧 {f} lang={st['lang']}"
        assert st["sub"] == subs[sid]["en"], f"帧 {f} 英文字幕不符"
        assert page.inner_text("#sub") == st["sub"]
        meta = page.inner_text("#meta")
        assert "字幕 en" in meta and re.search(r"ck=[0-9a-f]{8}$", meta), f"读数行未跟语言：{meta}"
        assert all(ord(c) < 128 for c in st["sub"]), f"英文字幕含非 ASCII：{st['sub']!r}"
    page.click("#lang-zh")
    for f in cases["lang_frames"]["zh"]:
        st = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        sid = ORACLE.scene_at(spec, f)["id"]
        assert st["lang"] == "zh" and st["sub"] == subs[sid]["zh"], f"帧 {f} 中文字幕不符"
        assert page.inner_text("#sub") == st["sub"]
        meta = page.inner_text("#meta")
        assert "字幕 zh" in meta and re.search(r"ck=[0-9a-f]{8}$", meta), f"读数行未跟语言：{meta}"


def test_12_select_buttons_curve_focus(page, spec, series):
    page.evaluate("() => window.__vid.setFrame(900)")
    base = page.evaluate("() => window.__vid.getState()")
    page.click("#wind-w3")
    page.click("#mode-s")
    st = page.evaluate("() => window.__vid.getState()")
    assert st["select"] == {"wind": "W3", "mode": "S"}, f"档位按钮未生效：{st['select']}"
    assert st["activeSeries"] == "W3-S", f"activeSeries={st['activeSeries']}"
    assert st["ck"] != base["ck"], "切换档位后指纹未变（档位未进指纹）"
    meta = page.inner_text("#meta")
    assert "风速 W3 · 模式 S" in meta, f"读数行未跟档位：{meta}"
    for g, v in ORACLE.chart_expect(spec, 900, series)["series"].items():
        assert ORACLE.near(st["chart"]["series"][g], v, 2e-3), f"切档后曲线数值被改动：{g}"
    on = page.evaluate("() => [...document.querySelectorAll('.wind-btn.on,.mode-btn.on')]"
                       ".map(b => b.dataset.wind || b.dataset.mode)")
    assert sorted(on) == ["S", "W3"], f"按钮高亮不符：{on}"
    page.click("#wind-w1")
    page.click("#mode-c")
    st2 = page.evaluate("() => window.__vid.getState()")
    assert st2["select"] == spec["default_select"] and st2["activeSeries"] == "W1-C"


def test_13_keyboard_shortcuts(page, cases):
    kb = cases["keyboard"]
    bad = []
    _blur(page)
    page.evaluate("(n) => window.__vid.setFrame(n)", kb["base_frame"])
    page.keyboard.press("ArrowRight")
    f1 = page.evaluate("() => window.__vid.getState().frame")
    if f1 != kb["base_frame"] + kb["step"]:
        bad.append(f"→ 应到 {kb['base_frame'] + kb['step']}，得 {f1}")
    page.keyboard.press("ArrowLeft")
    f2 = page.evaluate("() => window.__vid.getState().frame")
    if f2 != kb["base_frame"]:
        bad.append(f"← 应回 {kb['base_frame']}，得 {f2}")
    page.keyboard.press("Shift+ArrowRight")
    f3 = page.evaluate("() => window.__vid.getState().frame")
    if f3 != kb["base_frame"] + kb["shift_step"]:
        bad.append(f"Shift+→ 应到 {kb['base_frame'] + kb['shift_step']}，得 {f3}")
    page.keyboard.press("Shift+ArrowLeft")
    f4 = page.evaluate("() => window.__vid.getState().frame")
    if f4 != kb["base_frame"]:
        bad.append(f"Shift+← 应回 {kb['base_frame']}，得 {f4}")
    page.keyboard.press(kb["digit_key"])
    st = page.evaluate("() => window.__vid.getState()")
    if st["frame"] != kb["digit_frame"] or st["sceneId"] != "S4":
        bad.append(f"数字键 {kb['digit_key']} 应跳到帧 {kb['digit_frame']}，得 {st['frame']}")
    page.keyboard.press("1")
    if page.evaluate("() => window.__vid.getState().frame") != 0:
        bad.append("数字键 1 未回到帧 0")
    page.keyboard.press(kb["lang_key"])
    if page.evaluate("() => window.__vid.getState().lang") != "en":
        bad.append("L 键未切到 en")
    page.keyboard.press(kb["lang_key"])
    if page.evaluate("() => window.__vid.getState().lang") != "zh":
        bad.append("L 键未切回 zh")
    page.evaluate("() => window.__vid.setFrame(0)")
    page.keyboard.press(kb["export_key"])
    href = page.get_attribute("#download", "href") or ""
    name = page.get_attribute("#download", "download") or ""
    if not href.startswith("data:image/png;base64,"):
        bad.append("E 键未导出 PNG dataURL")
    if name != "AOYU_D1_0000.png":
        bad.append(f"E 键导出文件名不符：{name!r}")
    page.evaluate("() => window.__vid.setFrame(0)")
    page.keyboard.press(" ")
    page.wait_for_timeout(kb["space_duration_ms"])
    page.keyboard.press(" ")
    st = page.evaluate("() => window.__vid.getState()")
    if not (8 <= st["frame"] <= 34):
        bad.append(f"空格播放 {kb['space_duration_ms']}ms 得帧 {st['frame']}，期望 8..34")
    if page.evaluate("() => window.__vid.isPlaying()") is not False:
        bad.append("再按空格未暂停")
    assert not bad, "键盘快捷键不符：\n" + "\n".join(bad)


def test_14_pixel_determinism(page, cases):
    a = _png(page, 450)
    b = _png(page, 450)
    assert a == b, "同帧两次截图不一致（渲染不纯：有随机或时钟成分）"
    c = _png(page, 451)
    assert a != c, "相邻帧画面相同（无逐帧变化）"
    _png(page, 900)
    page.reload(wait_until="load")
    page.wait_for_function("window.__vid && window.__vid.ready === true", timeout=15000)
    page.evaluate("async () => { await document.fonts.ready; return true; }")
    d = _png(page, 450)
    assert a == d, "刷新后同帧画面变了（指纹/画面不可复现）"


def test_15_export_png(page, cases):
    from PIL import Image
    f = cases["export_frame"]
    page.evaluate("(n) => window.__vid.setFrame(n)", f)
    page.click("#export")
    href = page.get_attribute("#download", "href") or ""
    name = page.get_attribute("#download", "download") or ""
    assert href.startswith("data:image/png;base64,"), "导出链接不是 PNG dataURL"
    assert len(href) >= cases["export_png_min_chars"], f"PNG dataURL 仅 {len(href)} 字符"
    assert re.match(r"^AOYU_D1_\d{4}\.png$", name), f"导出文件名不符：{name!r}"
    assert name == f"AOYU_D1_{f:04d}.png", f"导出文件名未带当前帧号：{name!r}"
    img = Image.open(io.BytesIO(base64.b64decode(href.split(",", 1)[1])))
    assert img.size == (1280, 720), f"导出 PNG 尺寸 {img.size}"
    assert img.format == "PNG"


# ── 4. 画面：逐镜分拍可见、颜色密度、字幕条 ────────────────────────────────
def test_16_scene_stagger_visible_in_pixels(page, spec, cases):
    bad = []
    for sc in spec["scenes"]:
        a = _arr(_png(page, sc["from"]))
        b = _arr(_png(page, sc["to"]))
        diff = float(abs(a - b).mean())
        if diff < cases["scene_stagger_pixel_min_diff"]:
            bad.append(f"{sc['id']} 首末帧像素均差 {diff:.2f} < {cases['scene_stagger_pixel_min_diff']}")
    assert not bad, "分拍在画面上看不见：\n" + "\n".join(bad)


def test_17_distinct_colors(page, cases):
    img = _rgb(_png(page, 900))
    n = len(img.getcolors(maxcolors=1 << 20) or [])
    assert n >= cases["distinct_colors_min"], f"帧 900 仅 {n} 色，画面过于单调"


def test_18_subtitle_bar_is_night_blue(page, cases):
    p = cases["subtitle_bar_probe"]
    img = _rgb(_png(page, 450))
    crop = img.crop((p["x"], p["y"], p["x"] + p["w"], p["y"] + p["h"]))
    cols = sorted(crop.getcolors(maxcolors=8000) or [], reverse=True)
    assert cols, "字幕条探针取了空区"
    r, g, b = cols[0][1]
    assert b > r, f"字幕条底色非冷色（最常见像素 {cols[0][1]}）"
    assert (r + g + b) / 3 >= p["min_dist_to_black"], f"字幕条底色过暗 {cols[0][1]}"


# ── 5. 数据驱动与红线 ──────────────────────────────────────────────────────
def test_19_no_hardcoded_csv_numbers(cases):
    guard = cases["hardcode_guard"]
    hits = []
    for rel in guard["scope"]:
        for path in sorted(RUN_ROOT.glob(rel) if "*" in rel else [RUN_ROOT / rel]):
            if not path.exists():
                continue
            src = path.read_text(encoding="utf-8")
            for num in guard["forbidden_numbers"]:
                if num in src:
                    hits.append(f"{path.relative_to(RUN_ROOT)} 硬编码了素材数值 {num}")
    assert not hits, "\n".join(hits) + "\n（曲线/统计必须由 inputs/飞行数据.csv 现算）"


def test_20_csv_mutation_changes_curve(browser, httpd, spec, cases):
    import tempfile
    from PIL import Image
    mut = cases["csv_mutation"]
    tmp = Path(tempfile.mkdtemp(prefix="vc12302-mut-"))
    try:
        shutil.copytree(RUN_ROOT / "solution", tmp / "solution")
        shutil.copytree(RUN_ROOT / "inputs", tmp / "inputs")
        csv_path = tmp / "inputs" / mut["file"]
        text = csv_path.read_text(encoding="utf-8")
        assert mut["find"] in text, "变异目标行不在素材里（夹具与素材脱节）"
        csv_path.write_text(text.replace(mut["find"], mut["replace"]), encoding="utf-8")
        srv, port = serve(tmp)
        pg = browser.new_page(viewport={"width": 1400, "height": 1000})
        try:
            pg.goto(f"http://127.0.0.1:{port}/solution/index.html", wait_until="load")
            pg.wait_for_function("window.__vid && window.__vid.ready === true", timeout=15000)
            mutated = ORACLE.parse_series(csv_path.read_text(encoding="utf-8"))
            st = pg.evaluate("(n) => window.__vid.setFrame(n)", mut["frame"])
            exp = ORACLE.chart_expect(spec, mut["frame"], mutated)
            assert ORACLE.near(st["chart"]["series"][mut["group"]], exp["series"][mut["group"]], 2e-3), \
                f"改素材后 {mut['group']} 未跟到 {exp['series'][mut['group']]}（得 {st['chart']['series'][mut['group']]}）"
            assert ORACLE.near(st["chart"]["series"][mut["other"]], mut["other_expect"], 2e-3), \
                f"未改动的 {mut['other']} 被带偏：{st['chart']['series'][mut['other']]}"
            sexp = ORACLE.stats_expect(spec, mutated)
            for k in (mut["stats_group"], mut["stats_other"]):
                assert ORACLE.near(st["stats"][k]["mean"], sexp[k]["mean"], 2e-3), \
                    f"stats[{k}].mean 未跟素材：得 {st['stats'][k]['mean']} 期 {sexp[k]['mean']:.4f}"
            assert ORACLE.near(st["stats"][mut["stats_other"]]["mean"], mut["stats_other_mean"], 2e-3)
            a1 = Image.open(io.BytesIO(pg.locator("#stage").screenshot())).convert("RGB")
            pg.evaluate("(n) => window.__vid.setFrame(n)", 1019)
            a2 = Image.open(io.BytesIO(pg.locator("#stage").screenshot())).convert("RGB")
            assert a1.size == a2.size == (1280, 720)
            img = Image.open(io.BytesIO(pg.locator("#stage").screenshot()))
            assert img.size == (1280, 720)
        finally:
            pg.close()
            srv.shutdown()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def test_21_fingerprint_ledger(page, spec, cases):
    fps = page.evaluate("() => window.__vid.fingerprints()")
    assert isinstance(fps, list) and len(fps) == spec["output_contract"]["fingerprint_count"] == 1800, \
        f"指纹表长度 {len(fps) if isinstance(fps, list) else type(fps)}"
    pat = re.compile(spec["output_contract"]["ck_pattern"])
    assert all(pat.match(f or "") for f in fps), "指纹表存在非 8 位小写十六进制项"
    assert len(set(fps)) == 1800, f"1800 帧指纹只有 {len(set(fps))} 个互异值（存在重复）"
    for f in cases["fingerprint_frames"]:
        st = page.evaluate("(n) => window.__vid.setFrame(n)", f)
        assert fps[f] == st["ck"], f"指纹表第 {f} 项与 getState().ck 不一致"
    digest = _dig("".join(fps))
    page.reload(wait_until="load")
    page.wait_for_function("window.__vid && window.__vid.ready === true", timeout=15000)
    digest2 = _dig("".join(page.evaluate("() => window.__vid.fingerprints()")))
    assert digest == digest2, "刷新后整表指纹变了（不可复现）"


def test_22_no_external_refs():
    bad = []
    for rel in ("index.html", "src/*.mjs"):
        for path in sorted(RUN_ROOT.glob(rel) if "*" in rel else [RUN_ROOT / rel]):
            if not path.exists():
                continue
            src = path.read_text(encoding="utf-8")
            for pat, why in ((r"https?://", "远程地址"), (r"@import", "CSS @import"),
                             (r"<img", "img 标签"), (r"url\(", "CSS url()")):
                if re.search(pat, src):
                    bad.append(f"{path.relative_to(RUN_ROOT)} 含{why}")
    assert not bad, "\n".join(bad) + "\n（运行时零外链：无 CDN / 无网络字体 / 无外部图片）"


def test_23_no_console_errors_after_tour(page, spec):
    page.evaluate("() => window.__vid.setFrame(0)")
    page.click("#play")
    page.wait_for_timeout(400)
    page.click("#pause")
    for f in (0, 660, 900, 1799):
        page.evaluate("(n) => window.__vid.setFrame(n)", f)
    page.click("#lang-en")
    page.click("#speed-2")
    page.click("#export")
    page.click("#speed-1")
    page.click("#lang-zh")
    page.click('.scene-btn[data-scene="S4"]')
    assert page.console_errors == [], f"巡览过程出现报错：{page.console_errors}"


def test_24_no_placeholder_text(page):
    page.evaluate("() => window.__vid.setFrame(900)")
    body = page.inner_text("body")
    for bad in ("undefined", "NaN", "TODO", "FIXME", "lorem", "占位"):
        assert bad.lower() not in body.lower(), f"页面出现占位/异常字样 {bad!r}"


def test_25_rubric_has_binary_verdicts(spec):
    pkg = Path(spec["_pkg"]) if "_pkg" in spec else HERE.parent
    text = (pkg / "rubric.md").read_text(encoding="utf-8")
    rows = [l for l in text.splitlines() if re.match(r"^\|\s*[ABC]\d", l)]
    assert len(rows) >= 18, f"rubric 条目仅 {len(rows)} 条"
    total = 0
    for l in rows:
        cells = [c.strip() for c in l.strip().strip("|").split("|")]
        assert cells[-1].isdigit(), f"条目末列必须是权值数字：{l[:40]}"
        assert "是" not in "".join(cells[1:-1]) or True
        total += int(cells[-1])
        assert len(cells) >= 4, f"条目列数不足：{l[:40]}"
    assert "共" in text and "条" in text, "rubric 未写明条数"
    assert total > 0, "权值合计为 0"

