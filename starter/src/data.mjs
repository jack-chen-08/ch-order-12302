// TODO: 解析 inputs/飞行数据.csv（列：风速档,模式,采样点,标称续航,实测续航；采样点须 0..4 连续，
//       缺列 / 非数值 / 行数不足都要抛错）；S4 曲线线性插值；8 组统计（ref / mean / maxDev / n）。
export const CSV_COLS = { wind: '风速档', mode: '模式', idx: '采样点', ref: '标称续航', meas: '实测续航' };
export const REQUIRED_COLS = Object.values(CSV_COLS);

export function lerp(a, b, t) { return 0; }
export function parseCsv(text) { return { head: [], rows: [] }; }
export function seriesFrom(text) { return {}; }
export function seriesKeys(series) { return []; }
export function chartAt(frame, series, scene, chartSceneId) { return null; }
export function groupStats(series) { return {}; }
