#!/usr/bin/env node
/**
 * verify-rings.mjs — dim-helix-lab 两圈五档灯面台账校验器
 *
 * 用法（依赖随仓库 devDependencies 安装；npm test 前通常已 npm install）：
 *   node verify-rings.mjs          # 全部题面算术 + JSON 一致性 + 仓库库螺旋复现
 *   npm run verify:rings
 *
 * 退出码非 0 表示有断言失败。
 * 通道顺序始终是 [红 R, 绿 G, 蓝 B]；五档位置 t = 0, 1/4, 1/2, 3/4, 1。
 */

import {readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import process from "node:process";
import {
  RINGS,
  TIER_TIMES,
  START_RGB,
  STOP_RGB,
  adjacentDiffs,
  channelSeries,
  crossRingDiff,
  cssRgb,
  hexRgb,
  sum,
  tierTotals
} from "./rings-ledger.js";
import interpolateCubehelix from "./src/cubehelix.js";
import piecewise from "./src/piecewise.js";
import interpolateRgb from "./src/rgb.js";
import quantize from "./src/quantize.js";

const ROOT = dirname(process.argv[1] || ".");

const P = RINGS.pressed.stops.map((s) => s.rgb);   // 压着走五档
const F = RINGS.following.stops.map((s) => s.rgb); // 照着走五档

let pass = 0;
let fail = 0;
const failures = [];

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    failures.push(name);
    console.log(`  FAIL  ${name}\n        实际=${JSON.stringify(actual)}\n        期望=${JSON.stringify(expected)}`);
  }
}

function section(title) {
  console.log(`\n== ${title} ==`);
}

console.log("dim-helix-lab · 两圈五档灯面台账校验");
console.log("压着走 P:", P.map((c) => c.join(",")).join("  |  "));
console.log("照着走 F:", F.map((c) => c.join(",")).join("  |  "));

/* ------------------------------------------------------------------ */
/* 0. rings/*.json 与代码台账一致（五档一起留着 / 另一圈）              */
/* ------------------------------------------------------------------ */
section("0. rings/pressed.json 与 rings/following.json 留档一致");

for (const id of ["pressed", "following"]) {
  const file = join(ROOT, "rings", `${id}.json`);
  const board = JSON.parse(readFileSync(file, "utf8"));
  check(`${id}.json ring 字段`, board.ring, id);
  check(`${id}.json 五档 rgb 与台账一致`, board.stops.map((s) => s.rgb), RINGS[id].stops.map((s) => s.rgb));
  check(`${id}.json hex 与 rgb 互算一致`, board.stops.map((s) => s.hex), RINGS[id].stops.map((s) => hexRgb(s.rgb)));
  check(`${id}.json 档位时刻`, board.tierTimes, TIER_TIMES);
  check(`${id}.json 出发色`, board.sharedStart, START_RGB);
  check(`${id}.json 停档色`, board.stopColor, STOP_RGB);
  check(`${id}.json 第五档带 stopping 标记`, board.stops[4].stopping, true);
}

/* ------------------------------------------------------------------ */
/* 1. 首尾碰上与停档规则                                                */
/* ------------------------------------------------------------------ */
section("1. 出发两套都是 16、48、32；收到 232、96、40 再碰上并停档");

check("压着走 第一档 = 16,48,32", P[0], [16, 48, 32]);
check("照着走 第一档 = 16,48,32", F[0], [16, 48, 32]);
check("压着走 第五档 = 232,96,40", P[4], [232, 96, 40]);
check("照着走 第五档 = 232,96,40", F[4], [232, 96, 40]);
check("两圈首尾分别相同", [JSON.stringify(P[0]) === JSON.stringify(F[0]), JSON.stringify(P[4]) === JSON.stringify(F[4])], [true, true]);

/* ------------------------------------------------------------------ */
/* 2. 三个中间位置的同档跨圈差与题面嵌套减法                            */
/* ------------------------------------------------------------------ */
section("2. 四分之一 / 一半 / 四分之三 的跨圈差");

