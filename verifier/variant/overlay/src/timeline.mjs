// variant · 另一套正确实现（等价位）：线性扫描取镜 + filter 计分拍 + JSON 载荷指纹。
// 口径与 task/TASK.md 相同，写法与 solution/src/timeline.mjs 不同（不用二分、不用字符串拼接）。

export const FPS = 30;
export const DURATION_S = 60;
export const TOTAL_FRAMES = DURATION_S * FPS;
export const LAST_FRAME = TOTAL_FRAMES - 1;
export const CANVAS = { w: 1280, h: 720 };
export const CHART_SCENE = 'S4';

export const LANGS = ['zh', 'en'];
export const SPEEDS = [0.5, 1, 2];
export const WINDS = ['W1', 'W2', 'W3', 'W4'];
export const MODES = ['C', 'S'];
export const WIND_LABELS = { W1: '静风 0 m/s', W2: '和风 4 m/s', W3: '劲风 7 m/s', W4: '强风 10 m/s' };
export const MODE_LABELS = { C: '巡航', S: '运动' };
export const DEFAULT_SELECT = { wind: 'W1', mode: 'C' };
export const DEFAULT_SPEED = 1;

// 镜表用紧凑行写，再映射成对象（写法不同、数据相同）。
const SCENE_ROWS = [
  ['S1', '开场', 0, 179, '翱宇 D1', [30, 120]],
  ['S2', '四轴机臂', 180, 419, '四轴机臂，一握起飞', [200, 300, 380]],
  ['S3', '折叠收纳', 420, 659, '折叠收纳，口袋尺寸', [440, 560, 620]],
  ['S4', '续航曲线', 660, 1019, '四档风速的续航曲线', [700, 840, 960]],
  ['S5', '四档风速', 1020, 1319, '四档风速的续航均值', [1060, 1180, 1280]],
  ['S6', '三项指标', 1320, 1499, '三项硬指标', [1350, 1420, 1470]],
  ['S7', '图传避障', 1500, 1639, '图传与避障', [1520, 1600]],
  ['S8', '认证清单', 1640, 1739, '认证与交付清单', [1660, 1710]],
  ['S9', '收尾', 1740, 1799, '翱宇 D1 · 见到更远的风景', [1760]],
];

export const SCENES = SCENE_ROWS.map(([id, name, from, to, title, beats]) => ({ id, name, from, to, title, beats }));

export function clampFrame(frame) {
  const x = Number(frame);
  if (!Number.isFinite(x)) return 0;
  const n = Math.floor(x);
  const lo = n < 0 ? 0 : n;
  return lo > LAST_FRAME ? LAST_FRAME : lo;
}

export function frameAt(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s)) return 0;
  return clampFrame(Math.round(s * FPS));
}

export function secondsAt(frame) {
  return clampFrame(frame) / FPS;
}

// 线性扫描（镜数只有 9 个，不折腾二分）。
export function sceneIndexAt(frame) {
  const f = clampFrame(frame);
  let idx = 0;
  for (let i = 0; i < SCENES.length; i += 1) {
    if (SCENES[i].from <= f) idx = i;
  }
  return idx;
}

export function sceneAt(frame) {
  return SCENES[sceneIndexAt(frame)];
}

export function sceneFirstFrame(sceneId) {
  const hit = SCENES.find((s) => s.id === sceneId);
  if (!hit) throw new Error(`未知镜号：${sceneId}`);
  return hit.from;
}

export function beatsTotal(sceneIndex) {
  return SCENES[sceneIndex].beats.length;
}

export function beatsShown(frame, sceneIndex = sceneIndexAt(frame)) {
  return SCENES[sceneIndex].beats.filter((b) => frame >= b).length;
}

export function beatAlpha(frame, beatFrame, fadeFrames = 18) {
  return Math.max(0, Math.min(1, (frame - beatFrame) / fadeFrames));
}

export function progress(frame) {
  return clampFrame(frame) / TOTAL_FRAMES;
}

export function sceneProgress(frame, sceneIndex = sceneIndexAt(frame)) {
  const sc = SCENES[sceneIndex];
  const span = sc.to - sc.from;
  if (span <= 0) return 1;
  const v = (clampFrame(frame) - sc.from) / span;
  return Math.max(0, Math.min(1, v));
}

export function seriesKey(wind, mode) {
  return `${wind}-${mode}`;
}

export function speedLabel(speed) {
  return `${speed}x`;
}

export function fnv1a(text) {
  const s = String(text);
  let h = 0x811c9dc5;
  let i = 0;
  while (i < s.length) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    i += 1;
  }
  return h.toString(16).padStart(8, '0');
}

// 载荷用 JSON 序列化（键位与写法不同，性质相同：帧号+镜+分拍+语言+字幕+倍速+档位+曲线+统计）。
export function ckOf(state) {
  const chart = state.chart
    ? {
      r: state.chart.reveal.toFixed(4),
      s: Object.keys(state.chart.series).sort().map((k) => [k, state.chart.series[k].toFixed(3)]),
    }
    : null;
  const stats = state.stats
    ? Object.keys(state.stats).sort().map((k) => [k, state.stats[k].mean.toFixed(2), state.stats[k].maxDev.toFixed(2)])
    : null;
  return fnv1a(JSON.stringify({
    f: state.frame,
    q: state.sceneId,
    b: state.beatsShown,
    l: state.lang,
    t: state.sub,
    s: state.speed,
    w: state.select.wind,
    m: state.select.mode,
    a: state.activeSeries,
    c: chart,
    o: stats,
  }));
}

export function stateAt(frame, opts = {}) {
  const f = clampFrame(frame);
  const lang = LANGS.includes(opts.lang) ? opts.lang : 'zh';
  const sp = Number(opts.speed);
  const speed = SPEEDS.includes(sp) ? sp : DEFAULT_SPEED;
  const sel = opts.select || {};
  const wind = WINDS.includes(sel.wind) ? sel.wind : DEFAULT_SELECT.wind;
  const mode = MODES.includes(sel.mode) ? sel.mode : DEFAULT_SELECT.mode;
  const si = sceneIndexAt(f);
  const sc = SCENES[si];
  const row = (opts.subtitles || {})[sc.id] || {};
  const state = {
    frame: f,
    sceneIndex: si,
    sceneId: sc.id,
    sceneName: sc.name,
    sceneTitle: sc.title,
    beatsShown: beatsShown(f, si),
    beatsTotal: beatsTotal(si),
    progress: progress(f),
    sceneProgress: sceneProgress(f, si),
    seconds: secondsAt(f),
    lang,
    sub: lang === 'en' ? (row.en || '') : (row.zh || ''),
    speed,
    select: { wind, mode },
    activeSeries: seriesKey(wind, mode),
    chart: opts.chart || null,
    stats: opts.stats || null,
  };
  state.ck = ckOf(state);
  return state;
}

export function readoutLine(state) {
  const parts = [
    `${state.sceneId} ${state.sceneName}`,
    `帧 ${state.frame}/${LAST_FRAME}`,
    `${state.seconds.toFixed(2)}s`,
    `分拍 ${state.beatsShown}/${state.beatsTotal}`,
    `字幕 ${state.lang}`,
    `风速 ${state.select.wind}`,
    `模式 ${state.select.mode}`,
    speedLabel(state.speed),
    `ck=${state.ck}`,
  ];
  return parts.join(' · ');
}

export function badgeLine(state) {
  return `${state.sceneId} ${String(state.frame).padStart(4, '0')}/${LAST_FRAME}`;
}
