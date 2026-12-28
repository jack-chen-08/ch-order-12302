// 数据层：解析 inputs/飞行数据.csv（四档风速 × 两种模式 = 8 条续航曲线），
// 做分段线性插值（逐帧可复现）与分组统计。纯函数，无随机、无时间。

export const CSV_COLS = {
  wind: '风速档',
  mode: '模式',
  idx: '采样点',
  ref: '标称续航',
  meas: '实测续航',
};

export const REQUIRED_COLS = Object.values(CSV_COLS);

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// 解析 CSV：跳过空行与 # 注释行；缺列直接抛错（不允许静默降级）。
export function parseCsv(text) {
  const lines = String(text).split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length === 0) throw new Error('CSV 为空');
  const header = lines[0].split(',').map((s) => s.trim());
  for (const col of REQUIRED_COLS) {
    if (!header.includes(col)) throw new Error(`缺列：${col}`);
  }
  const at = (name) => header.indexOf(name);
  const rows = lines.slice(1).map((line, n) => {
    const cells = line.split(',').map((s) => s.trim());
    const num = (name) => {
      const v = Number(cells[at(name)]);
      if (!Number.isFinite(v)) throw new Error(`第 ${n + 2} 行 ${name} 不是数值：${cells[at(name)]}`);
      return v;
    };
    return {
      wind: cells[at(CSV_COLS.wind)],
      mode: cells[at(CSV_COLS.mode)],
      idx: num(CSV_COLS.idx),
      ref: num(CSV_COLS.ref),
      meas: num(CSV_COLS.meas),
    };
  });
  if (rows.length === 0) throw new Error('CSV 只有表头，无数据行');
  return { cols: header, rows };
}

// 行 → { "W1-C": { ref: [...], meas: [...] }, ... }，采样点必须从 0 起连续。
export function seriesFrom(text) {
  const { rows } = parseCsv(text);
  const out = {};
  for (const r of rows) {
    const k = `${r.wind}-${r.mode}`;
    if (!out[k]) out[k] = { ref: [], meas: [] };
    const i = r.idx;
    if (i !== out[k].meas.length) {
      throw new Error(`曲线 ${k} 采样点不连续：期望 ${out[k].meas.length}，实得 ${i}`);
    }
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

// 曲线镜（S4）逐帧揭示：reveal 0→1 线性，pos = reveal × (采样点数-1)，按 pos 线性插值。
export function chartAt(frame, series, scene, chartSceneId = 'S4') {
  if (!series || !scene || scene.id !== chartSceneId) return null;
  const span = scene.to - scene.from;
  const reveal = span <= 0 ? 1 : Math.min(1, Math.max(0, (frame - scene.from) / span));
  let last = 0;
  for (const k of Object.keys(series)) last = Math.max(last, series[k].meas.length - 1);
  const pos = reveal * last;
  const i0 = Math.floor(pos);
  const i1 = Math.min(last, i0 + 1);
  const t = pos - i0;
  const values = {};
  for (const k of Object.keys(series)) {
    const arr = series[k].meas;
    const a = arr[Math.min(i0, arr.length - 1)];
    const b = arr[Math.min(i1, arr.length - 1)];
    values[k] = i0 >= arr.length - 1 ? a : lerp(a, b, t);
  }
  return { reveal, pos, lastIdx: last, series: values };
}

// 分组统计：ref = 标称续航（首行），mean = 实测均值，maxDev = 对 ref 的最大绝对偏差。
export function groupStats(series) {
  const out = {};
  for (const k of Object.keys(series)) {
    const { ref, meas } = series[k];
    const n = meas.length;
    const mean = meas.reduce((s, v) => s + v, 0) / n;
    const maxDev = meas.reduce((m, v) => Math.max(m, Math.abs(v - ref[0])), 0);
    out[k] = { ref: ref[0], mean, maxDev, n };
  }
  return out;
}