// 四分之一：压 18,58,15  照 29,82,25
check("四分之一 红少 29-18=11", F[1][0] - P[1][0], 11);
check("四分之一 绿少 82-58=24", F[1][1] - P[1][1], 24);
check("四分之一 蓝少 25-15=10", F[1][2] - P[1][2], 10);
check("四分之一 跨圈差向量（照−压）", crossRingDiff(1), [11, 24, 10]);
check("四分之一 24-11=13", 24 - 11, 13);
check("四分之一 13-10=3", 13 - 10, 3);

// 一半：压 47,74,0  照 71,105,4
check("一半 红少 71-47=24", F[2][0] - P[2][0], 24);
check("一半 绿少 105-74=31", F[2][1] - P[2][1], 31);
check("一半 蓝少 4-0=4", F[2][2] - P[2][2], 4);
check("一半 跨圈差向量（照−压）", crossRingDiff(2), [24, 31, 4]);
check("一半 31-24=7", 31 - 24, 7);

// 四分之三：压 122,87,0  照 145,108,0
check("四分之三 压着走蓝=0", P[3][2], 0);
check("四分之三 照着走蓝=0", F[3][2], 0);
check("四分之三 蓝差 0-0=0", F[3][2] - P[3][2], 0);
check("四分之三 红少 145-122=23", F[3][0] - P[3][0], 23);
check("四分之三 绿少 108-87=21", F[3][1] - P[3][1], 21);
check("四分之三 跨圈差向量（照−压）", crossRingDiff(3), [23, 21, 0]);
check("四分之三 23-21=2", 23 - 21, 2);

/* ------------------------------------------------------------------ */
/* 3. 红通道五档分段账：总涨幅都是 216，分段不一样                      */
/* ------------------------------------------------------------------ */
section("3. 红五档：两套总涨幅都是 216");

const pR = channelSeries("pressed", 0);
const fR = channelSeries("following", 0);
check("压着走红五档序列", pR, [16, 18, 47, 122, 232]);
check("压着走红逐档差 2,29,75,110", adjacentDiffs(pR), [2, 29, 75, 110]);
check("压着走红累加 2+29=31", 2 + 29, 31);
check("压着走红累加 31+75=106", 31 + 75, 106);
check("压着走红累加 106+110=216", 106 + 110, 216);
check("压着走红分段差之和", sum(adjacentDiffs(pR)), 216);
check("压着走红首尾差 232-16=216", pR[4] - pR[0], 216);

check("照着走红五档序列", fR, [16, 29, 71, 145, 232]);
check("照着走红逐档差 13,42,74,87", adjacentDiffs(fR), [13, 42, 74, 87]);
check("照着走红累加 13+42=55", 13 + 42, 55);
check("照着走红累加 55+74=129", 55 + 74, 129);
check("照着走红累加 129+87=216", 129 + 87, 216);
check("照着走红分段差之和", sum(adjacentDiffs(fR)), 216);
check("照着走红首尾差 232-16=216", fR[4] - fR[0], 216);
check("红总涨幅两套相等", [pR[4] - pR[0], fR[4] - fR[0]], [216, 216]);
check("红分段走法两套不同", adjacentDiffs(pR) !== adjacentDiffs(fR) && JSON.stringify(adjacentDiffs(pR)) !== JSON.stringify(adjacentDiffs(fR)), true);

/* ------------------------------------------------------------------ */
/* 4. 绿通道五档：压着走单调不收头；照着走 108 见顶退回 96             */
/* ------------------------------------------------------------------ */
section("4. 绿五档：压着走一路变大；照着走四分之三见顶 108 后退回 96");

const pG = channelSeries("pressed", 1);
const fG = channelSeries("following", 1);
check("压着走绿五档序列", pG, [48, 58, 74, 87, 96]);
check("压着走绿逐档差 10,16,13,9", adjacentDiffs(pG), [10, 16, 13, 9]);
check("压着走绿累加 10+16=26", 10 + 16, 26);
check("压着走绿累加 26+13=39", 26 + 13, 39);
check("压着走绿累加 39+9=48", 39 + 9, 48);
check("压着走绿分段差之和", sum(adjacentDiffs(pG)), 48);
check("压着走绿首尾差 96-48=48", pG[4] - pG[0], 48);
check("压着走绿五档依次变大（每段差>0）", adjacentDiffs(pG).every((d) => d > 0), true);
check("压着走绿最大值在第五档 96", [Math.max(...pG), pG.indexOf(Math.max(...pG))], [96, 4]);

