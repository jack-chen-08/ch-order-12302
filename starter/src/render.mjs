// TODO: 逐帧绘制（九镜各自画法 / 分拍逐件淡入 18 帧 / 字幕条夜空蓝 / 进度条 / 右上角标）。
//       不要掺随机数、不要读系统时钟（同帧两次截图必须逐字节相同）。
export const SUB_BAR = { x: 40, y: 618, w: 1200, h: 66 };
export const ACCENT = '#5FE3C0';
export const SERIES_COLORS = {};

export function beatA(st, n, env) { return 0; }
export function drawFrame(ctx, st, env) { /* noop */ }
