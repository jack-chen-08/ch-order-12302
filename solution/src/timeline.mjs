// 翱宇 D1 四轴航拍无人机 · 产品介绍片 —— 时间轴与状态层（纯函数，无 DOM / 无随机）
// 成片规格：30fps × 60s = 1800 帧，9 镜，分辨率 1280×720。
// 画面只由「帧号 + 输入素材」决定：同帧同指纹、相邻帧异指纹。

export const FPS = 30;
export const DURATION_S = 60;
export const TOTAL_FRAMES = FPS * DURATION_S; // 1800
export const LAST_FRAME = TOTAL_FRAMES - 1; // 1799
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

// 九镜区间：闭区间、无缝、并集恰为 0..1799。
// beats = 镜内分拍起始帧（绝对帧号），要求 from < b <= to；分拍按「起始帧 <= 当前帧」计数。
export const SCENES = [
  { id: 'S1', name: '开场', from: 0, to: 179, beats: [30, 120], title: '翱宇 D1' },
  { id: 'S2', name: '四轴机臂', from: 180, to: 419, beats: [200, 300, 380], title: '四轴机臂，一握起飞' },
  { id: 'S3', name: '折叠收纳', from: 420, to: 659, beats: [440, 560, 620], title: '折叠收纳，口袋尺寸' },
  { id: 'S4', name: '续航曲线', from: 660, to: 1019, beats: [700, 840, 960], title: '四档风速的续航曲线' },
  { id: 'S5', name: '四档风速', from: 1020, to: 1319, beats: [1060, 1180, 1280], title: '四档风速的续航均值' },
  { id: 'S6', name: '三项指标', from: 1320, to: 1499, beats: [1350, 1420, 1470], title: '三项硬指标' },
  { id: 'S7', name: '图传避障', from: 1500, to: 1639, beats: [1520, 1600], title: '图传与避障' },
  { id: 'S8', name: '认证清单', from: 1640, to: 1739, beats: [1660, 1710], title: '认证与交付清单' },
  { id: 'S9', name: '收尾', from: 1740, to: 1799, beats: [1760], title: '翱宇 D1 · 见到更远的风景' },
];

export function clampFrame(frame) {
  const n = Math.floor(Number(frame));
  if (!Number.isFinite(n)) return 0;
  return Math.min(LAST_FRAME, Math.max(0, n));
}

export function frameAt(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s)) return 0;
  return clampFrame(Math.round(s * FPS));
}

export function secondsAt(frame) {
  return clampFrame(frame) / FPS;
}

export function sceneIndexAt(frame) {
  const f = clampFrame(frame);
  let lo = 0;
  let hi = SCENES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SCENES[mid].from <= f) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function sceneAt(frame) {
  return SCENES[sceneIndexAt(frame)];
}

export function sceneFirstFrame(sceneId) {
  const s = SCENES.find((x) => x.id === sceneId);
  if (!s) throw new Error(`未知镜号：${sceneId}`);
  return s.from;
}

export function beatsTotal(sceneIndex) {
  return SCENES[sceneIndex].beats.length;
}

// 分拍计数口径：起始帧 <= 当前帧 的分拍个数；镜首帧恒为 0（因为 beats 均 > from）。
export function beatsShown(frame, sceneIndex = sceneIndexAt(frame)) {
  const sc = SCENES[sceneIndex];
  let n = 0;
  for (const b of sc.beats) if (frame >= b) n += 1;
  return n;
}

// 分拍淡入系数：分拍起始帧起 18 帧线性淡入到 1；未到该分拍则为 0。
export function beatAlpha(frame, beatFrame, fadeFrames = 18) {
  const d = frame - beatFrame;
  if (d < 0) return 0;
  if (d >= fadeFrames) return 1;
  return d / fadeFrames;
}

// 全片进度 = 帧号 / 总帧数（帧 900 恰为 0.5），不除以 1799。
export function progress(frame) {
  return clampFrame(frame) / TOTAL_FRAMES;
}

export function sceneProgress(frame, sceneIndex = sceneIndexAt(frame)) {
  const sc = SCENES[sceneIndex];
  const span = sc.to - sc.from;
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (clampFrame(frame) - sc.from) / span));
}

export function seriesKey(wind, mode) {
  return `${wind}-${mode}`;
}

export function speedLabel(speed) {
  return `${speed}x`;
}

// FNV-1a 32 位（只用 Math.imul，跨引擎一致），输出 8 位小写十六进制。
export function fnv1a(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// 指纹载荷：帧号 + 镜号 + 分拍数 + 语言 + 字幕 + 倍速 + 选中档位 + 曲线(8 条) + 统计(8 组)。
// 载荷里带帧号，所以相邻帧指纹必不同；带曲线与统计，所以换数据后指纹跟着变。
export function ckOf(state) {
  const chartPart = state.chart
    ? `${state.chart.reveal.toFixed(4)}|${Object.keys(state.chart.series).sort()
      .map((k) => `${k}:${state.chart.series[k].toFixed(3)}`).join(',')}`
    : 'none';
  const statsPart = state.stats
    ? Object.keys(state.stats).sort()
      .map((k) => `${k}:${state.stats[k].mean.toFixed(2)}/${state.stats[k].maxDev.toFixed(2)}`).join(',')
    : 'none';
  const payload = [
    state.frame, state.sceneId, state.beatsShown, state.lang, state.sub,
    state.speed, state.select.wind, state.select.mode, state.activeSeries,
    chartPart, statsPart,
  ].join('/');
  return fnv1a(payload);
}

// 纯函数：给定帧与输入，算出整帧状态（不含像素）。
export function stateAt(frame, opts = {}) {
  const f = clampFrame(frame);
  const lang = LANGS.includes(opts.lang) ? opts.lang : 'zh';
  const speed = SPEEDS.includes(Number(opts.speed)) ? Number(opts.speed) : DEFAULT_SPEED;
  const sel = opts.select || {};
  const wind = WINDS.includes(sel.wind) ? sel.wind : DEFAULT_SELECT.wind;
  const mode = MODES.includes(sel.mode) ? sel.mode : DEFAULT_SELECT.mode;
  const subtitles = opts.subtitles || {};
  const si = sceneIndexAt(f);
  const sc = SCENES[si];
  const row = subtitles[sc.id] || {};
  const sub = lang === 'en' ? (row.en || '') : (row.zh || '');
  const chart = opts.chart || null;
  const stats = opts.stats || null;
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
    sub,
    speed,
    select: { wind, mode },
    activeSeries: seriesKey(wind, mode),
    chart,
    stats,
  };
  state.ck = ckOf(state);
  return state;
}

export function readoutLine(state) {
  return `${state.sceneId} ${state.sceneName} · 帧 ${state.frame}/${LAST_FRAME} · `
    + `${state.seconds.toFixed(2)}s · 分拍 ${state.beatsShown}/${state.beatsTotal} · `
    + `字幕 ${state.lang} · 风速 ${state.select.wind} · 模式 ${state.select.mode} · `
    + `${speedLabel(state.speed)} · ck=${state.ck}`;
}

// 角标：镜号 + 四位补零帧号。
export function badgeLine(state) {
  return `${state.sceneId} ${String(state.frame).padStart(4, '0')}/${LAST_FRAME}`;
}
