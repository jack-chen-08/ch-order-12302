// 参考成品自测（node --test tests/）：时间轴口径、数据插值、状态与指纹、素材不可硬编码。
// 运行：cd solution && node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = path.resolve(ROOT, '..');
const read = (p) => fs.readFileSync(path.join(PKG, p), 'utf8');

import {
  FPS, DURATION_S, TOTAL_FRAMES, LAST_FRAME, CANVAS, CHART_SCENE, LANGS, SPEEDS, WINDS, MODES,
  SCENES, DEFAULT_SELECT, DEFAULT_SPEED,
  clampFrame, frameAt, secondsAt, sceneIndexAt, sceneAt, sceneFirstFrame, beatsTotal, beatsShown,
  beatAlpha, progress, sceneProgress, seriesKey, speedLabel, fnv1a, ckOf, stateAt, readoutLine,
  badgeLine,
} from '../src/timeline.mjs';
import {
  CSV_COLS, parseCsv, seriesFrom, seriesKeys, chartAt, groupStats, lerp,
} from '../src/data.mjs';

const CSV = read('inputs/飞行数据.csv');
const SUBS = JSON.parse(read('inputs/字幕_zh_en.json'));
const SERIES = seriesFrom(CSV);
const STATS = groupStats(SERIES);
const CHART = (frame) => chartAt(frame, SERIES, sceneAt(frame));
const full = (frame, extra = {}) => stateAt(frame, {
  subtitles: SUBS, series: SERIES, stats: STATS, chart: CHART(frame), ...extra,
});

test('T01 成片规格常量：30fps × 60s = 1800 帧，0..1799，1280×720', () => {
  assert.equal(FPS, 30);
  assert.equal(DURATION_S, 60);
  assert.equal(TOTAL_FRAMES, 1800);
  assert.equal(LAST_FRAME, 1799);
  assert.deepEqual(CANVAS, { w: 1280, h: 720 });
  assert.equal(CHART_SCENE, 'S4');
  assert.deepEqual(SPEEDS, [0.5, 1, 2]);
  assert.deepEqual(LANGS, ['zh', 'en']);
  assert.deepEqual(WINDS, ['W1', 'W2', 'W3', 'W4']);
  assert.deepEqual(MODES, ['C', 'S']);
  assert.deepEqual(DEFAULT_SELECT, { wind: 'W1', mode: 'C' });
  assert.equal(DEFAULT_SPEED, 1);
});

test('T02 九镜闭区间无缝，并集恰为 0..1799，镜数 9 且 id 有序', () => {
  assert.equal(SCENES.length, 9);
  assert.equal(SCENES[0].from, 0);
  assert.equal(SCENES[8].to, LAST_FRAME);
  SCENES.forEach((s, i) => {
    assert.equal(s.id, `S${i + 1}`);
    assert.ok(s.to > s.from, `${s.id} 必须至少两帧`);
    if (i > 0) assert.equal(s.from, SCENES[i - 1].to + 1, `${s.id} 与前镜必须首尾相接`);
  });
  for (let f = 0; f < TOTAL_FRAMES; f += 1) {
    const si = sceneIndexAt(f);
    assert.ok(f >= SCENES[si].from && f <= SCENES[si].to, `帧 ${f} 落镜错误`);
  }
  assert.equal(sceneIndexAt(0), 0);
  assert.equal(sceneIndexAt(179), 0);
  assert.equal(sceneIndexAt(180), 1);
  assert.equal(sceneIndexAt(1019), 3);
  assert.equal(sceneIndexAt(1020), 4);
  assert.equal(sceneIndexAt(1799), 8);
});

test('T03 各镜分拍起始帧合法（from < beat <= to）且合计 22 个分拍', () => {
  let total = 0;
  for (const s of SCENES) {
    assert.ok(s.beats.length >= 1, `${s.id} 至少一个分拍`);
    let prev = s.from;
    for (const b of s.beats) {
      assert.ok(Number.isInteger(b), `${s.id} 分拍帧号须为整数`);
      assert.ok(b > prev && b <= s.to, `${s.id} 分拍 ${b} 越界`);
      prev = b;
    }
    total += s.beats.length;
  }
  assert.equal(total, 22);
  assert.equal(beatsTotal(0), 2);
  assert.equal(beatsTotal(3), 3);
  assert.equal(beatsTotal(8), 1);
});

