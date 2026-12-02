import assert from "node:assert";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import process from "node:process";
import {it} from "vitest";
import {interpolateCubehelix, interpolateRgb, piecewise, quantize} from "d3-interpolate";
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
} from "../rings-ledger.js";

// 题面两圈五档（通道顺序 R、G、B）。
const PRESSED = RINGS.pressed.stops.map((stop) => stop.rgb);   // 压着走
const FOLLOWING = RINGS.following.stops.map((stop) => stop.rgb); // 照着走

const readJsonBoard = (id) =>
  JSON.parse(readFileSync(`rings/${id}.json`, "utf8"));

const readPage = () => readFileSync("index.html", "utf8");

it("两圈五档数据与题面逐字一致，且共用出发色与收档色", () => {
  assert.deepStrictEqual(PRESSED, [
    [16, 48, 32], [18, 58, 15], [47, 74, 0], [122, 87, 0], [232, 96, 40]
  ]);
  assert.deepStrictEqual(FOLLOWING, [
    [16, 48, 32], [29, 82, 25], [71, 105, 4], [145, 108, 0], [232, 96, 40]
  ]);
  assert.deepStrictEqual(TIER_TIMES, [0, 0.25, 0.5, 0.75, 1]);
  assert.deepStrictEqual(PRESSED[0], START_RGB);
  assert.deepStrictEqual(FOLLOWING[0], START_RGB);
  assert.deepStrictEqual(PRESSED[4], STOP_RGB);
  assert.deepStrictEqual(FOLLOWING[4], STOP_RGB);
  assert.strictEqual(STOP_RGB.join(","), "232,96,40");
});

it("rings/pressed.json 与 rings/following.json 两份留档和台账模块完全一致", () => {
  for (const id of ["pressed", "following"]) {
    const board = readJsonBoard(id);
    assert.strictEqual(board.ring, id);
    assert.deepStrictEqual(board.stops.map((s) => s.rgb), RINGS[id].stops.map((s) => s.rgb));
    assert.deepStrictEqual(
      board.stops.map((s) => s.hex),
      RINGS[id].stops.map((s) => hexRgb(s.rgb))
    );
    assert.deepStrictEqual(board.tierTimes, TIER_TIMES);
    assert.deepStrictEqual(board.sharedStart, START_RGB);
    assert.deepStrictEqual(board.stopColor, STOP_RGB);
    assert.strictEqual(board.stops[4].stopping, true);
  }
});

it("四分之一档：红差 11、绿差 24、蓝差 10，嵌套减法 24-11=13、13-10=3", () => {
  const tier = 1;
  assert.deepStrictEqual(crossRingDiff(tier), [11, 24, 10]);
  assert.strictEqual(FOLLOWING[tier][0] - PRESSED[tier][0], 29 - 18);
  assert.strictEqual(FOLLOWING[tier][1] - PRESSED[tier][1], 82 - 58);
  assert.strictEqual(FOLLOWING[tier][2] - PRESSED[tier][2], 25 - 15);
  assert.strictEqual(24 - 11, 13);
  assert.strictEqual(13 - 10, 3);
});

it("一半档：红差 24、绿差 31、蓝差 4，31-24=7；压着走蓝已经是 0", () => {
  const tier = 2;
  assert.deepStrictEqual(crossRingDiff(tier), [24, 31, 4]);
  assert.strictEqual(FOLLOWING[tier][0] - PRESSED[tier][0], 71 - 47);
  assert.strictEqual(FOLLOWING[tier][1] - PRESSED[tier][1], 105 - 74);
  assert.strictEqual(FOLLOWING[tier][2] - PRESSED[tier][2], 4 - 0);
  assert.strictEqual(31 - 24, 7);
  assert.strictEqual(PRESSED[tier][2], 0);
  assert.strictEqual(FOLLOWING[tier][2], 4);
});

it("四分之三档：红差 23、绿差 21、蓝差 0，23-21=2，两套蓝都是 0", () => {
  const tier = 3;
  assert.deepStrictEqual(crossRingDiff(tier), [23, 21, 0]);
  assert.strictEqual(FOLLOWING[tier][0] - PRESSED[tier][0], 145 - 122);
  assert.strictEqual(FOLLOWING[tier][1] - PRESSED[tier][1], 108 - 87);
  assert.strictEqual(FOLLOWING[tier][2] - PRESSED[tier][2], 0);
  assert.strictEqual(23 - 21, 2);
  assert.strictEqual(PRESSED[tier][2], 0);
  assert.strictEqual(FOLLOWING[tier][2], 0);
});