check("照着走绿五档序列", fG, [48, 82, 105, 108, 96]);
check("照着走绿逐档差 34,23,3,-12", adjacentDiffs(fG), [34, 23, 3, -12]);
check("照着走绿四分之三升到 108", fG[3], 108);
check("照着走绿终点退回 96，退了 108-96=12", fG[3] - fG[4], 12);
check("照着走绿 108 是五档里最高的一档", [Math.max(...fG), fG.indexOf(Math.max(...fG))], [108, 3]);
check("照着走绿存在下回退（末段差为负）", adjacentDiffs(fG)[3] < 0, true);

/* ------------------------------------------------------------------ */
/* 5. 蓝通道五档：两个 0 连着 / 一半还剩 4                             */
/* ------------------------------------------------------------------ */
section("5. 蓝五档：压着走一半与四分之三连着为 0；照着走一半还剩 4");

const pB = channelSeries("pressed", 2);
const fB = channelSeries("following", 2);
check("压着走蓝五档序列 32,15,0,0,40", pB, [32, 15, 0, 0, 40]);
check("压着走蓝有符号逐档差", adjacentDiffs(pB), [-17, -15, 0, 40]);
check("压着走蓝 32-15=17", pB[0] - pB[1], 17);
check("压着走蓝 15-0=15", pB[1] - pB[2], 15);
check("压着走蓝一半=0", pB[2], 0);
check("压着走蓝四分之三仍=0（两档连着）", pB[3], 0);
check("压着走蓝终点从 0 涨到 40", pB[4] - pB[3], 40);

check("照着走蓝五档序列 32,25,4,0,40", fB, [32, 25, 4, 0, 40]);
check("照着走蓝有符号逐档差", adjacentDiffs(fB), [-7, -21, -4, 40]);
check("照着走蓝 32-25=7", fB[0] - fB[1], 7);
check("照着走蓝 25-4=21", fB[1] - fB[2], 21);
check("照着走蓝 4-0=4", fB[2] - fB[3], 4);
check("照着走蓝一半还剩 4", fB[2], 4);
check("照着走蓝只在四分之三为 0", [fB[2], fB[3], fB.indexOf(0)], [4, 0, 3]);
check("照着走蓝终点从 0 涨到 40", fB[4] - fB[3], 40);
check("一半蓝差：压 0 / 照 4", [pB[2], fB[2]], [0, 4]);

/* ------------------------------------------------------------------ */
/* 6. 三路加总台账                                                      */
/* ------------------------------------------------------------------ */
section("6. 三路加总：五档总和、逐段变化与总涨幅 272");

const pTot = tierTotals("pressed");
const fTot = tierTotals("following");
check("压着走五档加总 96,91,121,209,368", pTot, [96, 91, 121, 209, 368]);
check("压着走 16+48+32=96", sum(P[0]), 96);
check("压着走 18+58+15=91", sum(P[1]), 91);
check("压着走 47+74+0=121", sum(P[2]), 121);
check("压着走 122+87+0=209", sum(P[3]), 209);
check("压着走 232+96+40=368", sum(P[4]), 368);
check("压着走加总逐段变化 -5,30,88,159", adjacentDiffs(pTot), [-5, 30, 88, 159]);
check("压着走第一段先少 5（96-91=5）", pTot[0] - pTot[1], 5);
check("压着走 121-91=30", pTot[2] - pTot[1], 30);
check("压着走 209-121=88", pTot[3] - pTot[2], 88);
check("压着走 368-209=159", pTot[4] - pTot[3], 159);

