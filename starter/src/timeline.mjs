// TODO: 时间轴纯函数（FPS / DURATION_S / TOTAL_FRAMES / 九镜区间与标题 / 22 个分拍 /
//       分拍计数 / 进度 / 读数行 / 角标 / fnv1a 指纹）。全部确定性，不得掺随机数与系统时钟。
export const FPS = 0;
export const DURATION_S = 0;
export const TOTAL_FRAMES = 0;
export const LAST_FRAME = 0;
export const CANVAS = { w: 1280, h: 720 };
export const CHART_SCENE = 'S4';
export const LANGS = [];
export const SPEEDS = [];
export const WINDS = [];
export const MODES = [];
export const WIND_LABELS = {};
export const MODE_LABELS = {};
export const DEFAULT_SELECT = {};
export const DEFAULT_SPEED = 1;
export const SCENES = [];

export function clampFrame(frame) { return 0; }
export function frameAt(seconds) { return 0; }
export function secondsAt(frame) { return 0; }
export function sceneIndexAt(frame) { return 0; }
export function sceneAt(frame) { return {}; }
export function sceneFirstFrame(sceneId) { return 0; }
export function beatsTotal(sceneIndex) { return 0; }
export function beatsShown(frame, sceneIndex) { return 0; }
export function beatAlpha(frame, beatFrame, fadeFrames) { return 0; }
export function progress(frame) { return 0; }
export function sceneProgress(frame, sceneIndex) { return 0; }
export function seriesKey(wind, mode) { return ''; }
export function speedLabel(speed) { return ''; }
export function fnv1a(text) { return ''; }
export function ckOf(state) { return ''; }
export function stateAt(frame, opts) { return {}; }
export function readoutLine(state) { return ''; }
export function badgeLine(state) { return ''; }
