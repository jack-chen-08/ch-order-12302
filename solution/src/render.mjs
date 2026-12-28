// 绘制层（一）：公共框架 + 画笔工具 + S1–S2。
// 纯函数式绘制：只读 state 与素材，不读时钟、不取随机数；同帧重绘逐像素一致。
// 注意：虚线段一律用 fillRect 手绘，不用 ctx.setLineDash —— Chromium 的虚线抗锯齿像素
// 会随绘制历史变化，会把「同帧重绘一致」打成假红（详见 docs/VERIFIER_REVIEW.md）。

export const SUB_BAR = { x: 40, y: 618, w: 1200, h: 66 };
export const ACCENT = '#5FE3C0';

const TXT = '#EAF2FF';
const DIM = '#8FA6C4';
const ACC2 = '#FFB86B';
const PANEL = '#0D1B2E';
const PANEL_STROKE = '#22405E';

export const SERIES_COLORS = {
  'W1-C': '#7BE0A8', 'W1-S': '#2E9E6B',
  'W2-C': '#A9B6FF', 'W2-S': '#5D6FE0',
  'W3-C': '#FFC078', 'W3-S': '#D07A2C',
  'W4-C': '#FF8FA8', 'W4-S': '#B5435E',
};

const BG = [
  ['#071424', '#0B2A3A'], ['#08131F', '#102C46'], ['#0A1220', '#123A3A'],
  ['#071019', '#0E2438'], ['#0B111C', '#142A3C'], ['#0A1424', '#101E3A'],
  ['#081220', '#103038'], ['#0A1222', '#1A2440'], ['#050D18', '#0A2030'],
];

const FONT = '"Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';
const MONO = '"DejaVu Sans Mono", "Consolas", monospace';
const CHART = { x0: 150, x1: 1150, y0: 560, y1: 230, min: 16, max: 48 };

function font(ctx, size, weight = 600, mono = false) {
  ctx.font = `${weight} ${size}px ${mono ? MONO : FONT}`;
}

function text(ctx, str, x, y, size, color, opt = {}) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opt.alpha === undefined ? 1 : opt.alpha));
  font(ctx, size, opt.weight || 600, !!opt.mono);
  ctx.fillStyle = color;
  ctx.textAlign = opt.align || 'left';
  ctx.textBaseline = opt.baseline || 'alphabetic';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function fade(ctx, a, fn) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  fn();
  ctx.restore();
}

function box(ctx, x, y, w, h, opt = {}) {
  ctx.save();
  if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, opt.r === undefined ? 14 : opt.r);
  ctx.fillStyle = opt.fill || PANEL;
  ctx.fill();
  if (opt.stroke !== false) {
    ctx.lineWidth = opt.lw || 1.5;
    ctx.strokeStyle = opt.stroke || PANEL_STROKE;
    ctx.stroke();
  }
  ctx.restore();
}