test('T04 clampFrame 边界与非法输入', () => {
  assert.equal(clampFrame(-5), 0);
  assert.equal(clampFrame(0), 0);
  assert.equal(clampFrame(1799), 1799);
  assert.equal(clampFrame(9999), 1799);
  assert.equal(clampFrame(900.9), 900);
  assert.equal(clampFrame(NaN), 0);
  assert.equal(clampFrame('abc'), 0);
});

test('T05 frameAt / secondsAt 互逆且取整口径明确', () => {
  assert.equal(secondsAt(0), 0);
  assert.equal(secondsAt(900), 30);
  assert.equal(secondsAt(1799), 1799 / 30);
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(0.9), 27);
  assert.equal(frameAt(16), 480);
  assert.equal(frameAt(60), 1799); // 末尾夹到末帧
  for (const f of [0, 1, 37, 450, 900, 1234, 1799]) {
    assert.ok(Math.abs(frameAt(secondsAt(f)) - f) <= 1, `帧 ${f} 往返误差过大`);
  }
});

test('T06 镜首帧定位 sceneFirstFrame', () => {
  assert.equal(sceneFirstFrame('S1'), 0);
  assert.equal(sceneFirstFrame('S4'), 660);
  assert.equal(sceneFirstFrame('S9'), 1740);
  assert.equal(sceneAt(900).id, 'S4');
  assert.equal(sceneAt(900).name, '续航曲线');
  assert.equal(sceneAt(900).title, '四档风速的续航曲线');
});

test('T07 分拍计数口径：起始帧 <= 当前帧计数，镜首恒为 0', () => {
  for (const s of SCENES) assert.equal(beatsShown(s.from), 0, `${s.id} 镜首应为 0`);
  assert.equal(beatsShown(0), 0);
  assert.equal(beatsShown(29), 0);
  assert.equal(beatsShown(30), 1);
  assert.equal(beatsShown(119), 1);
  assert.equal(beatsShown(120), 2);
  assert.equal(beatsShown(179), 2);
  assert.equal(beatsShown(662), 0); // S4 镜首附近
  assert.equal(beatsShown(700), 1);
  assert.equal(beatsShown(840), 2);
  assert.equal(beatsShown(900), 2);
  assert.equal(beatsShown(960), 3);
  assert.equal(beatsShown(1019), 3);
  assert.equal(beatsShown(1760), 1);
  assert.equal(beatsShown(1799), 1);
});

test('T08 分拍淡入：0 帧前为 0，+9 帧为 0.5，+18 帧起为 1', () => {
  assert.equal(beatAlpha(699, 700), 0);
  assert.equal(beatAlpha(700, 700), 0);
  assert.ok(Math.abs(beatAlpha(709, 700) - 0.5) < 1e-9);
  assert.equal(beatAlpha(718, 700), 1);
  assert.equal(beatAlpha(1100, 700), 1);
});

test('T09 全片进度 = 帧号 / 1800（帧 900 恰为 0.5）', () => {
  assert.equal(progress(0), 0);
  assert.equal(progress(900), 0.5);
  assert.equal(progress(1799), 1799 / 1800);
  assert.ok(Math.abs(progress(450) - 0.25) < 1e-12);
});

test('T10 镜内进度：首帧 0、末帧 1、夹紧', () => {
  assert.equal(sceneProgress(660), 0);
  assert.equal(sceneProgress(1019), 1);
  assert.ok(Math.abs(sceneProgress(839.5) - 179 / 359) < 1e-9); // clampFrame 向下取整
  assert.equal(sceneProgress(0, 0), 0);
  assert.equal(sceneProgress(179, 0), 1);
  assert.equal(sceneProgress(900, 3), 240 / 359);
});

test('T11 parseCsv：缺列必须抛错，注释行与空行跳过', () => {
  assert.throws(() => parseCsv('风速档,模式\nW1,C,0,46.0'), /缺列/);
  const p = parseCsv(CSV);
  assert.deepEqual(p.cols, Object.values(CSV_COLS));
  assert.equal(p.rows.length, 40);
  assert.deepEqual(p.rows[0], { wind: 'W1', mode: 'C', idx: 0, ref: 46, meas: 46 });
  const rows = parseCsv('风速档,模式,采样点,标称续航,实测续航\n\nW1,C,0,46.0,45.0\n# 注释\n').rows;
  assert.equal(rows.length, 1);
});

