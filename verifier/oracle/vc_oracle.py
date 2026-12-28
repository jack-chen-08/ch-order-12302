#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""12302 独立 oracle：只读 oracle_spec.json + inputs/ 素材，不 import 任何被测实现。

口径全部来自 task/TASK.md；这里独立复算时间轴、曲线插值、分组统计与读数行。
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC_PATH = HERE / "oracle_spec.json"

CSV_COLS = {"wind": "风速档", "mode": "模式", "idx": "采样点", "ref": "标称续航", "meas": "实测续航"}


def load_spec() -> dict:
    return json.loads(SPEC_PATH.read_text(encoding="utf-8"))


# ── 素材 ────────────────────────────────────────────────────────────────���─
def parse_series(text: str) -> dict:
    """CSV → {"W1-C": {"ref": [...], "meas": [...]}, ...}；采样点必须从 0 连续。"""
    lines = [l.strip() for l in text.replace("\r\n", "\n").split("\n")]
    lines = [l for l in lines if l and not l.startswith("#")]
    header = [c.strip() for c in lines[0].split(",")]
    at = {name: header.index(name) for name in CSV_COLS.values()}
    out: dict[str, dict] = {}
    for n, line in enumerate(lines[1:]):
        cells = [c.strip() for c in line.split(",")]
        wind, mode = cells[at[CSV_COLS["wind"]]], cells[at[CSV_COLS["mode"]]]
        idx, ref, meas = (float(cells[at[CSV_COLS[k]]]) for k in ("idx", "ref", "meas"))
        key = f"{wind}-{mode}"
        slot = out.setdefault(key, {"ref": [], "meas": []})
        if int(idx) != len(slot["meas"]):
            raise ValueError(f"曲线 {key} 采样点不连续：第 {n} 行 idx={idx}")
        slot["ref"].append(ref)
        slot["meas"].append(meas)
    return out


def parse_subs(text: str) -> dict:
    return json.loads(text)


def load_inputs(inputs_dir: Path) -> tuple[dict, dict]:
    d = Path(inputs_dir)
    return parse_series((d / "飞行数据.csv").read_text(encoding="utf-8")), \
        parse_subs((d / "字幕_zh_en.json").read_text(encoding="utf-8"))


# ── 时间轴 ──────────────────────────────────────────────────────────────
def clamp_frame(spec: dict, frame) -> int:
    try:
        f = int(math.floor(float(frame)))
    except Exception:
        f = 0
    return max(0, min(spec["last_frame"], f))


def scene_at(spec: dict, frame: int) -> dict:
    f = clamp_frame(spec, frame)
    for sc in spec["scenes"]:
        if sc["from"] <= f <= sc["to"]:
            return sc
    raise AssertionError(f"帧 {f} 不在任何镜头区间内（区间未覆盖满 0..{spec['last_frame']}）")


def scene_index(spec: dict, frame: int) -> int:
    return spec["scenes"].index(scene_at(spec, frame))


def beats_shown(spec: dict, frame: int) -> int:
    f = clamp_frame(spec, frame)
    return sum(1 for b in scene_at(spec, f)["beats"] if b <= f)


def seconds_at(spec: dict, frame: int) -> float:
    return clamp_frame(spec, frame) / spec["fps"]


def progress_at(spec: dict, frame: int) -> float:
    return clamp_frame(spec, frame) / spec["total_frames"]


def scene_progress(spec: dict, frame: int) -> float:
    f = clamp_frame(spec, frame)
    sc = scene_at(spec, f)
    return (f - sc["from"]) / (sc["to"] - sc["from"])


# ── 曲线与统计 ──────────────────────────────────────────────────────────
def _last_idx(series: dict) -> int:
    return max(len(v["meas"]) for v in series.values()) - 1


def chart_expect(spec: dict, frame: int, series: dict) -> dict | None:
    f = clamp_frame(spec, frame)
    sc = scene_at(spec, f)
    if sc["id"] != spec["chart_scene"]:
        return None
    reveal = (f - sc["from"]) / (sc["to"] - sc["from"])
    last = _last_idx(series)
    pos = reveal * last
    i0 = int(math.floor(pos))
    i1 = min(last, i0 + 1)
    t = pos - i0
    vals = {}
    for k, v in series.items():
        arr = v["meas"]
        a, b = arr[min(i0, len(arr) - 1)], arr[min(i1, len(arr) - 1)]
        vals[k] = a if i0 >= len(arr) - 1 else a + (b - a) * t
    return {"reveal": reveal, "pos": pos, "lastIdx": last, "series": vals}


def stats_expect(spec: dict, series: dict) -> dict:
    out = {}
    for k, v in series.items():
        ref, meas = v["ref"][0], v["meas"]
        out[k] = {
            "ref": ref,
            "mean": sum(meas) / len(meas),
            "maxDev": max(abs(m - ref) for m in meas),
            "n": len(meas),
        }
    return out


# ── 状态与读数行 ────────────────────────────────────────────────────────
def expect_state(spec: dict, series: dict, subs: dict, frame: int, lang: str = "zh",
                 speed=1, select: dict | None = None) -> dict:
    f = clamp_frame(spec, frame)
    sc = scene_at(spec, f)
    sel = select or spec["default_select"]
    lang = lang if lang in ("zh", "en") else "zh"
    return {
        "frame": f,
        "sceneId": sc["id"],
        "sceneName": sc["name"],
        "sceneIndex": spec["scenes"].index(sc),
        "sceneTitle": sc["title"],
        "beatsShown": beats_shown(spec, f),
        "beatsTotal": len(sc["beats"]),
        "progress": progress_at(spec, f),
        "sceneProgress": scene_progress(spec, f),
        "seconds": seconds_at(spec, f),
        "lang": lang,
        "sub": subs[sc["id"]][lang],
        "speed": speed,
        "select": {"wind": sel["wind"], "mode": sel["mode"]},
        "activeSeries": f"{sel['wind']}-{sel['mode']}",
        "chart": chart_expect(spec, f, series),
    }


def readout_head(spec: dict, exp: dict) -> str:
    tpl = spec["output_contract"]["readout_template"]
    return tpl.format(
        sceneId=exp["sceneId"], sceneName=exp["sceneName"], frame=exp["frame"],
        last_frame=spec["last_frame"], seconds=exp["seconds"], beatsShown=exp["beatsShown"],
        beatsTotal=exp["beatsTotal"], lang=exp["lang"], wind=exp["select"]["wind"],
        mode=exp["select"]["mode"], speed=exp["speed"], ck="",
    )


def badge_line(spec: dict, exp: dict) -> str:
    return spec["output_contract"]["badge_template"].format(
        sceneId=exp["sceneId"], frame=exp["frame"], last_frame=spec["last_frame"])


def ck_ok(spec: dict, ck: str) -> bool:
    return isinstance(ck, str) and re.match(spec["output_contract"]["ck_pattern"], ck) is not None


def near(a, b, tol: float) -> bool:
    try:
        return abs(float(a) - float(b)) <= tol
    except Exception:
        return False
