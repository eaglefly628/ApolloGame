# 捕虫小花园 · 能力与施工边界

2026-12-02。接受用户的新场景返修：复用已验证捕虫cart、生活Inventory/事务存档、原生运动碰撞与D1动作；新增内容是本地场景/资产/碰撞数据，不需要新增共享引擎能力。TS卡带沿用既有例外，新canonical game628-bug-garden只转发本候选同一bugs.ts，id改为cart-game628-bug-garden，动作/系统/协议和冻结网口参数不改。

现有组合：Model3D/AssetIndex/buildMaterialCatalog承接固定GLB及纹理；Camera3D/Light3D/Sky3D/Fog3D/Post3D承接可复看室外美术；Transform/Shape/Mass＋原motion/overlap/collision/bounds承接可走空间；BUG_NET_DRIVER＋原t2-animation-driver承接动作；LayoutNode＋house Brocade语义色承接工具栏/背包；原SynthAudioPort保持捕获/挥空/惊逃声音。角色与虫仍同一个场景Engine，生活事务仍原life-runtime一份Inventory/余额，无第二玩家物理或新增奖励经济。

小屋线已回精确参考与可复用原件：共享主目录 handoffs/game628-my-home-v5-local-bounce-20261202/GARDEN-ART-REFERENCE.md。本线统一制作，art/与public/art/garden由美术制作负责；host.ts由接入负责；bugs-config.json/位置fixture/canonical由规则接入负责。任何新锚点必须来自实际最终几何，网口/遮挡不为画面或验绿放宽。

这是独立专用花园；剥离R2副本里的旧平台/街区模型与碰撞、关闭街区流送和NPC入场，不改变原R2。新存档namespace与空闲新端口隔离，用户正式综合版及小屋不操作。使用花园整体构图的正常固定游玩镜头，16:9/21:9同垂直尺度，不拿临时特写充验收。镇钟/生活存档继续沿用；当前花园是日间美术候选，室外昼夜光照联动未接。

验收先看正常镜头空间/材质/形体/光照/承托，再实际走到两虫点并挥网；规则绿、制作人几何自检、独立美术观察和用户认可分开。范围见evidence/review-scope.md。当前文档是施工计划，不表示画面已达到小屋或被用户批准。无共享src变更，不合主线、不推送、不发布。