it("红通道五档分段账：两套总涨幅都是 216，分段走法不同", () => {
  const pressedRed = channelSeries("pressed", 0);
  const followingRed = channelSeries("following", 0);

  assert.deepStrictEqual(pressedRed, [16, 18, 47, 122, 232]);
  assert.deepStrictEqual(adjacentDiffs(pressedRed), [2, 29, 75, 110]);
  assert.strictEqual(sum(adjacentDiffs(pressedRed)), 216);
  assert.strictEqual(2 + 29, 31);
  assert.strictEqual(31 + 75, 106);
  assert.strictEqual(106 + 110, 216);
  assert.strictEqual(pressedRed[4] - pressedRed[0], 232 - 16);

  assert.deepStrictEqual(followingRed, [16, 29, 71, 145, 232]);
  assert.deepStrictEqual(adjacentDiffs(followingRed), [13, 42, 74, 87]);
  assert.strictEqual(13 + 42, 55);
  assert.strictEqual(55 + 74, 129);
  assert.strictEqual(129 + 87, 216);
  assert.strictEqual(followingRed[4] - followingRed[0], 216);

  assert.strictEqual(pressedRed[4] - pressedRed[0], followingRed[4] - followingRed[0]);
  assert.notDeepStrictEqual(adjacentDiffs(pressedRed), adjacentDiffs(followingRed));
});

it("绿通道五档：压着走依次变大到 96 无回头；照着走 108 见顶后退回 96（退 12）", () => {
  const pressedGreen = channelSeries("pressed", 1);
  const followingGreen = channelSeries("following", 1);

  assert.deepStrictEqual(pressedGreen, [48, 58, 74, 87, 96]);
  assert.deepStrictEqual(adjacentDiffs(pressedGreen), [10, 16, 13, 9]);
  assert.strictEqual(10 + 16 + 13 + 9, 48);
  assert.strictEqual(pressedGreen[4] - pressedGreen[0], 48);
  assert.ok(adjacentDiffs(pressedGreen).every((d) => d > 0));
  assert.strictEqual(Math.max(...pressedGreen), 96);
  assert.strictEqual(pressedGreen.indexOf(Math.max(...pressedGreen)), 4);

  assert.deepStrictEqual(followingGreen, [48, 82, 105, 108, 96]);
  assert.deepStrictEqual(adjacentDiffs(followingGreen), [34, 23, 3, -12]);
  assert.strictEqual(followingGreen[3], 108);
  assert.strictEqual(followingGreen[3] - followingGreen[4], 12);
  assert.strictEqual(Math.max(...followingGreen), 108);
  assert.strictEqual(followingGreen.indexOf(Math.max(...followingGreen)), 3);
});

it("蓝通道五档：压着走一半与四分之三连着为 0；照着走一半还剩 4、仅四分之三为 0", () => {
  const pressedBlue = channelSeries("pressed", 2);
  const followingBlue = channelSeries("following", 2);

  assert.deepStrictEqual(pressedBlue, [32, 15, 0, 0, 40]);
  assert.deepStrictEqual(adjacentDiffs(pressedBlue), [-17, -15, 0, 40]);
  assert.strictEqual(pressedBlue[0] - pressedBlue[1], 17);
  assert.strictEqual(pressedBlue[1] - pressedBlue[2], 15);
  assert.strictEqual(pressedBlue[2], 0);
  assert.strictEqual(pressedBlue[3], 0);
  assert.strictEqual(pressedBlue[4] - pressedBlue[3], 40);

  assert.deepStrictEqual(followingBlue, [32, 25, 4, 0, 40]);
  assert.deepStrictEqual(adjacentDiffs(followingBlue), [-7, -21, -4, 40]);
  assert.strictEqual(followingBlue[0] - followingBlue[1], 7);
  assert.strictEqual(followingBlue[1] - followingBlue[2], 21);
  assert.strictEqual(followingBlue[2] - followingBlue[3], 4);
  assert.strictEqual(followingBlue[2], 4);
  assert.strictEqual(followingBlue[3], 0);
  assert.strictEqual(followingBlue.indexOf(0), 3);
  assert.strictEqual(followingBlue[4] - followingBlue[3], 40);
});

it("三路加总：两圈五档总和与逐段变化闭合，总涨幅都是 272，首段对照差 45", () => {
  const pressedTotals = tierTotals("pressed");
  const followingTotals = tierTotals("following");

  assert.deepStrictEqual(pressedTotals, [96, 91, 121, 209, 368]);
  assert.deepStrictEqual(followingTotals, [96, 136, 180, 253, 368]);
  assert.deepStrictEqual(PRESSED.map((c) => sum(c)), [96, 91, 121, 209, 368]);
  assert.deepStrictEqual(FOLLOWING.map((c) => sum(c)), [96, 136, 180, 253, 368]);

  assert.deepStrictEqual(adjacentDiffs(pressedTotals), [-5, 30, 88, 159]);
  assert.deepStrictEqual(adjacentDiffs(followingTotals), [40, 44, 73, 115]);
  assert.strictEqual(pressedTotals[0] - pressedTotals[1], 5);
  assert.strictEqual(followingTotals[1] - followingTotals[0], 40);

  assert.strictEqual(pressedTotals[4] - pressedTotals[0], 272);
  assert.strictEqual(followingTotals[4] - followingTotals[0], 272);
  assert.strictEqual(40 + 5, 45);
  assert.strictEqual(followingTotals[1] - pressedTotals[1], 45);

  // 每个档位上，加总差恰好等于三通道跨圈差之和。
  assert.deepStrictEqual(
    TIER_TIMES.map((_, tier) => sum(crossRingDiff(tier))),
    [0, 45, 59, 44, 0]
  );
});

