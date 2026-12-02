# dim-helix-lab

两圈灯、五档推动的 RGB 灯面台账与校验实验（基于 d3-interpolate v3.0.2）。

- 压着走（PRESSED）五档：`[16,48,32] → [18,58,15] → [47,74,0] → [122,87,0] → [232,96,40]`
- 照着走（FOLLOWING）五档：`[16,48,32] → [29,82,25] → [71,105,4] → [145,108,0] → [232,96,40]`
- 两圈出发同为 `16,48,32`，收到 `232,96,40` 时再次碰上并停在第五档。
- 库复现：照着走五档与 `interpolateCubehelix(起点, 终点)`（γ=1）逐字一致；
  压着走五档与 `interpolateCubehelix.gamma(2.2)(起点, 终点)`（明度压暗的 dim helix）逐字一致。

## 命令

```sh
npm install        # 安装依赖（vitest / d3-color 等）
npm test           # 全部测试，含 test/dim-helix-test.js（14 个台账/库/页面用例）
npm run verify:rings   # 或 node verify-rings.mjs：133 项题面算术与机制断言
npm run lint       # ESLint
```

## 交付物

| 路径 | 内容 |
| --- | --- |
| `rings/pressed.json` | 压着走五档灯面，整圈一起留着（t、rgb、hex、停档标记） |
| `rings/following.json` | 照着走五档灯面，留在另一圈上（首尾与压着走相同） |
| `rings-ledger.js` | 两圈唯一台账数据源与差值/加总辅助函数（零依赖 ESM） |
| `verify-rings.mjs` | 独立校验器：题面全部加减恒等式、JSON 一致性、cubehelix/piecewise 复现 |
| `test/dim-helix-test.js` | vitest 套件：逐句算术、JSON 对账、库机制复现、`index.html` 标记、校验器退出码 |
| `index.html` | 双环五档可视化页：SVG 色环、台账表格、题面原账、推程滑块（可直接用浏览器打开） |

npm test