test('T12 seriesFrom：8 条曲线 × 5 点，键为 风速-模式，采样点连续', () => {
  const keys = seriesKeys(SERIES);
  assert.deepEqual(keys, ['W1-C', 'W1-S', 'W2-C', 'W2-S', 'W3-C', 'W3-S', 'W4-C', 'W4-S']);
  for (const k of keys) {
    assert.equal(SERIES[k].meas.length, 5, `${k} 应有 5 个采样点`);
    assert.equal(SERIES[k].ref.length, 5, `${k} 应有 5 个标称点`);
    for (let i = 1; i < 5; i += 1) {
      assert.ok(SERIES[k].meas[i] <= SERIES[k].meas[i - 1] + 1e-12, `${k} 载荷越大续航不应上升`);
      assert.ok(Math.abs(SERIES[k].ref[i] - SERIES[k].ref[0]) < 1e-9, `${k} 标称应逐行一致`);
    }
    assert.ok(SERIES[k].meas.every((v) => v > 0 && v < 60));
  }
  assert.throws(() => seriesFrom('风速档,模式,采样点,标称续航,实测续航\nW1,C,0,46.0,45.0\nW1,C,2,46.0,44.0\n'), /采样点/);
  assert.throws(() => seriesFrom('风速档,模式,采样点,标称续航,实测续航\nW1,C,0,46.0,45.0\n'), /不足/);
});

test('T13 chartAt：仅 S4 非空，首帧可见全部首点，末帧为末点', () => {
  assert.equal(chartAt(659, SERIES, sceneAt(659)), null);
  assert.equal(chartAt(660, SERIES, sceneAt(659)), null);
  assert.equal(chartAt(1020, SERIES, sceneAt(1020)), null);
  const c0 = chartAt(660, SERIES, sceneAt(660));
  assert.equal(c0.reveal, 0);
  assert.equal(c0.pos, 0);
  assert.equal(c0.lastIdx, 4);
  assert.equal(c0.series['W1-C'], 46.0);
  assert.equal(c0.series['W4-S'], 29.9);
  assert.equal(Object.keys(c0.series).length, 8);
  const c1 = chartAt(1019, SERIES, sceneAt(1019));
  assert.equal(c1.reveal, 1);
  assert.equal(c1.pos, 4);
  assert.equal(c1.series['W1-C'], 34.9);
  assert.equal(c1.series['W4-S'], 18.6);
});

test('T14 chartAt：线性插值（S4 中点落在采样点 2 与 3 之间）', () => {
  const c = chartAt(840, SERIES, sceneAt(840));
  assert.ok(Math.abs(c.reveal - 180 / 359) < 1e-12);
  assert.ok(Math.abs(c.pos - (180 / 359) * 4) < 1e-12);
  const pos = (180 / 359) * 4;
  const t = pos - 2;
  assert.ok(Math.abs(c.series['W1-C'] - lerp(41.8, 38.6, t)) < 1e-9);
  assert.ok(Math.abs(c.series['W2-S'] - lerp(34.2, 31.0, t)) < 1e-9);
  for (const k of seriesKeys(SERIES)) {
    const arr = SERIES[k].meas;
    assert.ok(c.series[k] <= arr[2] + 1e-9 && c.series[k] >= arr[3] - 1e-9, `${k} 插值越界`);
  }
});

test('T15 groupStats：8 组均值与对 46.0 标称的最大绝对偏差', () => {
  assert.equal(Object.keys(STATS).length, 8);
  const a = STATS['W1-C'];
  assert.equal(a.n, 5);
  assert.equal(a.ref, 46.0);
  assert.ok(Math.abs(a.mean - 41.1) < 1e-9);
  assert.ok(Math.abs(a.maxDev - 11.1) < 1e-9);
  const b = STATS['W4-S'];
  assert.ok(Math.abs(b.mean - 24.74) < 1e-9);
  assert.ok(Math.abs(b.maxDev - 27.4) < 1e-9);
  for (const k of seriesKeys(SERIES)) {
    const s = STATS[k];
    assert.ok(Math.abs(s.mean - SERIES[k].meas.reduce((x, y) => x + y, 0) / 5) < 1e-9);
    assert.ok(Math.abs(s.maxDev - Math.max(...SERIES[k].meas.map((v) => Math.abs(46.0 - v)))) < 1e-9);
  }
});

