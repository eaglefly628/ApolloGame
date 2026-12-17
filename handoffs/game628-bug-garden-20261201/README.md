> 2026-12-04 跨机续接入口：[`../game628-physics-life-pc-20261204/README.md`](../game628-physics-life-pc-20261204/README.md)。下文保留原候选的历史验证与限制，原端口及基线不代表本次迁机复验。

# Game628 捕虫小花园

2026-12-02。独立花园候选，替换此前裸平台和孤立花盆的场景组织。参考“game628@我的小屋”回执中的19007日间观感、R4资源版本，复用同家族雏菊、砖花床、绿院门、铺石、廊架、园艺木台和木凳；植物、场地与日照另做。没有搬室内窗斑或用背景图假装可走场景。

## 试玩

独立入口 `http://127.0.0.1:19094/`。WASD/方向键走路，Shift跑步，按住C压低轻步，Q拿/收网，J面向目标挥网。蝴蝶落稳停花后再抓；甲虫在真实低位分叉上，放轻脚步接近，普通脚步逼近会警觉后爬逃。场景中的园艺家具本轮是静态布景，不称已接家居经营交互。

档案与背包显示同一生活Inventory。满包不丢虫，网中保留；吃掉已有面包腾格后可重试。`?bag=full`为明确标记、独立4格真实背包练习。刷新恢复同一捕获回执，已入包不重复授予。独立新namespace `game628-bug-garden-r1-20261202`及对应world/full/QA库，不导入R2/20908用户档。

这是单独的小花园场景，使用整体构图的正常固定透视机位；16:9、21:9保持相同垂直参数。镇钟与生活规则继续运行，当前花园美术采用固定日光；未声称室外昼夜/天气联动或正式街区往返已接通。R2、小屋与20908原件不覆盖，不合主线、不推送、不发布。

## 接续开发

当前隔离源码根 `${CANDIDATE_CHECKOUT}`，候选相对路径 `handoffs/game628-bug-garden-20261201`。引擎底座 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a`，共享src未改。配置开发19093、固定构建预览19094，均strictPort，不停止其他服务。

```sh
node_modules/.bin/tsc --noEmit -p handoffs/game628-bug-garden-20261201/tsconfig.json
node_modules/.bin/vitest run --config handoffs/game628-bug-garden-20261201/vitest.config.mjs
node_modules/.bin/vite-node scripts/cart-logic-check.mjs game628-bug-garden logic.ts
node_modules/.bin/vite build --config handoffs/game628-bug-garden-20261201/vite.config.mjs
node_modules/.bin/vite preview --config handoffs/game628-bug-garden-20261201/vite.config.mjs
```

`art/scene.json`、`index.json`、`anchors.json`、`collision.json`、`camera.json`、`light.json`是闭集接入数据，模型/纹理经本地AssetIndex。旧镇模型/碰撞在本副本剥离，街区流送和NPC表现关闭；没有改共享renderer或另写物理。玩家仍原motion/overlap/collision/bounds/FaceDir，动作仍原D1专用网具片段，捕获仍原cart与唯一回执。甲虫朝向从实际树皮外法线取样，停点从最终花心/树皮几何取得；网口参数没有为了通过测试放大。

同源源码恢复包、固定网页包、媒体与最终验证索引见交付目录的PACKAGE-INDEX及VALIDATION。本README不将内部过程图或规则绿当成用户美术签收。
