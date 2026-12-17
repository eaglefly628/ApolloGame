# 生活纵切接入契约

消费 `createLifeRuntime({port,now,realDate,features:{tsCarts:true}})`，先校验 meta.allowTs、manifest.allowTs 与 cartCapability 身份，再装配既有 Engine。功能开关关闭时拒绝运行。此例外只覆盖本卡带，不是 Game628 任意 TS 规则授权。

- `read()` 返回已提交状态副本；`context()` 给场景每帧读取少量位置/版本字段，避免每拍复制整个存档。
- `dispatch(kind,args)` 异步通过 QueuedInputSource → KeyBinding → cart system → 候选验证 → SavePort。成功落盘后才发布状态；保存期间拒绝重入，不排出另一条余额。
- `view(tab)` 是 LayoutNode 的只读 DTO。`onChange` 通知不承载业务，异常观察者不能中断保存。
- `setLocation(scene)` 由实际场景完成切换后调用。本候选正式可进入街景与 bakery-room；home-room 只用于固定摆位状态测试。
- `beginQuote('display-bakery-room-wholemeal',interactionSequence)` 在实际命中价签后调用。`economy.buy(store,product,1)` 须匹配目录、商品、时代、镇内日次和当前版本；同凭据精确重放只回同一成功结果，数量冲突或过期拒绝。显示 `stock/owned/balance/bag` 不建立第二份 Map。
- `flush()` 等待当前保存；`dispose()` 卸载观察与运行器，不取消已经进入 SavePort 的事务。实例只对应一个存档；多窗口并发写同一槽位未验收，不应宣称分布式事务/防作弊。

首批业务动作闭集：start/read-order/ask/remember/help/take/bag/serve/pay、sleep/rest、buy、deposit/withdraw、use/sort/split/merge/place/pickup、era/exchange、location/real-date。UI只发动作，规则不在回调或 LayoutNode 里实现。金额为整数，读取与动作参数都走候选校验。`pay({target:旧班次ID})` 可补领已完成但未领的工钱；工资账本仍按原班次固定号防重。

场景身份显式对应 `bakery-talk / receiver-bakery-talk / shopkeeper-1 → resident-03`；室内 `bakery-work → resident-03`，`life-leon → resident-08`。旧 crowd 的 resident-01…04 仍是旧行人占位，绝不据同名覆盖主策居民。桂兰/老周暂借已有角色外观，不表示人物美术已按年龄和职业签收。

宿主用一个 `life-dialog` 原生弹层承接生活页，实际物品与对话用既有 world-modal；两者互斥，背景输入暂停，Esc关闭并返焦点。HUD挂载容器为life-hud-host，与LayoutNode根life-hud分开，防止全局ID冲突。取货、开门和购买仍走既有距离/面向/遮挡交互。

主策数据与存档接缝可供正式场景线消费，但本轮未写正式街区、不接旧试玩临时钱包，也不自动导入不存在的历史购买记录。现实日期默认宿主配置Asia/Shanghai；时区仍是待讨论的产品选择。没有正式切时代入口，era动作只签状态测试。
