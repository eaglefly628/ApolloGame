# 场景接入契约

`createCaseScenePort(life, command?)` 在 `case-contract.ts`。必须复用现有 `LifeRuntime`；可把场景已有的命令包装器作为第二参数传入，补当前镇内时间和地点。不得新建余额或库存。

- `perform(kind,args)`：只接 `case-ask`、`case-relay-request`、`case-relay-now`、`bike-accept`、`bike-spin`、`bike-brake`、`bike-fender`、`bike-adjust`、`bike-road`、`bike-return`。返回持久事务的 `{ok,id,message}`；失败不写部分工资或经验。
- `read(owner,date?)`：个人已知投影，只支持当事人 resident-03 / resident-08 / resident-19。date 是现实日期 `YYYY-MM-DD`，返回截至该日已学到的来源、依据、发生/获知时间及更正关系。不要向普通 NPC 注入全局真实诊断。
- `state()`：只读克隆当前案例状态，供任务/动作系统投影，不可反向赋值。
- `onCommitted(callback)`：只发订阅后新提交的 case 事件；加载的历史事件不重复播放，回调事件是克隆。特效和动作读取事件，不决定诊断或结算。返回 unsubscribe。

## 写入与动作映射

`case-ask {target:residentId,item?:date}`。`case-relay-request {amount:1|0}` 委托/取消转述；`case-relay-now` 需要桂兰柜台和启明实际已知检查结果。`bike-adjust {amount:integer}` 为绝对偏移，范围 -2..2，1/2 能消除接触；任意调整都会清除转轮和试车的验收。重复使用同一交易号不会重发工资；正常交互也不能第二次结账。

实际主机通过 `Morning.command` 和同一个 SavePort 派发；场景负责真实距离、人物可见性、输入租约。当前实现桂兰柜台 x59.4,z-40.62，维修记录/操作台 x101.9,z1.55，取货位 x99.3,z1.7；半径见 `CASE_CONTACTS`。启明使用既有司机 Transform 的实时位置，不通过此表生成替身。露米入口必须有真实可见的3D actor且距玩家小于2.4；空维修位不提供当面问诊。

对话为原生 modal，打开时暂停世界移动输入，关闭返还；Esc 由原生 dialog 处理。不抢钓鱼/捕虫键。退出使用原随身账户的保存并退出，同页返回标题。

## 事实、存档与时间

稳定订单 ID：`${saveId}:zhou-bike:day${caseDay}`。步骤 07:05 留货、12:15 桂兰向午餐来访的露米转述并猜刹车、12:55 查出挡泥板、13:05 NPC 修好、13:18 取货。玩家接单后 NPC 不代做维修，取货推迟到真实验收归还。货架售罄不会强行建留货约定。

案例扩展子版本 2，依附原生活状态 v2。持久化、唯一交易号、离线水位、Web Locks、钱包与背包都沿用原实现。现实日期由主机 Asia/Shanghai 投影，在存档锁内刷新后生成，模拟层不读墙钟。没有大模型依赖；离线补算不会向玩家发 NPC 工资或技能点。旧 R4 原信封可按原 codec 读取；浏览器旧档夹具仅映射 origin，不改信封或重新建余额。

事件的 `case` 含 orderId、topic、claim、certainty、evidence、corrects；个人 knowledge 含 source、from、learned、correctedBy。原猜测保留，更正只附到实际收到更正的人。场景重放不得把加载全部事实当作 NPC 全员知情。

## 表现边界

正式自行车独立轮/挡泥板节点与人物动作缺项见 `ASSET-STATUS.md`。现有临时示意架只读取偏移和操作事件。本案例启明的晨间离店→东站、午休面馆→车店→面包房按原街道与真实门阈值接入，同stable ID的3D actor用于距离判定；既有2D晨间路径不冒充午间位置。开门与外景深度之间是原门portal，不把人工38米偏移当步行路程。完整人物修车动作尚未接入；离线事实按本地事务完成，不重播整段动画。

闭店守卫：逾期取货只在07:05≤镇内分钟<13:30处理；事实使用实际处理日/分，原订单ID、留货库存归属仍属于订单日。次晨未取单在07:05–07:11有补取访问，非值班遛狗仅微调到07:25起，公交v0工作时段不改。CASE_TIMES在case-types.ts单一导出。旧v1完整/部分历史保留，仅修改未来预约；R4没有causal字段的旧原信封按原codec兼容；不跨浏览器origin自动搬用户数据。

R2现场门：维修短班入口只在露米真实3D actor可见、距玩家小于2.4且玩家位于检修/取车位时出现；每项bike操作重新核验。12:15她在面包房时空车店不提供假当面对话。维修演示在12:50恢复后实走到车店接单、12:55起检查，不以无人静态锚点代替露米。

R2旧档口径：原R4 gameId/namespace/slot不变。先保留余额、背包、交易号、前史与外观，再只追加有版本案例。21991/R1旧实验namespace原样保留，正式R4原信封不必重封为另一gameId；不同端口的真实用户档不会被脚本自动搬走。
