# 三人因果与自行车短班 · 既有卡带扩展

接受本地纵切：按2026-12-06任务单在独立R4副本补齐 bounded TS cart 故事规则，继续 meta.allowTs/features.tsCarts；不新增共享系统、存档或另一余额。

已实查 R4 cart（Fact/Knowledge/MemoryEntry/processed/ledger）、LifeRuntime（QueuedInputSource/KeyBinding/cart/SavePort/版本信封/Web Locks）、memory-core.normalizeEntry/recallFrom、inventory、debug-trace。已有约束能组合，缺失的是案例数据与闭集命令分支，不需要扩共享引擎。拒绝另建存档/余额或调用模型编造事实。

事实正文仍只写events一份，个人knowledge仅存各自范围与引用；新增来源、推测、更正标记、约定和同一维修单状态是有版本的可选case扩展。旧R4状态无此扩展时在本候选合法升级，前史/钱包/库存不覆盖。案例默认第2镇日，07:05留货→12:15转述猜测→12:55检查→13:05修好→13:18取货；该案例日原07:11代办交付由留货取货替代，避免重复扣库存，候选说明明确此分支。其他日原早班保持。

离线沿原hostTime+clockCarry水位补算，固定eventId/orderId去重；关模型、8小时、同时间重登及回拨验证。显示日期与镇日分离，查询先个人已知索引再日期/主题检索；保留旧猜测、更正及传话链。

自行车只采用原生规则/交互、原复式交易与XP，真实选择操作后才结账；检查轮转异响、制动无关、查看挡泥板、调整、再次轮转及试车，工资/XP标可调；NPC离线完成不授玩家工资或技能。检修/取车落点用R4绑定101.9,1.55与99.3,1.7，正式室内由场景线接。

界面沿用R4 apolloBrocade与LayoutNode，按钮只发闭集action；无模型依赖，无新物理。游戏规则只在此候选卡带；独立开发端口21990；R2普通预览21998，21991保留为R1复查对照、R4原save namespace（独立预览origin隔离），不覆盖20914或既有版本。普通场景入口验证与受控宿主时钟夹具分开记录。交付含TS卡带门、专项回归、真实浏览器、有/无转述与维修正负例，以及独立复查。

R2沿现有Morning path-follow与TownCrowd lease/route接午休访问，公交v0 JSON不变；门阈值portal与持续目标沿现有actor管线修正，不新写物理或共享移动system。没有变更的LayoutNode不再反复提交HUD，保留实际按钮节点；仍通过mountUI闭集动作。

R2旧档口径：原R4 gameId/namespace/slot不变。先保留余额、背包、交易号、前史与外观，再只追加有版本案例。21991/R1旧实验namespace原样保留，正式R4原信封不必重封为另一gameId；不同端口的真实用户档不会被脚本自动搬走。