function bar(ctx, x, y, w, h, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// 手绘虚线（整数坐标 fillRect），避免 setLineDash 的抗锯齿不确定。
function dashH(ctx, x0, x1, y, color, alpha = 1, dash = 14, gap = 10, th = 2) {
  let x = Math.floor(x0);
  const end = Math.floor(x1);
  fade(ctx, alpha, () => {
    ctx.fillStyle = color;
    while (x < end) {
      const w = Math.min(dash, end - x);
      ctx.fillRect(x, Math.floor(y), w, th);
      x += dash + gap;
    }
  });
}

function bg(ctx, si, frame) {
  const [a, b] = BG[si % BG.length];
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  // 斜向色带：只随帧号平移，纯整数步进
  const off = (frame * 1.5) % 1280;
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.moveTo(off - 200, 0);
  ctx.lineTo(off - 40, 0);
  ctx.lineTo(off + 320, 720);
  ctx.lineTo(off + 160, 720);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 细网格，增加画面层次与颜色数
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.strokeStyle = '#7FB4D8';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1280; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, 720);
    ctx.stroke();
  }
  for (let y = 0; y <= 720; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(1280, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function rotor(ctx, cx, cy, r, angle, alpha = 1) {
  fade(ctx, alpha, () => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#9FD8FF';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(r * 0.72, 0, r * 0.72, r * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate((Math.PI * 2) / 3);
    }
    ctx.beginPath();
    ctx.fillStyle = '#2A4F73';
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

export function beatA(st, n, env) {
  const beats = env.beats || [];
  const b = beats[n];
  if (b === undefined) return 1;
  const d = st.frame - b;
  if (d < 0) return 0;
  return Math.min(1, d / 18);
}

// ---------------- S1 开场 ----------------
function s1(ctx, st, env) {
  const f = st.frame;
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  fade(ctx, a0, () => {
    text(ctx, '翱宇 D1', 96, 300, 104, TXT, { weight: 700 });
    text(ctx, '四轴航拍无人机 · 折叠机身 · 4K 三轴云台', 100, 358, 30, ACCENT);
    bar(ctx, 100, 384, 520, 4, ACC2, 0.9);
  });
  fade(ctx, a1, () => {
    const chips = ['249 g 起飞重量', '四档风速适配', '自撰认证 AO-CERT-0627'];
    chips.forEach((c, i) => {
      const x = 64 + i * 286;
      box(ctx, x, 432, 268, 56, { fill: '#102438', stroke: ACCENT, lw: 1.4 });
      text(ctx, c, x + 18, 468, 21, TXT);
    });
  });
  // 右侧：机臂 + 四旋翼示意图，绕中心缓慢旋转
  const cx = 990;
  const cy = 300;
  const t = (f * 0.012) % (Math.PI * 2);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#2E5B7E';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 4; i += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, 60 + i * 49, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 4; i += 1) {
    const ang = t + (i * Math.PI) / 2 + Math.PI / 4;
    const ex = cx + Math.cos(ang) * 150;
    const ey = cy + Math.sin(ang) * 110;
    ctx.save();
    ctx.strokeStyle = '#BBD8F0';
    ctx.lineWidth = 9;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
    rotor(ctx, ex, ey, 42, t * 2 + i, 1);
  }
  ctx.save();
  ctx.fillStyle = '#18324B';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cx - 30, cy - 22, 60, 44, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  text(ctx, '虚构委托 · 脱敏数据 · 仅用于 Visual Coding 出题', 64, 600, 17, DIM, { alpha: 0.85 });
}

// ---------------- S2 四轴机臂 ----------------
function s2(ctx, st, env) {
  const f = st.frame;
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  const a2 = beatA(st, 2, env);
  const cx = 340;
  const cy = 360;
  const t = (f * 0.03) % (Math.PI * 2);
  fade(ctx, a0, () => {
    const corners = [
      [-1, -1, '前左'], [1, -1, '前右'], [-1, 1, '后左'], [1, 1, '后右'],
    ];
    for (const [sx, sy, name] of corners) {
      const ex = cx + sx * 170;
      const ey = cy + sy * 118;
      ctx.save();
      ctx.strokeStyle = '#C3DCF2';
      ctx.lineWidth = 11;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
      rotor(ctx, ex, ey, 50, t + sx * sy, 1);
      text(ctx, name, ex + (sx < 0 ? -46 : 14), ey + (sy < 0 ? -56 : 78), 20, DIM);
    }
    ctx.save();
    ctx.fillStyle = '#173049';
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 44, cy - 30, 88, 60, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, '四轴机臂（俯视）', 140, 588, 20, DIM);
  });
  fade(ctx, a1, () => {
    const rows = [
      ['前左臂', '无刷电机 · 三叶折叠桨'],
      ['前右臂', '无刷电机 · 三叶折叠桨'],
      ['后左臂', '无刷电机 · 三叶折叠桨'],
      ['后右臂', '无刷电机 · 三叶折叠桨'],
    ];
    rows.forEach((r, i) => {
      const y = 196 + i * 82;
      box(ctx, 620, y, 540, 64, { fill: '#0F2136', stroke: '#24506F' });
      text(ctx, r[0], 644, y + 41, 25, TXT);
      text(ctx, r[1], 850, y + 40, 19, DIM);
    });
  });
  fade(ctx, a2, () => {
    box(ctx, 620, 520, 540, 62, { fill: '#10303A', stroke: ACCENT, lw: 1.6 });
    text(ctx, '展开 436 × 412 × 96 mm · 一键起飞', 648, 560, 26, ACCENT);
  });
}

// ---------------- S3 折叠收纳 ----------------
function s3(ctx, st, env) {
  const f = st.frame;
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  const a2 = beatA(st, 2, env);
  const fold = 1 - st.sceneProgress; // 1→0：从展开收到折叠
  const cx = 640;
  const cy = 380;
  fade(ctx, a0, () => {
    const arm = 70 + fold * 110;
    for (let i = 0; i < 4; i += 1) {
      const sx = i < 2 ? -1 : 1;
      const sy = i % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.strokeStyle = '#C3DCF2';
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + sx * arm * 0.9, cy + sy * arm * 0.62);
      ctx.stroke();
      ctx.restore();
      rotor(ctx, cx + sx * arm * 0.9, cy + sy * arm * 0.62, 34, f * 0.02 + i, 0.9);
    }
    ctx.save();
    ctx.fillStyle = '#173049';
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - 52, cy - 34, 104, 68, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, fold > 0.5 ? '展开形态（436 mm）' : '折叠形态（148 mm）', 460, 250, 24, DIM);
    text(ctx, '机臂折叠角', 460, 520, 20, DIM);
    const w = 320 * (1 - fold);
    bar(ctx, 460, 532, 320, 10, '#1B3550');
    bar(ctx, 460, 532, w, 10, ACC2);
  });
  fade(ctx, a1, () => {
    const steps = ['① 收桨', '② 折臂', '③ 入包'];
    steps.forEach((s, i) => {
      const x = 200 + i * 300;
      box(ctx, x, 566, 260, 40, { fill: '#122A3C', stroke: ACCENT, lw: 1.2, r: 20 });
      text(ctx, s, x + 70, 594, 21, TXT);
    });
  });
  fade(ctx, a2, () => {
    box(ctx, 900, 196, 300, 96, { fill: '#0F2136', stroke: ACC2 });
    text(ctx, '折叠 148×92×62 mm', 924, 234, 22, TXT);
    text(ctx, '展开 436×412×96 mm', 924, 268, 22, DIM);
  });
}