test('T16 stateAt 默认值：zh / 1x / W1-C / chart 仅 S4 非空', () => {
  const s0 = stateAt(0, { subtitles: SUBS, series: SERIES, stats: STATS });
  assert.equal(s0.frame, 0);
  assert.equal(s0.sceneId, 'S1');
  assert.equal(s0.lang, 'zh');
  assert.equal(s0.speed, 1);
  assert.deepEqual(s0.select, { wind: 'W1', mode: 'C' });
  assert.equal(s0.activeSeries, 'W1-C');
  assert.equal(s0.chart, null);
  assert.equal(s0.beatsShown, 0);
  assert.equal(s0.beatsTotal, 2);
  assert.equal(s0.sub, SUBS.S1.zh);
  assert.equal(s0.ck.length, 8);
  const s900 = full(900);
  assert.equal(s900.chart.pos, (240 / 359) * 4);
  assert.equal(s900.beatsShown, 2);
  assert.equal(s900.beatsTotal, 3);
});

test('T17 读数行格式（含 ck，倍速写法 0.5x / 1x / 2x）', () => {
  const s = full(900);
  const line = readoutLine(s);
  assert.ok(line.startsWith('S4 续航曲线 · 帧 900/1799 · 30.00s · 分拍 2/3 · 字幕 zh · 风速 W1 · 模式 C · 1x · ck='), line);
  assert.ok(/^[0-9a-f]{8}$/.test(line.split('ck=')[1]));
  assert.equal(line.split(' · ').length, 9);
  assert.equal(speedLabel(0.5), '0.5x');
  assert.equal(speedLabel(1), '1x');
  assert.equal(speedLabel(2), '2x');
  const s2 = full(900, { speed: 2 });
  assert.ok(readoutLine(s2).includes('· 2x ·'));
});

test('T18 角标：四位补零帧号', () => {
  assert.equal(badgeLine(full(0)), 'S1 0000/1799');
  assert.equal(badgeLine(full(9)), 'S1 0009/1799');
  assert.equal(badgeLine(full(900)), 'S4 0900/1799');
  assert.equal(badgeLine(full(1799)), 'S9 1799/1799');
});

test('T19 指纹：8 位小写十六进制，同帧同值，相邻帧不同', () => {
  assert.ok(/^[0-9a-f]{8}$/.test(fnv1a('')));
  assert.equal(fnv1a('abc'), fnv1a('abc'));
  assert.equal(fnv1a(''), '811c9dc5');
  let prev = null;
  for (let f = 640; f < 700; f += 1) {
    const ck = full(f).ck;
    assert.ok(/^[0-9a-f]{8}$/.test(ck));
    if (prev) assert.notEqual(ck, prev, `帧 ${f} 与上一帧撞指纹`);
    prev = ck;
  }
  assert.equal(full(900).ck, full(900).ck);
});

test('T20 全片 1800 帧指纹两两不同', () => {
  const seen = new Set();
  for (let f = 0; f < TOTAL_FRAMES; f += 1) {
    const ck = full(f).ck;
    assert.ok(/^[0-9a-f]{8}$/.test(ck));
    assert.ok(!seen.has(ck), `帧 ${f} 指纹重复：${ck}`);
    seen.add(ck);
  }
  assert.equal(seen.size, TOTAL_FRAMES);
});

test('T21 切语言只改 lang/sub，其余字段不变；英文为纯 ASCII', () => {
  const zh = full(1500);
  const en = full(1500, { lang: 'en' });
  assert.equal(en.lang, 'en');
  assert.equal(en.sub, SUBS.S7.en);
  assert.notEqual(en.sub, zh.sub);
  assert.equal(zh.frame, en.frame);
  assert.equal(zh.progress, en.progress);
  assert.equal(zh.beatsShown, en.beatsShown);
  assert.notEqual(zh.ck, en.ck);
  for (const s of SCENES) {
    const enSub = SUBS[s.id].en;
    assert.ok(typeof enSub === 'string' && enSub.length > 0, `${s.id} 缺英文`);
    assert.ok(/^[\x20-\x7e]+$/.test(enSub), `${s.id} 英文含非 ASCII 字符`);
    assert.ok(SUBS[s.id].zh.length > 0, `${s.id} 缺中文`);
  }
});

