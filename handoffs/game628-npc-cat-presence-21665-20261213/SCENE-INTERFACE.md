# NPC/街猫呈现增量接口

父版只认 `G628-BAKERY-BREAKFAST-6d078c861e9a55b2`，候选版本及SHA见 `increment.json`。本席归属：原 TownCrowd 的候场/呈现接线、地点数据、原街猫资产组接回；引擎、模型制作、镜头、UI、经济与存档所有者不变。此包不应直接覆盖另一席在途构建。

没有新输入。方向键/WASD、Shift、E与原菜单流程保持；买卖仍由原交互及SavePort执行。没有强制角色出场、强制开店、加钱、创建背包物或改镇钟的接口。

居民仍是原world的resident-01…resident-30，由TownCrowd管理每镜头最多5条lease、其中2条优先余量；镜头候选门复用原生 `jn` 视锥球测试。新增地点是原逻辑ID的实际点，不新建居民、班表或工作状态。旧的广域相关判断继续用于路径连续性；当前目标在镜头内的入场路线不因起点在镜头外被清掉。对话保留、司机和原店内桂兰cut分支保持。

街猫是原streamer持有的 `town-block-03/cat-sleep-idle`、`town-block-03/cat-ginger-idle`、`town-block-03/cat-floor-idle`，连同原踏板随chunk03创建/显隐/释放，不由TownCrowd名额管理。它们是原街面装饰动物；没有新照料、猫咖收益、命名或记忆写入。不要另在root world再造同一组猫。

已有只读接口 `caseEvidence.crowd()` 可读 logical、leases、waiting、changes；changes中的wait/enter/release/wait-ended是**呈现事件**，enter不是玩家入店或劳动完成，不能拿它结算。新增只读 `npcPresence()` 用于本线诊断：actors的model/pose/visibility/state、原生action/mixer/node快照、instanceIds与stream快照。仅主动读取时工作，无订阅循环；不要在正式HUD每帧调用。

资源走同源stream-index，三个原GLB总814256B，原生AnimState3D与AnimationMixer负责播放。AssetIndex来源/许可侧车已随白名单提供，用于交付校验，不冒称它替代了父版stream-index运行协议。不要把独立猫咖晚班的猫/经济混入本包。

接入先用包内apply-increment.py对精确父版生成新目录，核对最终指纹，再从普通标题复跑；合流其它镜头候选时须在对方源位重新合并小修改并重测，不能用本包整块host覆盖其改动。室内遮挡仍移交既有镜头/场景归属，不能因居民模型或stage.visible存在就签视觉通过。
