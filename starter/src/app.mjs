// 初始骨架（starter）：只挂 window.__vid 空壳，不落状态；控件区与事件绑定待实现。
import { drawFrame } from './render.mjs';

const ctx = document.getElementById('stage').getContext('2d');
drawFrame(ctx, null, {});

window.__vid = {
  ready: true,
  setFrame: (f) => ({ frame: Number(f) || 0, ck: '00000000' }),
  getState: () => ({ frame: 0, ck: '00000000' }),
  setLang: () => ({}),
  setSpeed: () => ({}),
  setSelect: () => ({}),
  play: () => ({}),
  pause: () => ({}),
  isPlaying: () => false,
  fingerprints: () => [],
  exportPng: () => ({}),
};
