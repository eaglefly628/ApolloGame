> 2026-12-04 跨机续接入口：[`../game628-physics-life-pc-20261204/README.md`](../game628-physics-life-pc-20261204/README.md)。下文保留原候选的历史验证与限制，原端口及基线不代表本次迁机复验。

# Game628 · 两个清晨的生活纵切

2026-12-01，本地独立候选。基于实体购买候选 `9c504fb48`，实际使用既有街景、同页门/对话接收者与面包房货架；不覆盖正式街区，不发布或合并。

试玩：http://127.0.0.1:19071/ 。构建标识见 `build-info.json` 与 HTTP `X-Game628-Build`，候选语义版本 `20261201-r1`。这是开箱可玩的场景入口，不必经过旧标题/捏脸流程。

## 自己玩一遍

1. 出生在面包房门口。点左下「E 进入 · 梧桐面包房」或按 E 进门。WASD / 方向键走路。
2. 顶部「工作」打开生活手记；也可走到右侧柜台找桂兰。接班、看单；第一次老周说「老样子」时问一句，或请桂兰提醒。
3. 关上手记，走到左前方独立的深色全麦面包架，面向它按 E，选「帮工：取这份面包装袋」。这不会放进自己的购买背包。拿错可以重新找，不因关系分数锁死任务。
4. 回工作页，合纸袋、递给老周、收工领薪。重复核对不会再发。已做完但没领就睡觉的班，之后可按原班次补领一次。
5. 睡到下一镇内清晨，回到同一面包房接第二班。这次可以选「记得：一份全麦」。亲自做完才有工资，睡过未完成的班不给工钱或未做的技能。
6. 工资样例路径为钱包 `40 → 60 → 80`，银行仍是 `160`。在实际架上打开单品价签再购买，花款、减库存和加入随身背包是一笔提交；刷新后仍在。
7. 背包可叠放、拆堆、整理、快捷使用食物。杯子固定桌面放置/收回是明确标注的状态测试，尚未绑定真实小屋摆放画面。
8. 「测试」可往返现代/古代测试区，画面仍借用同一个面包房。钱包和背包保持一份，价签按当地配置显示；手表在古代无授时网络，会说明原因而不丢弃。默认共用计价，双币显式换汇也有测试覆盖。它不是正式穿越入口。

可随时歇一会儿、买东西或离开，不靠饥饿、租金倒计时或好感阈值逼玩家打工。

## 一份状态与复用边界

生活状态由 `library/game628-life-slice/logic.ts` 的受控 TS 卡带解释具名 Signal；整个候选只用一份 LifeState。Inventory 的堆叠/增减/拆并/整理和 Memory 的本地检索来自共享能力；版本化存档使用 SavePort / sealEnvelope / openEnvelope。没有复制背包、记忆核或存档引擎。

原 `demoEconomy` 已从本候选执行路径移除。货架的 ShopEconomy 只投影同一账本与 Inventory，购买必须有实际目录内的当前价签。工资号按存档、镇内日次和班次固定，交易号内容冲突拒绝。状态先通过校验并写入存档，才对外发布；失败回退，不公开未持久化的余额。

人格慢变量与精力/心情分开。问清和认真接待会留下小的长期变化；老周的回话与桂兰对接待的评价来自实际事件，不靠好感分数开关。关系有方向，个人索引只保存本人知道的部分。

主策 30 个稳定居民 ID、18 件前史、70 条有方向的已有关系随开档保留。玩家初始不知街坊旧事。生日换号不换人；前史只有相对日次时不伪造现实日期。现实日期由宿主注入，睡觉只推进镇内日次。生日庆祝、年度增龄、每月租金自动流程、完整修车传话故事与 30 人自主日程不在这两班验收中。

## 启动与复建

在本候选所在隔离仓库根运行：

```sh
npm ci
# 从同源项目资产恢复 handoffs/game628-world-interaction-20261126/site，
# 再只读链接到 handoffs/game628-life-slice-20261201/site。
node_modules/.bin/vite build --config handoffs/game628-life-slice-20261201/vite.config.mjs
python3 handoffs/game628-life-slice-20261201/fingerprint.py
python3 handoffs/game628-life-slice-20261201/serve.py
```

只监听回环，默认 19071；`GAME628_SHOP_PORT` 可改独立端口。保留该旧环境变量名是复用服务器兼容接口。`node_modules` 和 `site` 在本机为只读依赖链接，不是可分发源码。`library/` 被基线 Git 忽略，但本候选的五份卡带源码/JSON 是必需文件，打包清单不能漏掉；本轮未提交任何文件。

```sh
node_modules/.bin/vite-node scripts/cart-logic-check.mjs game628-life-slice logic.ts
node_modules/.bin/tsc --noEmit -p handoffs/game628-life-slice-20261201/tsconfig.json
node_modules/.bin/vitest run --config handoffs/game628-life-slice-20261201/vitest.config.mjs
python3 handoffs/game628-life-slice-20261201/generate-content.py --check
node handoffs/game628-life-slice-20261201/verify-life.mjs
```

浏览器测试用独立 Chrome context，不清理玩家的浏览器存档。默认测试入口为同端口 `?qa=1`；普通入口不暴露测试动作接口。存档隔离前缀为 `game628-life-slice:`，信封 schema 2，版本 1 走明确迁移；坏档/新版本档拒绝读取而不静默覆盖。配置随存档快照保留，更改经济 JSON 对新测试档生效，不静默改老档余额或价目。

[接入接口](INTEGRATION.md) · [经济可调表与待定问题](ECONOMY.md) · [验证与限制](VALIDATION.md) · [界面设计](DESIGN.md)
