// 事件与状态绑定层：加载素材、画布循环、播放倍速、键盘快捷键、PNG 导出、对账接口 window.__vid。
import {
  FPS, DURATION_S, TOTAL_FRAMES, LAST_FRAME, SCENES, LANGS, SPEEDS, WINDS, MODES,
  WIND_LABELS, MODE_LABELS, CHART_SCENE, DEFAULT_SELECT,
  clampFrame, secondsAt, frameAt, sceneAt, stateAt, readoutLine,
} from './timeline.mjs';
import { seriesFrom, chartAt, groupStats } from './data.mjs';
import { drawFrame } from './render.mjs';

const S = {
  frame: 0, lang: 'zh', speed: 1, wind: DEFAULT_SELECT.wind, mode: DEFAULT_SELECT.mode,
  playing: false, playFrom: 0, playStartT: 0, subtitles: {}, series: null, stats: null, st: null,
};

const $ = (id) => document.getElementById(id);
let ctx = null;

function compute(frame) {
  const f = clampFrame(frame);
  const sc = sceneAt(f);
  const chart = sc.id === CHART_SCENE ? chartAt(f, S.series, sc) : null;
  return stateAt(f, {
    lang: S.lang, subtitles: S.subtitles, chart, stats: S.stats,
    speed: S.speed, select: { wind: S.wind, mode: S.mode },
  });
}

function syncDom(st) {
  $('frame').value = String(st.frame);
  $('meta').textContent = readoutLine(st);
  $('sub').textContent = st.sub;
  for (const btn of document.querySelectorAll('.scene-btn')) {
    btn.classList.toggle('on', btn.dataset.scene === st.sceneId);
  }
  for (const b of document.querySelectorAll('.speed-btn')) {
    b.classList.toggle('on', Number(b.dataset.speed) === st.speed);
  }
  for (const b of document.querySelectorAll('.wind-btn')) {
    b.classList.toggle('on', b.dataset.wind === st.select.wind);
  }
  for (const b of document.querySelectorAll('.mode-btn')) {
    b.classList.toggle('on', b.dataset.mode === st.select.mode);
  }
  $('lang-zh').classList.toggle('on', st.lang === 'zh');
  $('lang-en').classList.toggle('on', st.lang === 'en');
  document.body.dataset.playing = S.playing ? '1' : '0';
  $('play').classList.toggle('on', S.playing);
}

function paint() {
  const st = compute(S.frame);
  S.st = st;
  drawFrame(ctx, st, {
    series: S.series, stats: S.stats, windLabels: WIND_LABELS, modeLabels: MODE_LABELS,
    beats: SCENES[st.sceneIndex].beats,
  });
  syncDom(st);
  return st;
}

function setFrame(f) {
  S.frame = clampFrame(f);
  return paint();
}

function setLang(lang) {
  S.lang = LANGS.includes(lang) ? lang : 'zh';
  return paint();
}

function setSpeed(speed) {
  const s = Number(speed);
  if (SPEEDS.includes(s)) S.speed = s;
  return paint();
}

function setSelect(wind, mode) {
  if (WINDS.includes(wind)) S.wind = wind;
  if (MODES.includes(mode)) S.mode = mode;
  return paint();
}

function tick() {
  if (!S.playing) return;
  const elapsed = (performance.now() - S.playStartT) / 1000;
  S.frame = clampFrame(S.playFrom + Math.round(elapsed * FPS * S.speed));
  paint();
  if (S.frame >= LAST_FRAME) {
    S.playing = false;
    syncDom(S.st);
    return;
  }
  requestAnimationFrame(tick);
}

function play() {
  if (S.playing) return;
  if (S.frame >= LAST_FRAME) S.frame = 0;
  S.playing = true;
  S.playFrom = S.frame;
  S.playStartT = performance.now();
  requestAnimationFrame(tick);
  syncDom(S.st);
}

function pause() {
  S.playing = false;
  if (S.st) syncDom(S.st);
}

function exportPng() {
  const name = `AOYU_D1_${String(S.frame).padStart(4, '0')}.png`;
  const url = ctx.canvas.toDataURL('image/png');
  const dl = $('download');
  dl.href = url;
  dl.download = name;
  dl.textContent = name;
  return { name, chars: url.length };
}

// 全片逐帧指纹（1800 条），与 getState().ck 同源同口径。
function fingerprints() {
  const out = [];
  for (let f = 0; f < TOTAL_FRAMES; f += 1) out.push(compute(f).ck);
  return out;
}

function bind() {
  $('frame').addEventListener('input', (e) => setFrame(Number(e.target.value)));
  $('play').addEventListener('click', () => play());
  $('pause').addEventListener('click', () => pause());
  $('export').addEventListener('click', () => exportPng());
  $('lang-zh').addEventListener('click', () => setLang('zh'));
  $('lang-en').addEventListener('click', () => setLang('en'));
  for (const b of document.querySelectorAll('.speed-btn')) {
    b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  }
  for (const b of document.querySelectorAll('.wind-btn')) {
    b.addEventListener('click', () => setSelect(b.dataset.wind, S.mode));
  }
  for (const b of document.querySelectorAll('.mode-btn')) {
    b.addEventListener('click', () => setSelect(S.wind, b.dataset.mode));
  }
  for (const b of document.querySelectorAll('.scene-btn')) {
    b.addEventListener('click', () => setFrame(SCENES.find((s) => s.id === b.dataset.scene).from));
  }
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === ' ') {
      e.preventDefault();
      if (S.playing) pause(); else play();
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      setFrame(S.frame + (e.shiftKey ? 10 : 1));
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      setFrame(S.frame - (e.shiftKey ? 10 : 1));
    } else if (k >= '1' && k <= '9') {
      setFrame(SCENES[Number(k) - 1].from);
    } else if (k === 'l' || k === 'L') {
      setLang(S.lang === 'zh' ? 'en' : 'zh');
    } else if (k === 'e' || k === 'E') {
      exportPng();
    }
  });
}

async function boot() {
  ctx = $('stage').getContext('2d');
  const [csvRes, subRes] = await Promise.all([
    fetch('../inputs/飞行数据.csv'),
    fetch('../inputs/字幕_zh_en.json'),
  ]);
  S.series = seriesFrom(await csvRes.text());
  S.stats = groupStats(S.series);
  S.subtitles = await subRes.json();
  bind();
  paint();
  window.__vid.doc = {
    fps: FPS, durationS: DURATION_S, totalFrames: TOTAL_FRAMES, lastFrame: LAST_FRAME,
    scenes: SCENES.map((s) => ({ id: s.id, name: s.name, from: s.from, to: s.to, beats: s.beats })),
    speeds: SPEEDS, winds: WINDS, modes: MODES,
  };
  window.__vid.ready = true;
}

window.__vid = {
  ready: false,
  frameAt,
  secondsAt,
  setFrame: (f) => setFrame(f),
  getState: () => compute(S.frame),
  setLang: (l) => setLang(l),
  setSpeed: (s) => setSpeed(s),
  setSelect: (w, m) => setSelect(w, m),
  play,
  pause,
  isPlaying: () => S.playing,
  fingerprints,
  exportPng,
};

boot();
