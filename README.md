# botarena-entry

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/r9-max/botarena-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/r9-max/botarena-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete offline browser app where deterministic bot strategies duel over sealed-bid delivery orders, with step-by-step replay, a round-robin leaderboard and version comparison.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=b2a8gcyp&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>

# BotArena — 密封竞价机器人联赛

两名机器人对同一串 30 个配送订单密封竞价，低价者得单。同一订单序列交换座位打两个回合，总分定胜负。内置 6 个确定性策略机器人，含实时竞技场、逐步回放与胜负解释、循环赛排行榜、版本对比和开发者接口。**整个应用是单个静态 HTML 文件，离线打开即可运行，不发出任何网络请求。**

## 快速开始

- 直接用桌面 Chrome（或任意现代浏览器）打开 `game/index.html`。无需服务器、无需联网、无需安装。
- 或运行入口脚本，把交付物写到 `/output`（环境不允许写时自动回退到 `./output`，可用 `OUTPUT_DIR` 覆盖）：

  ```bash
  node main.ts                 # Node 22+，零依赖
  OUTPUT_DIR=/tmp/out node main.ts
  ```

  输出结构：`game/`、`screenshots/`、`dossier.json`（含文件清单与 `game/index.html` 的 SHA-256）。

## 规则

| 项目 | 规则 |
|---|---|
| 订单 | 每回合 30 单；每单需容量 1–5，价格上限 8–28 分（¢） |
| 容量 | 每方每回合初始 24 |
| 成本 | 3 分 / 容量，即 `cost = 3 × size` |
| 可见信息 | 双方只看到订单大小、价格上限和**自己**的剩余容量；看不到对手容量与出价 |
| 有效出价 | 整数，且 `cost < bid ≤ cap`，且剩余容量 ≥ 订单大小；否则视为放弃并记录原因 |
| 胜者 | 最低有效出价胜出；平局由固定座位优先（座位 0 胜） |
| 收益 | 胜者容量扣 `size`，得分 `bid − cost` |
| 整场 | 同一订单序列交换座位再打一回合（平局优先权随座位转移）；两回合总分高者胜，相等为平局 |

## 内置机器人

| 机器人 | 策略 |
|---|---|
| 低价走量 Volume | 出价 `cost+3`，前期跳过 5 容量大单保容量；抢单多但利润薄、容量消耗快 |
| 保利润 Margin | 目标利润 `max(5, 60% 成本)`，价格上限给不出至少 4 分利润就放弃 |
| 自适应 Adaptive v2 | 以 `capacity / (剩余订单 × 3)` 衡量容量压力并分档定价，末段果断花掉剩余容量 |
| 狙击手 Sniper | 只抢 `cap/size ≥ 4.3` 的肥单（后段放宽到 3.8），以 `cost+4` 出手 |
| 均衡 Balanced | 固定利润 `max(4, 55% 成本)`，上限不够放弃，最后 4 单降价清仓 |
| 种子随机 Seeded Random | 15% 放弃，否则在 `(cost, cap]` 内随机；随机源由 `(种子, 回合, 订单, 座位)` 哈希导出，完全可复现 |

另有旧版「自适应 v1」作为版本对比的基线（不参加联赛）。

以默认种子基数 `league`、每对 20 场计，当前联赛排名为：均衡 276 分、保利润 248、自适应 132、狙击手 125、低价走量 72、种子随机 45（每方 100 场）。这组数字本身就是可复现的——在排行榜页用同一种子基数重跑，结果不变。

## 五个视图

