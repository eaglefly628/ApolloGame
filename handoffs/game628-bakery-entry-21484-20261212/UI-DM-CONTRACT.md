# 面包房触发与回执交接

冻结来源：21484 `G628-AWNING-BOARD-e3ba2ffc00b978f9`。诊断副本：22024 `G628-BAKERY-ENTRY-2af4b61a480757b8`。只增加只读接口，原动作、存档、营业规则、钱物、门面、UI、相机和动画均不改。

## 原因裁定

原版普通标题已实测：06:54 在门外近点按E只通知07:00开门，仍在街上；07:01 原门位按一次E进入，随后购买一份、出店走动成功。UI旧失败记录仅拍到06:53的关门状态，没有记录随后那个点击的时间、busy或是否派发，不能唯一认定后续失败原因。旧脚本等caseEvidence.read().minute>=420后立刻点按钮，这不保证原I.busy已结束；Wt/Zo确实拒收保存中输入，所以存在这一时序风险，但旧记录没有busy字段，不能倒推为当次唯一原因。UI较新的normal-guilan-close也已正常进店。

旧脚本report.entry自称07:05 QA，但实际捕获clock为06:53，不能用脚本描述/URL at当作镇内时间。当前复验来自普通标题，无QA参数/改钟/传送setter，读取真实状态定位，移动仍走原输入/碰撞。

源码有一个1.18的旧标签分支，但其所属Rs数组不含morning-door-label，本版不可达。真正street-prompt-bakery与Morning.actions共用严格distance<.74，不能报成两个有效范围不一致。无朝向条件。详见独立AUDIT及door-node-trace。

## 权威约束

以下坐标是原2D地面Transform的(x,y)，文档用(x,z)表述三维街道落点。数值是当前21484配置；消费方继续走原动作，不另写距离/营业判定。

| 环节 | 实际范围与规则 | 成功判据／非成功 |
|---|---|---|
| 门外接近 | 门(60,.98)，严格半径<.74；无朝向门 | 测试负点实际(60,1.83)，距约.85，没有进店按钮；近点(60,1.07)距.09 |
| 试门 | 镇内分钟07:00≤minute<13:30 | 早于07:00按钮为“查看营业时间”，动作仍叫enter-bakery；它只显示通知，不写location，不发enter-bakery事件 |
| 营业进门 | 仍须原busy/overlay/公交/确认等守卫通过 | 原location保存成功后才moveTo：place=bakery、room=true、receipt.location=bakery-room；记录enter-bakery；落点(60,-38.84) |
| 找商品 | 当前wholemeal-shelf在(63.38,-39.76)，严格半径<.8，无朝向门 | 原canReachShelf；同一实体货架的全麦价签，非新增商品目录；其他陈列模型不自动等于可买SKU |
| 打开价签 | E或bakery-price-open，原动作open-shelf | confirmation.kind=buy、target=wholemeal-shelf；只有报价，没有付款；不要因有弹层就报已买 |
| 购买一份 | 原bakery-buy→Bt→Morning.confirm→LifeRuntime.dispatch；当前配置3元/份，UI仍读现有价格 | 原Bt在首个有效购买点击会刷新quote nonce，重试按原流程沿用，不能用刚打开面板时的旧nonce断言结算失败；processed[实际nonce].ok与ledger.id=buy:nonce、钱包/背包/库存共同确认；confirmed-buy只是通知事件 |
| 取消／返回 | bakery-return／原Escape返回流程 | 不扣钱、不进货；原逻辑恢复焦点；不要把保存忙显示的“购买中”当成真实买单 |
| 出店 | 出口(60,-38.4)，严格半径<.72；原exit-bakery | location保存后place=street、room=false、receipt.location=crowd-street，落回(60,.98)，有exit-bakery事件；还需实际走动验证 |

13:30是门入口的关闭门，当前代码没有给已经在店内的人额外增加buy时间门；本轮不改这个规则。营业后失败仍可能是保存busy、弹层、公交或不在范围；Wt/Zo在busy时拒绝且不排队。当前副本不改变此行为。

`act()`/`confirm()`返回true只说明尝试被处理，不代表业务成功。闭店act也返回true。不要把按钮出现、点击完成或函数返回true当作已进门/已结算。

## UI 与 DM 接口

诊断副本提供：

```js
const snapshot = iframe.contentWindow.bakeryInteraction(); // 同源；或者在宿主内直接读
```

无参数、无业务setter，返回structuredClone，不暴露写入方法。按互动节点或排错时读；这是包含交易历史的诊断快照，不应每帧轮询。

| 字段 | 实际来源与用途 |
|---|---|
| owner/entityId/modelKey | 原宿主与同一个player；不会另造商店角色 |
| place/room/minute/townDay/realDate | 原Morning与同一LifeRuntime；门时段看minute，现实日期与镇日保留原值 |
| guards | saving=I.busy，worldOverlay=原Y，及pause、portrait、caseModal、onBus、crossing；动作不见时先区分这些守卫 |
| bakery.open | 原bakeryDoorOpen，专指门能否进入；openedAt/closedAtMinute同源 |
| bakery.door/exit/shelf | 原at锚和原Ni距离；shelf.reachable直接读canReachShelf，不复制另一套几何规则 |
| actions/streetPrompts | 原Morning.actions/zt的实时数据；闭店enter-bakery对应提示可为“查看营业时间” |
| confirmation | 原报价状态及nonce；不能改返回副本来下单 |
| events | 原Morning.snapshot.events，包含真实enter-bakery、confirmed-buy、exit-bakery及其他生活事件；没有新增业务事件 |
| receipt | 原location、wallet、bank、bag、stock、ledger、processed、last的副本；只有一份钱物/账本。wallet/bank是按货币的对象，stock是时代/日次映射；last会被后续时钟保存覆盖，稳定核对用实际交易号对应的ledger/processed |

guards.worldOverlay在购买面板打开时正常为true，它是世界动作门，不能据此禁用购买或判断卡死；购买继续消费原面板可用按钮与Bt。输入继续走现有UI ActionSink/原E路由。接口没有enter()/buy()捷径，UI不直接改place/location/钱包或发新交易ID。长期源码接入请按这些原实例接线，当前bakery-read-port.js是冻结编译宿主的适配，不能把压缩变量名当跨版本API。

## 一次购买实证（冻结原版）

baseline/report.json：07:29报价时钱包40、全麦0、实际零售库存5；07:37一份购买后钱包37、全麦1、库存4；账本仅一条本次buy，实际购买nonce与processed/last一致；本次首点击前的面板nonce不是最终交易号。最初库存6→5是桂兰原有接待消耗，不应误算成玩家买了两份。07:38出店，07:39走到x61。消费配置仍可调，3元不是本轮另定的正式经济数值。

## 视觉阻塞与观察边界

原版entered-bakery、at-actual-shelf、actual-product-quote实拍被店内建筑几何大面积挡住，人物和陈列不可读。逻辑上已走到原实体货架并结算，**不能称肉眼选品/商店视觉验收通过**。本席不动门面资产、对话外观或镜头，供PM协调镜头/场景线处理；UI报价板本轮也没有换皮。

报价状态在尚未按购买时，曾因为通用I.busy显示“购买中…”且两个按钮禁用；当时钱包/库存/背包未变。UI应区分保存忙与购买事务，不把该字符串当交易回执，本轮不改UI外观/标签。

闭店前的普通实机负对照已覆盖；13:30边界为原源码核证，未等待到该时段重演。保存busy吞E是原代码的拒收条件，旧失败记录没有足够字段证明就是它。本轮没有改写任何业务规则，也不宣称修复了未证明的历史故障。