check("照着走五档加总 96,136,180,253,368", fTot, [96, 136, 180, 253, 368]);
check("照着走 29+82+25=136", sum(F[1]), 136);
check("照着走 71+105+4=180", sum(F[2]), 180);
check("照着走 145+108+0=253", sum(F[3]), 253);
check("照着走 232+96+40=368", sum(F[4]), 368);
check("照着走加总逐段变化 40,44,73,115", adjacentDiffs(fTot), [40, 44, 73, 115]);
check("照着走 136-96=40", fTot[1] - fTot[0], 40);
check("照着走 180-136=44", fTot[2] - fTot[1], 44);
check("照着走 253-180=73", fTot[3] - fTot[2], 73);
check("照着走 368-253=115", fTot[4] - fTot[3], 115);

check("两套从出发到终点都涨 272（368-96）", [pTot[4] - pTot[0], fTot[4] - fTot[0]], [272, 272]);
check("第一段对照：压着走 -5，照着走 +40", [adjacentDiffs(pTot)[0], adjacentDiffs(fTot)[0]], [-5, 40]);
check("40 加 5 等于 45", adjacentDiffs(fTot)[0] - adjacentDiffs(pTot)[0], 45);
check("各档加总差 = 跨圈三通道差之和", TIER_TIMES.map((_, tier) => sum(crossRingDiff(tier))), [0, 45, 59, 44, 0]);
check("第二档加总差 136-91=45（即 40+5）", fTot[1] - pTot[1], 45);

/* ------------------------------------------------------------------ */
/* 7. 用本仓库插值库复现两条路径（装了依赖才跑）                         */
/* ------------------------------------------------------------------ */
section("7. 仓库插值库机制复现（cubehelix / piecewise / 端点直推对照）");

const startCss = cssRgb(START_RGB);
const stopCss = cssRgb(STOP_RGB);

// 照着走 = 默认 cubehelix（γ=1，短色相）
const followHelix = interpolateCubehelix(startCss, stopCss);
TIER_TIMES.forEach((t, i) => check(`照着走 cubehelix 默认 @t=${t} → ${cssRgb(F[i])}`, followHelix(t), cssRgb(F[i])));

// 压着走 = 同一条 helix，明度指数压到 γ=2.2（dim helix）
const pressHelix = interpolateCubehelix.gamma(2.2)(startCss, stopCss);
TIER_TIMES.forEach((t, i) => check(`压着走 cubehelix.gamma(2.2) @t=${t} → ${cssRgb(P[i])}`, pressHelix(t), cssRgb(P[i])));

// 五档本身是关键帧：piecewise RGB 链在档位时刻精确回到灯面
const pressChain = piecewise(interpolateRgb, P.map(cssRgb));
const followChain = piecewise(interpolateRgb, F.map(cssRgb));
TIER_TIMES.forEach((t, i) => {
  check(`压着走 piecewise 关键帧回环 @t=${t}`, pressChain(t), cssRgb(P[i]));
  check(`照着走 piecewise 关键帧回环 @t=${t}`, followChain(t), cssRgb(F[i]));
});

// 反例：只在首尾之间做均匀 RGB 直推并 quantize 五采样，得到的是另一组数，
// 说明题面五档是各自的关键帧，不能用端点线性采样替代。
const uniformFive = quantize(interpolateRgb(startCss, stopCss), 5);
check("端点均匀 RGB 直推五采样", uniformFive, [
  "rgb(16, 48, 32)", "rgb(70, 60, 34)", "rgb(124, 72, 36)",
  "rgb(178, 84, 38)", "rgb(232, 96, 40)"
]);
check("均匀直推不等于压着走中间档", uniformFive.slice(1, 4).some((s, i) => s === cssRgb(P[i + 1])), false);
check("均匀直推不等于照着走中间档", uniformFive.slice(1, 4).some((s, i) => s === cssRgb(F[i + 1])), false);

/* ------------------------------------------------------------------ */
/* 汇总                                                                */
/* ------------------------------------------------------------------ */
console.log(`\n${fail === 0 ? `全部 ${pass} 项校验通过` : `${pass} 项通过 / ${fail} 项失败`}`);
if (fail > 0) {
  console.log("失败项：\n  - " + failures.join("\n  - "));
  process.exit(1);
}
