# 猫咖场景接缝

保留原TownCrowd居民ID：米拉resident-05，苏曼resident-07。新显式动物ID animal-wapian；不能当第31居民。原绑定米拉(87.24,1.15)，门(89.98,2.25)，猫根(88.5,-.00394,1.86)，玩家静观位约(88.6,2.55)，在原店外人行面Y=-.004。没有新增室内门。

createCafeScene(world,life,morning,blocked)只消费已有world/生活runtime/Morning，返回open/contact/tick/isOpen/active/cue/cancel/evidence/dispose。每tick在crowd.tick之后调用，确保当帧实际居民位置与Visibility；Mira距玩家<2.5GU、玩家距窗边<1.65GU，安静观察还要距猫<1.65GU。前景连续时长不从存档补算；玩家位移>.07GU或其他交互接管就取消。原E／钓鱼／跑步键不改；本版在附近用闭集按钮。

唯一命令：location catcafe-window；cafe-accept；cafe-begin(target=session nonce)；cafe-cancel；cafe-finish(target=same nonce)；cafe-pay(target=shiftId)。通过原Morning.command→QueuedInputSource→同卡带→同SavePort写入，返回ok/message/id/replay。失败/写盘拒绝不发布钱、XP、事实或认人反馈；保存结果未知读同槽checksum。场景每条命令再核实体与营业窗；UI不授完成。

LifeState v2可选cafe v1；cafe(s)纯读当前/最早ready、报价与lease；recallCafe(s)纯读米拉个人已知与动物独立记忆。ready可次日营业时补验收，实际照料日期/镇日/时刻保留。原R4gameId/namespace=game628-town-npc-runtime-v01，schema1，slot=wutong-morning-v01。

正常只读window.cafeEvidence提供read/recall/scene/build，无业务写入或传送函数。window.caseEvidence继续只读。QA入口与正常入口分开，不用QA动作冒充实玩。
