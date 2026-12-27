# BotArena 测试报告

- 日期：2026-12-28（Asia/Shanghai）
- 环境：Node v24.22.1（代码目标 Node 22+，零依赖）；Chromium 158（本机 provisioned build，经 Playwright 驱动）做浏览器 QA 与截图
- 被测文件：`game/index.html`（72,425 字节，SHA-256 `b68d6da7251b0a0d3de177616789101eb5b0421cd8bc1f2d2a2958341a303b7f`）

## 1. 引擎自测 `node tests/run-tests.mjs`（退出码 0）

自测从 `game/index.html` 抽取纯引擎（`/*ENGINE_START*/…/*ENGINE_END*/`），独立复算而非复用引擎结论：

```
PASS  determinism: identical canonical log
PASS  determinism: identical hash  — hash=0a144bb47b0ea7 short=0a144bb4
PASS  determinism: seeded-random bot reproducible  — hash=02485e60
PASS  different seed => different order sequence
PASS  orders: 30 per match, size 1-5, cap 8-28 (200 seeds)  — sizes seen=1,2,3,4,5 cap range=8-28
PASS  rules: legality/winner/profit/capacity/score recomputed (14400 orders, all pairings)
PASS  swap: leg1 seats A/B, leg2 seats B/A
PASS  swap: identical order sequence both legs
PASS  swap: capacity resets to 24 in leg 2
PASS  tie: every tied order won by seat 0  — 18 tied orders
PASS  tie: leg1 ties go to A, leg2 ties go to B (priority follows seat)
PASS  invalid: bid == cost never wins, reason recorded
PASS  invalid: bid > cap never wins, reason recorded
PASS  invalid: non-integer bid never wins, reason recorded
PASS  invalid: bidding without capacity rejected
PASS  both pass => 0:0 draw
PASS  league: match count = pairs x seeds  — 300 matches
PASS  league: every bot played (n-1) x seeds
PASS  league: points = 3W + D
PASS  league: W+D+L = played
PASS  league: head-to-head matrix symmetric
PASS  league: table sorted by points  — balanced:276 margin:248 adaptive:132 sniper:125 volume:72 random:45
PASS  league: reproducible
PASS  versions: games = 3 opponents x 10 seeds per version
PASS  versions: per-opponent scores sum to aggregate
PASS  versions: changed orders really changed winner or version profit  — 652 changed of 1800
PASS  versions: W+D+L = games for both  — X avg=65.6 Y avg=70.8
PASS  log: JSON round-trip validates, hash ok  — short=1e72a0ad
PASS  log: tampered log fails hash check
PASS  log: garbage rejected
PASS  bots: at least 4 league bots incl. volume/margin/adaptive/random  — volume,margin,adaptive,sniper,balanced,random
PASS  explain: every order explained with bids and verdict
PASS  offline: no http(s) URLs
PASS  offline: no external script/link/img resources
PASS  offline: no fetch/XHR/WebSocket
PASS  determinism: engine uses no Math.random / Date.now
PASS  ui: five views present

37 passed, 0 failed
```

覆盖要点：

- **确定性**：同种子同机器人两次运行，规范化日志逐字节一致、哈希一致（`arena-001` 自适应 vs 保利润短哈希 `0a144bb4`）；种子随机机器人可复现；换种子订单序列不同。
- **规则合法性**：全部 30 种有序配对 × 8 种子 = 14,400 单逐单复算——有效出价满足 `cost < bid ≤ cap` 且容量足够，胜者为最低有效出价（平局座位 0），利润 `= bid − cost`，容量与累计分数轨迹、总分、胜负结果全部对账无误。
- **交换座位**：回合 1 座位 A/B、回合 2 座位 B/A，订单序列完全相同，容量每回合重置 24。
- **平局优先**：双方同报最低价时，18 单平局全部由座位 0 胜；回合 1 归 A、回合 2 归 B（优先权随座位转移）。
- **无效出价**：出价等于成本、超过上限、非整数、容量不足四类均被拒绝并记录原因；双方全放弃为 0:0 平局。
- **排行榜计分**：6 机器人循环赛 300 场（每对 20 种子 × 双座位），联赛分 `= 3W + D`，对阵矩阵对称，排名与平均分可复现（均衡 276、保利润 248、自适应 132、狙击手 125、低价走量 72、种子随机 45）。
- **版本对比**：自适应 v1 → v2 对同样 3 对手、10 种子，平均分 65.6 → 70.8，结果改变 652/1800 单，逐对手汇总与总汇总对账一致。
- **日志导入导出**：JSON 往返校验通过且哈希核对一致；篡改总分后哈希校验失败；垃圾输入被拒绝。
- **离线单文件**：无 http(s) URL、无外部 script/link/img、无 fetch/XHR/WebSocket；引擎代码无 `Math.random` / `Date.now`。

## 2. 浏览器交互 QA（Playwright + Chromium，file:// 打开）

13 项断言全部通过，控制台/页面错误 0，网络请求 0（仅 file:// 文档本身）：

- 竞技场：下一单/上一单/播放自动推进/跳到结尾出胜负横幅；换机器人与种子重新开局。
- 回放：预置对局打开、逐单解释文本生成、种子与短哈希显示。
- 排行榜：6 行排名渲染；换种子基数重跑。
- 版本对比：结果改变订单表渲染（表头 + 120 行上限）。
- 开发者：导出 JSON 可解析且带哈希；导入后自动打开回放且哈希核对通过；篡改日志导入给出不一致警告。

## 3. `main.ts` 输出验证

- `OUTPUT_DIR=/tmp/botarena-out node main.ts` → 写出 `game/index.html`、`screenshots/` 4 张、`dossier.json`（注入文件清单、`gameIndexSha256` 与字节数），退出正常。
- 不可写目标（`OUTPUT_DIR=/tmp/botarena-blocker/sub`，ENOTDIR）→ 打印警告并回退到 `./output` 写出同样结构，未强行写系统目录（验证后已清理本地 `output/`）。
- 未实际写 `/output`（按任务约束只实现逻辑）。

## 4. 截图（1600×1050，本机 Chromium 实拍，非合成图）

| 文件 | 内容 | 大小 |
|---|---|---|
| `screenshots/01-arena.png` | 竞技场实时对局（种子 arena-001、短哈希 0a144bb4 可读，第 18/60 单） | 341,691 B |
| `screenshots/02-replay.png` | 回放（同种子同哈希可读，第 37/60 单，含平局座位优先解释） | 239,398 B |
| `screenshots/03-leaderboard.png` | 排行榜与对阵矩阵（300 场） | 347,012 B |
| `screenshots/04-versions.png` | 版本对比（v1 vs v2，改变订单表） | 251,008 B |

再生：`node tests/screenshots.mjs`（需本机 Playwright + Chromium；游戏本身无依赖）。

## 5. 已知取舍

- 日志哈希为 cyrb53（非密码学哈希），用途是核对两份日志是否一致与发现改动，不防蓄意伪造。
- 版本对比「结果改变的订单」在页面最多显示前 120 单（总数会标注）；引擎返回完整列表。
- 订单的价格上限与大小独立均匀生成，因此少数订单上限 ≤ 成本、无人能合法出价——这是规则的一部分，界面与回放解释会明确说明。