1. **竞技场 Arena** — 选机器人 A/B 与种子，逐单开标：双方出价、胜者、剩余容量、实时总分；播放 / 暂停 / 上一单 / 下一单 / 跳转，订单轨道可点击定位，未开标订单在日志中隐藏。
2. **回放 Replay** — 输入种子与双方机器人即可重建整场对局，逐步回放并逐单解释胜负原因（低价胜出 / 平局座位优先 / 仅一方有效 / 无人接单），页面显著位置显示种子与日志短哈希。含 3 场预置已完成对局。
3. **排行榜 Leaderboard** — 全部内置机器人两两循环赛，每对在多个种子上对打、每场双座位；胜/平/负、联赛分 3/1/0、平均分、平均分差与对阵矩阵。
4. **版本对比 Versions** — 版本 X 与 Y 面对同样的 3 个对手、同样的种子集合：逐对手胜负与总分、平均分差，并逐单列出**结果改变的订单**（胜者或版本方利润不同；仅出价不同但结果相同的不计）。
5. **开发者 Developer** — 机器人接口说明与示例代码；完整对局日志 JSON 导出（下载 / 复制）与导入（粘贴 / 文件），导入时重算哈希核对完整性并在回放页打开。

深链接参数（也用于生成截图）：`?view=arena|replay|leaderboard|versions|developer&seed=…&a=…&b=…&step=…`。

## 确定性与日志哈希

- 订单序列只由种子经哈希 PRNG（cyrb53 + mulberry32）生成；机器人是可见状态的纯函数。
- 引擎不使用 `Math.random`、系统时间或任何网络/存储 API。
- 因此**同种子 + 同机器人 ⇒ 对局日志逐字节一致**。日志带完整哈希与 8 位短哈希（cyrb53，非密码学哈希，用途是核对两份日志是否相同与发现改动）。
- 示例：种子 `arena-001`、自适应 vs 保利润 → 总分 88 : 123，短哈希 `0a144bb4`。

日志 JSON 结构：`{ version, game, seed, bots: {A, B}, rules, orders[30], legs[2]（含每单出价/有效性/胜者/原因/利润/容量与分数轨迹）, totals, result, hash, shortHash }`。

## 机器人接口

机器人就是一个纯函数：接收可见状态，返回整数出价（分）或 `null` 放弃。

```js
function myBot(state) {
  const { order, cost, capacity, ordersRemaining } = state;
  if (capacity < order.size) return null;   // 容量不够
  if (order.cap <= cost) return null;       // 无利润空间
  const pressure = capacity / (ordersRemaining * 3); // 开局 ≈ 0.27
  const margin = pressure > 0.34 ? 4 : pressure > 0.26 ? 5 : 7;
  const bid = cost + margin;
  return bid <= order.cap ? bid : null;
}
```

`state` 字段：`seed`、`leg`（0/1）、`seat`（0/1，座位 0 平局优先）、`orderIndex`（0–29）、`ordersRemaining`（含本单）、`order.size`、`order.cap`、`cost`、`capacity`（自己剩余容量）、`startCapacity`、`totalOrders`。引擎负责校验、判胜、扣容量、计分与生成日志；无效出价（非整数、≤ 成本、> 上限、容量不足）会被判无效并记录原因。

## 测试

```bash
node tests/run-tests.mjs      # 37 项断言，退出码 0 = 全部通过
node tests/screenshots.mjs    # 用本机 Chromium 重新生成 screenshots/（需 Playwright）
```

自测从 `game/index.html` 中抽取纯引擎，独立复算验证：同种子日志哈希一致、订单范围、全部机器人配对下 14,400 单的出价合法性/胜者/利润/容量/分数、交换座位、平局座位优先、无效出价拒绝、排行榜 3/1/0 计分与矩阵对称、版本对比一致性、日志导入与篡改检测、以及单文件离线（无外链、无 fetch、引擎无随机源）。结果见 `TEST_REPORT.md`。

## 目录结构

```
botarena-entry/
├── game/index.html        # 自包含应用（内联 CSS/JS，无外部资源）
├── screenshots/           # 01 竞技场 / 02 回放 / 03 排行榜 / 04 版本对比
├── dossier.json           # 项目档案（main.ts 会注入文件清单与哈希后写出）
├── main.ts                # Node 22 入口：写 game/、screenshots/、dossier.json 到 /output
├── tests/
│   ├── run-tests.mjs      # 确定性与规则自测
│   └── screenshots.mjs    # 截图再生脚本
├── TEST_REPORT.md
├── README.md
└── LICENSE                # MIT
```

## 许可

MIT，见 `LICENSE`。
