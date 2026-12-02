/**
 * rings-ledger.js — dim-helix-lab
 *
 * 两圈灯、五档推动的灯面台账（题面原始整数读数）。
 * 通道顺序固定为 [红 R, 绿 G, 蓝 B]，取值 0..255。
 * 五档对应一次推动的五个位置：
 *   第 1 档 出发      t = 0
 *   第 2 档 四分之一  t = 0.25
 *   第 3 档 一半      t = 0.5
 *   第 4 档 四分之三  t = 0.75
 *   第 5 档 终点/收到  t = 1   —— 灯收到 STOP_RGB 就停在这一档
 *
 * 两圈出发同为 START_RGB，收到 STOP_RGB 时再次碰上；中间三档各走各的。
 * 本模块零依赖，可被 node 校验脚本、vitest 套件与页面脚本共同引用。
 */

export const TIER_TIMES = [0, 0.25, 0.5, 0.75, 1];

export const TIER_ORDINALS = ["第一档", "第二档", "第三档", "第四档", "第五档"];
export const POSITION_NAMES = ["出发", "四分之一", "一半", "四分之三", "终点"];

/** 出发色：两套都是 16、48、32。 */
export const START_RGB = [16, 48, 32];

/** 收档色：两套在终点再次碰上；灯收到这个颜色就停在第五档。 */
export const STOP_RGB = [232, 96, 40];

export const CHANNEL_NAMES = ["红", "绿", "蓝"];
export const CHANNEL_KEYS = ["R", "G", "B"];

export const RING_IDS = ["pressed", "following"];

export const RINGS = {
  /** 压着走：明度被压着推的这圈，五档灯面整圈留在一起。 */
  pressed: {
    id: "pressed",
    name: "压着走",
    tagline: "明度压着推的这圈",
    keepNote: "五档灯面一起留着",
    // 用仓库自带的 cubehelix 插值反查：这圈整数灯面与
    // interpolateCubehelix.gamma(2.2)(START, STOP) 在五个档位的取整输出逐字一致
    // （指数 γ≈2.18–2.21 的舍入平台内都成立，2.2 是干净的压暗指数）。
    helix: { interpolator: "interpolateCubehelix.gamma", gamma: 2.2 },
    stops: [
      {tier: 0, t: 0,    rgb: [16, 48, 32]},
      {tier: 1, t: 0.25, rgb: [18, 58, 15]},
      {tier: 2, t: 0.5,  rgb: [47, 74, 0]},
      {tier: 3, t: 0.75, rgb: [122, 87, 0]},
      {tier: 4, t: 1,    rgb: [232, 96, 40]}
    ]
  },

  /** 照着走：照常规螺旋走的另一圈；中间三档留在另一圈上。 */
  following: {
    id: "following",
    name: "照着走",
    tagline: "照着走的那圈",
    keepNote: "中间三档留在另一圈上",
    // 五个档位与默认 interpolateCubehelix(START, STOP)（γ=1，短色相路径）的
    // 取整输出逐字一致。
    helix: { interpolator: "interpolateCubehelix", gamma: 1 },
    stops: [
      {tier: 0, t: 0,    rgb: [16, 48, 32]},
      {tier: 1, t: 0.25, rgb: [29, 82, 25]},
      {tier: 2, t: 0.5,  rgb: [71, 105, 4]},
      {tier: 3, t: 0.75, rgb: [145, 108, 0]},
      {tier: 4, t: 1,    rgb: [232, 96, 40]}
    ]
  }
};

/* ---------- 取值与派生量 ---------- */

export function rgbAt(ringId, tier) {
  return RINGS[ringId].stops[tier].rgb.slice();
}

/** 某一圈某一通道在五档上的序列，channel = 0/1/2 对应 R/G/B。 */
export function channelSeries(ringId, channel) {
  return RINGS[ringId].stops.map((stop) => stop.rgb[channel]);
}

/** 相邻档位的有符号差（后一档 − 前一档）。 */
export function adjacentDiffs(series) {
  return series.slice(1).map((value, i) => value - series[i]);
}

/** 下降量序列：只对“前减后”为正的段落给出下降幅度（题面的减法口径）。 */
export function dropAmounts(series) {
  return adjacentDiffs(series).map((d) => -d);
}

export function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

export function tripleTotal(rgb) {
  return sum(rgb);
}

/** 某一圈五档的三路加总。 */
export function tierTotals(ringId) {
  return RINGS[ringId].stops.map((stop) => tripleTotal(stop.rgb));
}

export function cssRgb(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function hexRgb(rgb) {
  return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** 同一档位上 照着走 − 压着走 的通道差向量 [R, G, B]。 */
export function crossRingDiff(tier) {
  const p = rgbAt("pressed", tier);
  const f = rgbAt("following", tier);
  return f.map((value, channel) => value - p[channel]);
}

/** 五档上两圈三路加总之差（照着走 − 压着走）。 */
export function totalGapByTier() {
  return TIER_TIMES.map((_, tier) => tierTotals("following")[tier] - tierTotals("pressed")[tier]);
}
