// variant · 另一套正确实现（等价位）：Map 建索引 + 逐行累加统计（不用 reduce、不用三元链）。
export const CSV_COLS = {
  wind: '风速档',
  mode: '模式',
  idx: '采样点',
  ref: '标称续航',
  meas: '实测续航',
};
export const REQUIRED_COLS = Object.values(CSV_COLS);

function toNumber(raw, where) {
  const v = Number(raw);
  if (!Number.isFinite(v)) throw new Error(`${where} 不是数值：${raw}`);
  return v;
}

export function lerp(a, b, t) {
  return b === a ? a : a + (b - a) * t;
}

export function parseCsv(text) {
  const kept = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.charAt(0) === '#') continue;
    kept.push(line);
  }
  if (kept.length === 0) throw new Error('CSV 为空');
  const cols = kept[0].split(',').map((s) => s.trim());
  const at = new Map();
  for (const name of REQUIRED_COLS) {
    const i = cols.indexOf(name);
    if (i < 0) throw new Error(`缺列：${name}`);
    at.set(name, i);
  }
  const rows = [];
  for (let n = 1; n < kept.length; n += 1) {
    const cells = kept[n].split(',').map((s) => s.trim());
    const where = (name) => `第 ${n + 1} 行 ${name}`;
    rows.push({
      wind: cells[at.get(CSV_COLS.wind)],
      mode: cells[at.get(CSV_COLS.mode)],
      idx: toNumber(cells[at.get(CSV_COLS.idx)], where(CSV_COLS.idx)),
      ref: toNumber(cells[at.get(CSV_COLS.ref)], where(CSV_COLS.ref)),
      meas: toNumber(cells[at.get(CSV_COLS.meas)], where(CSV_COLS.meas)),
    });
  }
  if (rows.length === 0) throw new Error('CSV 只有表头，无数据行');
  return { cols, rows };
}

export function seriesFrom(text) {
  const { rows } = parseCsv(text);
  const out = {};
  for (const r of rows) {
    const k = `${r.wind}-${r.mode}`;
    if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = { ref: [], meas: [] };
    const got = out[k].meas.length;
    if (r.idx !== got) throw new Error(`曲线 ${k} 采样点不连续：期望 ${got}，实得 ${r.idx}`);
    out[k].ref.push(r.ref);
    out[k].meas.push(r.meas);
  }
  for (const k of Object.keys(out)) {
    if (out[k].meas.length < 2) throw new Error(`曲线 ${k} 采样点不足 2 个`);
  }
  return out;
}

export function seriesKeys(series) {
  return Object.keys(series).sort();
}

export function chartAt(frame, series, scene, chartSceneId = 'S4') {
  if (!series || !scene || scene.id !== chartSceneId) return null;
  const span = scene.to - scene.from;
  const raw = span <= 0 ? 1 : (frame - scene.from) / span;
  const reveal = raw < 0 ? 0 : (raw > 1 ? 1 : raw);
  const keys = Object.keys(series);
  let last = 0;
  for (const k of keys) {
    const m = series[k].meas.length - 1;
    if (m > last) last = m;
  }
  const pos = reveal * last;
  const left = Math.floor(pos);
  const right = Math.min(last, left + 1);
  const frac = pos - left;
  const values = {};
  for (const k of keys) {
    const arr = series[k].meas;
    if (left >= arr.length - 1) {
      values[k] = arr[arr.length - 1];
    } else {
      values[k] = lerp(arr[left], arr[Math.min(right, arr.length - 1)], frac);
    }
  }
  return { reveal, pos, lastIdx: last, series: values };
}

export function groupStats(series) {
  const out = {};
  for (const k of Object.keys(series)) {
    const refArr = series[k].ref;
    const meas = series[k].meas;
    let sum = 0;
    let worst = 0;
    for (let i = 0; i < meas.length; i += 1) {
      sum += meas[i];
      const dev = Math.abs(meas[i] - refArr[0]);
      if (dev > worst) worst = dev;
    }
    out[k] = { ref: refArr[0], mean: sum / meas.length, maxDev: worst, n: meas.length };
  }
  return out;
}
