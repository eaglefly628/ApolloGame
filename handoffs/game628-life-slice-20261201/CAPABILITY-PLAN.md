# Game628 长线生活纵切能力计划

2026-12-01；独立 worktree 基于 9c504fb48（shop-floor 实体购买候选），不提交/发布/合并，不改共享引擎、renderer 或 UI。主策五文档为数据来源。

## 实查与组合

- SavePort + sealEnvelope/openEnvelope：版本化完整状态信封、checksum、迁移和 LocalStorageSavePort；不手写 localStorage。
- t2-inventory 的 invAdd/invRemove/invSplit/invMerge/invSort：唯一随身背包，原子前预检容量；不另建 owned Map。
- t2-memory 的 normalizeEntry/recallFrom：个人已知索引检索；事件档案只一份，定向关系引用真实事件，不复制全知记忆。
- 既有 dialogueCapability + interactionCapability：借 shop-floor 的同页真实街景/店主对话和实际面包货架；显式 shopkeeper-1→resident-03，旧行人ID不当主策身份。不接奶茶店。
- LayoutNode/mountUI + apolloBrocade：已有 Game628 纸木配色。生产线手册 save-platform/base-lib/events-logic/UI 已核查。

CraftRecipe 能原子改资源但不提供持久交易号去重、复杂事实/个人知情范围或背包跨值原子结算；Inventory 是纯函数，没有 Signal 快捷消费 system。不会宣称现成系统已经覆盖这些语义。

## 已有 TS 卡带通道（本候选）

沿 CLAUDE.md「TS 卡带例外」：library/game628-life-slice/meta.json 明示 allowTs，manifest 同标记；logic.ts 导出 cartCapability，以既有具名 Signal 驱动生活规则，纯 POD LifeState 保存，使用 Inventory/Memory 纯函数，trace opt-in。走 cart-logic-check 真引擎空跑门。它是本游戏候选规则债，不注册通用新引擎能力、不在 handler 写世界、不将已有规则解释器重新包一份。此通道已被仓库允许，不申请跨游戏的新 system。

余额只有 LifeState.wallet/bank 一份，货架 ShopEconomy 适配器只读并投递同一动作。交易唯一号存入账本：同ID同payload只回执一次，异payload拒绝；工资号由存档/镇内日次/班次产生，不由重进/现实日期重置。状态提交后再保存，存档异步串行；坏档报错，不初始化覆盖。

## 内容与范围

30居民/18前史/35关系对从主策确定性生成，保留历史相对日次和个人范围。双时钟明确区分，同现实日睡到次日不改现实日期。人格慢变量与精力/心情拆开；至少一处请教/记住熟客的自然反馈，不以关系分数封锁上班。两班按实际动作完成才发工资，跳过无工资。

跨时代暂用明确测试切换；一份钱包/背包持续、不复制。货架当地价格显式单位；共用计价/显式换币为可配置候选，不无提示换算或双扣。时代限定品可携带，本地不可使用/出售给原因。已有可配置普通家具杯子可放桌/带回，沿小屋候选固定摆位约定，不声称正式自由摆放。

## 验证

cart-logic-check、模块 tsc/vitest/build、独立复查+去重撤修验红；真实入口从面包房上班→问老样子→动手完成→领薪→睡到次日→记住→再领薪→实际架上购买；刷新恢复、交易重放、跨时代往返保存、防复制丢失；UI validate/审计、320窄屏、真实截图。场景和素材基线单列，不冒称正式世界互通或最终美术签收。

## 独立架构复查

2026-12-01 cloth_review 实查后通过；授权仅来自CLAUDE TS卡带例外。运行侧仍必须检查 features.tsCarts/meta.allowTs、cap.id，规则全部在cart system，StringVar载POD、Signal驱动；cart-logic-check仅签装载，业务与真实入口另验。