test('T22 档位：切风速/模式改 activeSeries 与 ck，曲线数据不变', () => {
  const base = full(900);
  const w3s = full(900, { select: { wind: 'W3', mode: 'S' } });
  assert.equal(w3s.activeSeries, 'W3-S');
  assert.notEqual(w3s.ck, base.ck);
  assert.deepEqual(w3s.chart.series, base.chart.series);
  assert.ok(readoutLine(w3s).includes('风速 W3 · 模式 S'));
  assert.equal(seriesKey('W4', 'C'), 'W4-C');
});

test('T23 倍速：0.5/1/2 三档写入状态并进 ck；非法值回落 1x', () => {
  const cks = [0.5, 1, 2].map((sp) => full(900, { speed: sp }).ck);
  assert.equal(new Set(cks).size, 3);
  assert.equal(full(900, { speed: 3 }).speed, 1);
  assert.equal(full(900, { speed: 0 }).speed, 1);
  assert.equal(full(900, { speed: 'x' }).speed, 1);
});

test('T24 非法输入一律回落默认，不抛异常', () => {
  const s = stateAt(9999, { lang: 'fr', speed: 3, select: { wind: 'W9', mode: 'X' }, subtitles: SUBS });
  assert.equal(s.frame, 1799);
  assert.equal(s.lang, 'zh');
  assert.equal(s.speed, 1);
  assert.equal(s.activeSeries, 'W1-C');
  assert.equal(stateAt(-3, {}).frame, 0);
  assert.equal(stateAt(0, {}).ck.length, 8);
});

test('T25 状态幂等：同一帧两次计算完全一致（便于逐帧复现）', () => {
  for (const f of [0, 1, 450, 700, 900, 1019, 1319, 1799]) {
    assert.deepEqual(JSON.parse(JSON.stringify(full(f))), JSON.parse(JSON.stringify(full(f))));
  }
});

test('T26 源码卫生：禁止 Math.random / Date.now / performance.now 参与画面', () => {
  const files = ['index.html', ...fs.readdirSync(path.join(ROOT, 'src')).map((f) => `src/${f}`)];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!src.includes('Math.random'), `${rel} 含 Math.random`);
    assert.ok(!src.includes('Date.now'), `${rel} 含 Date.now`);
    if (rel !== 'src/app.mjs') assert.ok(!src.includes('performance.now'), `${rel} 含 performance.now`);
  }
});

test('T27 源码卫生：无任何外部资源（CDN / 远程字体 / 远程图片 / http 引用）', () => {
  const files = ['index.html', ...fs.readdirSync(path.join(ROOT, 'src')).map((f) => `src/${f}`)];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/https?:\/\//.test(src), `${rel} 含远程地址`);
    assert.ok(!/@import/.test(src), `${rel} 含 CSS @import`);
    assert.ok(!/<link[^>]+href=["'](?!data:)/.test(src), `${rel} 含 link 外链`);
    assert.ok(!/<img/.test(src), `${rel} 含 img 标签`);
    assert.ok(!/url\(/.test(src), `${rel} 含 CSS url()`);
  }
});

test('T28 源码卫生：CSV 数值不得硬编码进实现', () => {
  const files = ['index.html', ...fs.readdirSync(path.join(ROOT, 'src')).map((f) => `src/${f}`)];
  const forbidden = ['41.8', '36.8', '31.9', '23.8', '18.6', '24.74', '41.1'];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const num of forbidden) {
      assert.ok(!src.includes(num), `${rel} 硬编码了 CSV 数值 ${num}`);
    }
  }
});

test('T29 素材自洽：字幕 9 镜齐全、数据 8 组齐全、SVG 线框写的是 1800 帧', () => {
  assert.deepEqual(Object.keys(SUBS).sort(), SCENES.map((s) => s.id).sort());
  assert.equal(Object.keys(SERIES).length, 8);
  const svg = read('inputs/参考图_分镜线框.svg');
  assert.ok(svg.includes('1800 帧'));
  assert.ok(!svg.includes('1152'));
  assert.ok(!svg.includes('24fps'));
});