it("仓库 cubehelix 复现：照着走=默认螺旋；压着走=gamma(2.2) 压暗螺旋，五档逐字一致", () => {
  const start = cssRgb(START_RGB);
  const stop = cssRgb(STOP_RGB);

  const followingHelix = interpolateCubehelix(start, stop);
  const dimPressedHelix = interpolateCubehelix.gamma(2.2)(start, stop);
  const gammaOne = interpolateCubehelix.gamma(1)(start, stop);

  TIER_TIMES.forEach((tierTime, tier) => {
    assert.strictEqual(followingHelix(tierTime), cssRgb(FOLLOWING[tier]));
    assert.strictEqual(dimPressedHelix(tierTime), cssRgb(PRESSED[tier]));
    assert.strictEqual(gammaOne(tierTime), followingHelix(tierTime));
  });

  // 关键的蓝通道现象在库路径里有对应：压暗螺旋在一半/三四把蓝推出色域，
  // d3-color 取整转字符串时落到 0；默认螺旋只在四分之三擦到 0。
  assert.strictEqual(dimPressedHelix(0.5), "rgb(47, 74, 0)");
  assert.strictEqual(dimPressedHelix(0.75), "rgb(122, 87, 0)");
  assert.strictEqual(followingHelix(0.5), "rgb(71, 105, 4)");
  assert.strictEqual(followingHelix(0.75), "rgb(145, 108, 0)");
});

it("piecewise(interpolateRgb, 五档色) 两条关键帧链在档位时刻精确回到灯面", () => {
  const pressedChain = piecewise(interpolateRgb, PRESSED.map(cssRgb));
  const followingChain = piecewise(interpolateRgb, FOLLOWING.map(cssRgb));

  TIER_TIMES.forEach((tierTime, tier) => {
    assert.strictEqual(pressedChain(tierTime), cssRgb(PRESSED[tier]));
    assert.strictEqual(followingChain(tierTime), cssRgb(FOLLOWING[tier]));
  });
});

it("端点均匀 RGB 直推的五采样不是题面任一圈：五档是各自的关键帧", () => {
  const uniform = quantize(interpolateRgb(cssRgb(START_RGB), cssRgb(STOP_RGB)), 5);
  assert.deepStrictEqual(uniform, [
    "rgb(16, 48, 32)",
    "rgb(70, 60, 34)",
    "rgb(124, 72, 36)",
    "rgb(178, 84, 38)",
    "rgb(232, 96, 40)"
  ]);
  for (let tier = 1; tier <= 3; tier += 1) {
    assert.notStrictEqual(uniform[tier], cssRgb(PRESSED[tier]));
    assert.notStrictEqual(uniform[tier], cssRgb(FOLLOWING[tier]));
  }
});

it("index.html 保留两圈全部五档标记、题面数字与校验入口", () => {
  const html = readPage();

  // 每个圈、每个档都有可机读的 data 标记，且通道值与台账一致。
  for (const id of ["pressed", "following"]) {
    for (let tier = 0; tier < 5; tier += 1) {
      const channels = RINGS[id].stops[tier].rgb.join(",");
      const marker = `data-ring="${id}" data-tier="${tier}" data-rgb="${channels}"`;
      assert.ok(html.includes(marker), `index.html 缺少标记 ${marker}`);
      assert.ok(html.includes(`data-channels="${channels}"`), `index.html 缺少 data-channels=${channels}`);
    }
  }

  const requiredStrings = [
    "dim-helix-lab",
    "压着走",
    "照着走",
    "第一档", "第二档", "第三档", "第四档", "第五档",
    "出发", "四分之一", "一半", "四分之三", "终点",
    "灯收到 232、96、40 就停在这一档",
    "16、48、32", "18、58、15", "47、74、0", "122、87、0", "232、96、40",
    "29、82、25", "71、105、4", "145、108、0",
    "16、18、47、122、232", "16、29、71、145、232",
    "48、58、74、87、96", "48、82、105、108、96",
    "32、15、0、0、40", "32、25、4、0、40",
    "2、29、75、110", "13、42、74、87", "10、16、13、9", "34、23、3",
    "17、15", "7、21、4",
    "96、91、121、209、368", "96、136、180、253、368",
    "−5、30、88、159", "40、44、73、115",
    "40 加 5 等于 45",
    "退了 12", "两档连着",
    "cubehelix.gamma(2.2)",
    "node verify-rings.mjs",
    "rings/pressed.json", "rings/following.json"
  ];
  for (const text of requiredStrings) {
    assert.ok(html.includes(text), `index.html 应包含题面文本：${text}`);
  }
});

it("node verify-rings.mjs 独立校验器退出码为 0 并报告全部通过", () => {
  const script = join(process.cwd(), "verify-rings.mjs");
  const output = execFileSync(process.execPath, [script], {encoding: "utf8"});
  assert.ok(output.includes("全部 133 项校验通过"), output.slice(-400));
  assert.ok(!output.includes("FAIL"));
});
