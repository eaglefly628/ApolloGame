# 街坊传话与自行车短班 · R2 独立候选

构建 `G628-CAUSAL-BIKE-R2-fffafd088f10f43c`。普通标题入口 http://127.0.0.1:21998/ 。分支 `codex/game628-causal-bike-20261206`；引擎基线 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a`，场景输入为冻结 R4 `G628-P0-INTEGRATED-R4-a3f1b403970b6a86`。未推送、未合并、未发布。

## 正常试玩

从标题进入、确认原角色，在小屋沙发休息到第二个镇内清晨。WASD 行走，Shift 跑步，靠近时出现交互按钮。现实日期与镇内日次分开；没有大模型依赖。

- 07:05 启明留全麦，07:07 实际离店，经原门走东站，保留公交 v0 的 07:27 接班与 07:30 首发。可在柜台附近请他取货时带回检查结果，也可以不托付。
- 12:15 露米来买午餐，桂兰转述症状并明说刹车只是猜测。启明 12:45 离面馆，12:55 在车店确诊，13:05 修好，13:08 走前街和原门，13:18 在 13:30 打烊前取货。公交 v0 班表 JSON 未改。
- 离线八小时后，这些本地约定补算一次。下一次营业时问桂兰，有转述她会更正，无转述她仍只知道自己的猜测。日期框可查过去实际得知的内容，晚得知的诊断不会倒灌到旧日期。
- 自行车短班在露米实际在场的维修位接：转轮→松开刹车排查→看挡泥板→调整→重新转轮→短程验证→归还结账。向内调错、缺复验或缺试车都不能结账。工资 30、经验 6 是候选配置，接班前显示，尚非正式经济定案。

新档仍从 06:50 开始，午休工作需要镇钟走到相应时段。验收脚本通过受控宿主时钟与原样 IndexedDB 在已关闭浏览器上下文间往返来加速离线夹具；它们从普通标题走键盘和按钮，不向模拟注入 QA 动作。不要把这些夹具说成正式快捷切时入口。

## 存档和边界

R2 沿用 R4 原 `game628-town-npc-runtime-v01` gameId／namespace、schema 1、`wutong-morning-v01` slot。余额、背包、账本、原交易号、前史和外观先恢复，再追加有版本案例。旧 R4 原 envelope 的浏览器验收只映射测试 origin 和角色外观，不 reseal 信封或重建钱包。

生活状态仍 v2，因果子版本升为 2。旧候选 v1 已发生事实和收据保留，只有未来预约改用午休窗；闭店未取单留待下一次营业。不同端口隔离浏览器存储，不自动搬走真实用户数据。21991 当前指向另一份冻结 R1 复查静态包，本线保留对照，R2 使用 21998；R1 实验 namespace 未删除。

正式自行车、工具握持和人物检修动作仍缺，窗口明确是轮轴检修示意。人物的公交与本案例门间路线已接，离线只补事实，不逐帧重播动画。本候选不代表全职业、全周模拟或最终美术已签收。Mac Chrome 实测，Windows 未实机。

## 复跑和恢复开发

场景接口见 `SCENE-INTERFACE.md`；美术来源与缺项见 `ASSET-STATUS.md`、`INHERITED-SOURCE.json`；可调工资和经验在 `bicycle-config.json`。七个 R4 动作源码依赖和原标题图已随源闭包收齐。

```sh
export TOWN_ENGINE_ROOT="$PWD"
node handoffs/game628-causal-bike-20261206/check-types.mjs
node_modules/.bin/vitest run --config handoffs/game628-causal-bike-20261206/vitest.config.mjs
node_modules/.bin/vite-node scripts/cart-logic-check.mjs game628-life-slice logic.ts
node_modules/.bin/vite build --config handoffs/game628-causal-bike-20261206/vite.config.mjs
node_modules/.bin/vite preview --config handoffs/game628-causal-bike-20261206/vite.config.mjs --host 127.0.0.1 --port 21998 --strictPort
```

同构建浏览器复跑：`node handoffs/game628-causal-bike-20261206/verify-case.mjs no-relay`，模式另有 `relay`、`manual`、`physical`；原 R4 旧档用 `verify-r4-legacy.mjs` 和其 `female` 参数。HTTP 校验用 `verify-http.py`。

封存包的 `runtime.tar.gz` 解出 `web/` 后可用 Python 静态启动；源码树保持 ApolloGame 的 `handoffs/` 和 `library/` 相对结构。完整 public 资产从同包 web 逐 SHA 恢复：在源码目录执行 `restore-public.py --web <解包后的web>`。引擎、锁定依赖由发布席 R4／PC 基础包提供，运行包不等于完整引擎开发 checkout。资产仅沿既有项目内部续作用途，不附加第三方再分发授权。