// ---------------- S4 续航曲线（数据驱动：8 条曲线） ----------------
function chartY(v) {
  const t = (v - CHART.min) / (CHART.max - CHART.min);
  return CHART.y0 - t * (CHART.y0 - CHART.y1);
}
function chartX(i, n) {
  return CHART.x0 + (i / Math.max(1, n)) * (CHART.x1 - CHART.x0);
}

function s4(ctx, st, env) {
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  const a2 = beatA(st, 2, env);
  const chart = st.chart;
  const keys = Object.keys(env.series).sort();
  const lastIdx = chart ? chart.lastIdx : 4;
  fade(ctx, a0, () => {
    box(ctx, 72, 148, 1136, 452, { fill: '#0A1624', stroke: '#1E3A57' });
    for (let v = CHART.min; v <= CHART.max; v += 8) {
      const y = chartY(v);
      bar(ctx, CHART.x0, y, CHART.x1 - CHART.x0, 1, '#1B3348');
      text(ctx, `${v}`, CHART.x0 - 18, y + 5, 18, DIM, { align: 'right', mono: true });
    }
    for (let i = 0; i <= lastIdx; i += 1) {
      const x = chartX(i, lastIdx);
      bar(ctx, x, CHART.y1, 1, CHART.y0 - CHART.y1, '#16293C');
      text(ctx, `${i * 250} g`, x, CHART.y0 + 30, 18, DIM, { align: 'center', mono: true });
    }
    text(ctx, '续航（分钟）', 88, 186, 18, DIM);
    text(ctx, '载荷', 1112, CHART.y0 + 30, 18, DIM);
    const winds = ['W1', 'W2', 'W3', 'W4'];
    winds.forEach((w, i) => {
      const x = 160 + i * 244;
      text(ctx, `${w} ${env.windLabels[w]}`, x, 196, 18, TXT);
      ['C', 'S'].forEach((m, j) => {
        const k = `${w}-${m}`;
        bar(ctx, x + j * 96, 208, 26, 8, SERIES_COLORS[k]);
        text(ctx, `${m} ${env.modeLabels[m]}`, x + j * 96 + 34, 218, 16, DIM);
      });
    });
  });
  fade(ctx, a1, () => {
    if (!chart) return;
    const n = lastIdx;
    for (const k of keys) {
      const arr = env.series[k].meas;
      const isActive = k === st.activeSeries;
      ctx.save();
      ctx.globalAlpha = isActive ? 1 : 0.78;
      ctx.strokeStyle = SERIES_COLORS[k];
      ctx.lineWidth = isActive ? 7 : 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const upto = Math.min(n, Math.floor(chart.pos));
      ctx.moveTo(chartX(0, n), chartY(arr[0]));
      for (let i = 1; i <= upto; i += 1) ctx.lineTo(chartX(i, n), chartY(arr[i]));
      if (chart.pos > upto && upto < n) {
        ctx.lineTo(chartX(chart.pos, n), chartY(chart.series[k]));
      }
      ctx.stroke();
      ctx.restore();
      if (chart.pos < 0.001 || Math.floor(chart.pos) < n) {
        const px = chartX(chart.pos, n);
        const py = chartY(chart.series[k]);
        ctx.save();
        ctx.fillStyle = SERIES_COLORS[k];
        ctx.globalAlpha = isActive ? 1 : 0.8;
        ctx.beginPath();
        ctx.arc(px, py, isActive ? 7 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    const v = chart.series[st.activeSeries];
    const px = chartX(chart.pos, lastIdx);
    const py = chartY(v);
    const bx = Math.min(px + 14, 986);
    const by = Math.max(py - 46, 232);
    box(ctx, bx, by, 178, 40, {
      fill: '#10283C', stroke: SERIES_COLORS[st.activeSeries], lw: 1.6,
    });
    text(ctx, `${st.activeSeries}  ${v.toFixed(2)} min`, bx + 12, by + 27, 19, TXT);
    text(ctx, `揭示 ${(chart.reveal * 100).toFixed(0)}% · 位置 ${chart.pos.toFixed(2)}/${chart.lastIdx}`,
      160, 578, 17, DIM, { mono: true });
  });
  fade(ctx, a2, () => {
    const ref = env.series[keys[0]].ref[0];
    const y = chartY(ref);
    dashH(ctx, CHART.x0, CHART.x1, y, ACC2, 0.95, 12, 8, 2);
    text(ctx, `标称 ${ref.toFixed(1)} min`, CHART.x0 + 6, y - 10, 19, ACC2);
    text(ctx, '八条曲线 = 四档风速 × 巡航/运动，五点线性插值', 760, 578, 17, ACC2, { alpha: 0.9 });
  });
}

// ---------------- S5 四档风速（数据驱动：8 组均值 + 最大偏差） ----------------
function chartYS5(v, baseY, span, ref) {
  return baseY - (v / ref) * span;
}

function s5(ctx, st, env) {
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  const a2 = beatA(st, 2, env);
  const stats = env.stats;
  const keys = Object.keys(stats).sort();
  const ref = stats[keys[0]].ref;
  const baseY = 540;
  const topY = 200;
  const span = baseY - topY;
  fade(ctx, a0, () => {
    box(ctx, 72, 148, 1136, 452, { fill: '#0A1624', stroke: '#1E3A57' });
    text(ctx, '实测续航均值（分钟）', 100, 190, 20, DIM);
    text(ctx, `标称 ${ref.toFixed(1)} min`, 1010, 190, 20, ACC2);
    dashH(ctx, 150, 1160, chartYS5(ref, baseY, span, ref), ACC2, 0.9, 12, 8, 2);
    for (let v = 15; v <= 45; v += 10) {
      const y = chartYS5(v, baseY, span, ref);
      bar(ctx, 150, y, 1010, 1, '#182C40');
      text(ctx, `${v}`, 138, y + 5, 16, DIM, { align: 'right', mono: true });
    }
  });
  fade(ctx, a1, () => {
    for (let w = 0; w < 4; w += 1) {
      const wind = `W${w + 1}`;
      const gx = 180 + w * 252;
      ['C', 'S'].forEach((m, j) => {
        const k = `${wind}-${m}`;
        const s = stats[k];
        const h = (s.mean / ref) * span;
        const x = gx + j * 60;
        bar(ctx, x, baseY - h, 48, h, SERIES_COLORS[k]);
        text(ctx, s.mean.toFixed(1), x + 24, baseY - h - 10, 17, TXT, { align: 'center', mono: true });
      });
      text(ctx, wind, gx + 52, baseY + 30, 20, TXT, { align: 'center' });
      text(ctx, env.windLabels[wind], gx + 52, baseY + 56, 16, DIM, { align: 'center' });
    }
    bar(ctx, 900, 500, 24, 8, SERIES_COLORS['W1-C']);
    text(ctx, '巡航 C', 934, 512, 18, TXT);
    bar(ctx, 1020, 500, 24, 8, SERIES_COLORS['W1-S']);
    text(ctx, '运动 S', 1054, 512, 18, TXT);
    text(ctx, '柱高 = 五采样点均值 / 标称', 180, 578, 17, DIM);
  });
  fade(ctx, a2, () => {
    for (let w = 0; w < 4; w += 1) {
      const wind = `W${w + 1}`;
      const gx = 180 + w * 252;
      const a = stats[`${wind}-C`].maxDev;
      const b = stats[`${wind}-S`].maxDev;
      box(ctx, gx - 6, 296, 180, 62, { fill: '#0E2233', stroke: '#25506D', r: 10 });
      text(ctx, `偏差 ${a.toFixed(1)} / ${b.toFixed(1)}`, gx + 8, 320, 15, DIM, { mono: true });
      text(ctx, `对 ${ref.toFixed(1)} 标称`, gx + 8, 344, 15, DIM, { mono: true });
    }
  });
}

// ---------------- S6 三项指标 ----------------
function s6(ctx, st, env) {
  const cards = [
    ['4K / 60', '三轴机械云台', '2560 × 1440 视频，30 fps 出片'],
    ['12 km', '图传距离', '空旷无遮挡，自撰测试口径'],
    ['10 m/s', '抗风等级', '四档风速上限，同 S4 数据'],
  ];
  cards.forEach((c, i) => {
    const a = beatA(st, i, env);
    fade(ctx, a, () => {
      const x = 72 + i * 382;
      box(ctx, x, 190, 356, 330, { fill: '#0E1F33', stroke: ACCENT, lw: 1.6 });
      text(ctx, c[0], x + 28, 300, 74, i === 1 ? ACC2 : ACCENT, { weight: 700 });
      text(ctx, c[1], x + 30, 356, 28, TXT);
      text(ctx, c[2], x + 30, 404, 18, DIM);
      bar(ctx, x + 30, 430, 296, 8, '#1B3448');
      bar(ctx, x + 30, 430, 296 * (0.4 + i * 0.2), 8, i === 1 ? ACC2 : ACCENT);
      text(ctx, `指标 0${i + 1}`, x + 30, 490, 17, DIM, { mono: true });
    });
  });
  fade(ctx, beatA(st, 3, env), () => {
    text(ctx, '三项数值均为虚构参数，仅用于出题与评测', 72, 592, 18, DIM, { alpha: 0.9 });
  });
}

// ---------------- S7 图传避障 ----------------
function s7(ctx, st, env) {
  const f = st.frame;
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  fade(ctx, a0, () => {
    box(ctx, 72, 170, 520, 400, { fill: '#0B1B2C', stroke: '#1E3A57' });
    const cx = 332;
    const cy = 370;
    for (let i = 1; i <= 6; i += 1) {
      ctx.save();
      ctx.strokeStyle = i === 6 ? ACCENT : '#24506F';
      ctx.lineWidth = i === 6 ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, i * 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const ang = (f * 0.05) % (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * 228, cy + Math.sin(ang) * 228);
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, '图传 12 km', 110, 214, 30, TXT);
    text(ctx, '自撰测试距离 · 空旷无遮挡', 110, 540, 17, DIM);
  });
  fade(ctx, a1, () => {
    box(ctx, 632, 170, 560, 400, { fill: '#0B1B2C', stroke: '#1E3A57' });
    const cx = 912;
    const cy = 380;
    const dirs = ['前', '右', '后', '左', '上', '下'];
    for (let i = 0; i < 6; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 3;
      const r = 128;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r * 0.62;
      ctx.save();
      ctx.strokeStyle = '#3B6E92';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#16344C';
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      text(ctx, dirs[i], x, y + 8, 22, TXT, { align: 'center' });
    }
    text(ctx, '六向避障', 676, 214, 30, TXT);
    text(ctx, '前后左右上下各一组传感器', 676, 540, 17, DIM);
  });
}

// ---------------- S8 认证清单 ----------------
function s8(ctx, st, env) {
  const a0 = beatA(st, 0, env);
  const a1 = beatA(st, 1, env);
  fade(ctx, a0, () => {
    box(ctx, 72, 170, 560, 400, { fill: '#101E36', stroke: ACCENT, lw: 1.8 });
    text(ctx, '合规编号', 104, 214, 20, DIM);
    text(ctx, 'AO-CERT-0627', 100, 286, 56, ACCENT, { weight: 700, mono: true });
    bar(ctx, 104, 306, 400, 4, ACC2);
    text(ctx, '自撰编号 · 虚构脱敏', 104, 350, 22, TXT);
    text(ctx, '整机 249 g 级', 104, 396, 20, DIM);
    text(ctx, '无外露锐边 · 桨叶折叠锁定', 104, 432, 20, DIM);
    text(ctx, '不含任何真实企业或认证机构信息', 104, 500, 18, ACC2, { alpha: 0.9 });
  });
  fade(ctx, a1, () => {
    box(ctx, 664, 170, 528, 400, { fill: '#0F2136', stroke: '#24506F' });
    text(ctx, '随箱清单（3 件）', 696, 214, 26, TXT);
    const items = ['主机 ×1（含云台与电池）', '备用桨叶 ×4', '收纳包 ×1'];
    items.forEach((it, i) => {
      const y = 250 + i * 72;
      box(ctx, 696, y, 464, 58, { fill: '#12293D', stroke: '#2A5675', r: 10 });
      text(ctx, `${i + 1}`, 716, y + 38, 24, ACCENT, { mono: true });
      text(ctx, it, 752, y + 38, 22, TXT);
    });
    text(ctx, '交付件：源码 + 素材 + 验收脚本', 696, 530, 19, DIM);
  });
}

// ---------------- S9 收尾 ----------------
function s9(ctx, st, env) {
  const a0 = beatA(st, 0, env);
  fade(ctx, a0, () => {
    box(ctx, 300, 236, 680, 300, { fill: '#0C1B2C', stroke: ACCENT, lw: 1.8 });
    text(ctx, '翱宇 D1', 640, 372, 96, TXT, { align: 'center', weight: 700 });
    text(ctx, '见到更远的风景', 640, 432, 32, ACCENT, { align: 'center' });
    text(ctx, 'Visual Coding 出题素材 · 全部虚构脱敏', 640, 492, 19, DIM, { align: 'center' });
    for (let i = 0; i < 9; i += 1) {
      bar(ctx, 420 + i * 50, 576, 36, 8, i === 8 ? ACC2 : '#2A5675');
    }
  });
}

const DRAW = [s1, s2, s3, s4, s5, s6, s7, s8, s9];

function chrome(ctx, st) {
  text(ctx, `${st.sceneId} · ${st.sceneName}`, 64, 68, 19, ACCENT);
  text(ctx, st.sceneTitle, 64, 116, 42, TXT, { weight: 700 });
  bar(ctx, 64, 132, 420, 4, '#1B3448');
  bar(ctx, 64, 132, 420 * st.sceneProgress, 4, ACCENT);
  text(ctx, `${st.sceneId} ${String(st.frame).padStart(4, '0')}/1799`, 1216, 84, 26, '#BFD8EE',
    { align: 'right', mono: true });
  text(ctx, `${st.seconds.toFixed(2)}s · ${st.speed}x`, 1216, 118, 18, DIM, { align: 'right', mono: true });
  // 双语字幕条（底色 #101C33，非纯黑）
  bar(ctx, SUB_BAR.x, SUB_BAR.y, SUB_BAR.w, SUB_BAR.h, '#101C33');
  bar(ctx, SUB_BAR.x, SUB_BAR.y, 6, SUB_BAR.h, ACCENT);
  text(ctx, st.sub, 70, SUB_BAR.y + 34, st.lang === 'en' ? 22 : 26, TXT,
    { weight: 500, baseline: 'middle' });
  // 全片进度条
  bar(ctx, 0, 692, 1280, 8, '#0B1826');
  bar(ctx, 0, 692, 1280 * st.progress, 8, ACCENT);
}

// 入口：先画镜内，再画公共框架（标题 / 角标 / 字幕条 / 进度条）。
export function drawFrame(ctx, st, env) {
  ctx.save();
  ctx.clearRect(0, 0, 1280, 720);
  bg(ctx, st.sceneIndex, st.frame);
  fade(ctx, 1, () => DRAW[st.sceneIndex](ctx, st, env));
  chrome(ctx, st);
  ctx.restore();
}
