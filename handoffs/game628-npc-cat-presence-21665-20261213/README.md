# 21665 店员与街猫恢复候选

本线玩法呈现接线，2026-12-13。独立入口 http://127.0.0.1:22026/ ，普通标题进入。

构建 `G628-NPC-CATS-a3634784b10a6116`，指纹 `a3634784b10a61168a662bbb5c629c49d6fcb5b796daa41e8f96618d6f07b80c`。唯一父版 `G628-BAKERY-BREAKFAST-6d078c861e9a55b2`，父指纹 `6d078c861e9a55b2fc9e453d9877f9fe83c0b4d00b1775cd119a70e1cb12efd0`，原21665文件保留供对照（最终HTTP核证该服务已离线；本席没有接管或重启它）。未改统一版、样板、主线、共享源、相机、界面或存档规则；未提交、推送或发布。

## 实际增量

- 恢复原街猫 `cat-sleep-idle`、`cat-ginger-idle`、`cat-floor-idle`，实际运行名带原流送前缀 `town-block-03/`。复用原GLB、原动画和原踏板，放入原街块模型组及显隐、释放生命周期；未新建AI或动画循环，不包含独立猫咖晚班经济/记忆，也未冒用瓦片身份。
- 给已有日程补实际落点：顾晓蔓 resident-01/fruit-stall `(6,1.5)`、叶万春 resident-04/grocery `(16,1.5)`、茉莉 resident-14/flower-shop `(55.62,1.5)`。依据当前GLB世界坐标与原居民/地点档案，不按模型根节点或过期花店坐标猜测。果摊与杂货铺沿用父版相同门面模型，未宣称已有独立水果店美术。不补不存在的银行/诊所。
- 修普通候场：保留逻辑到达时间用于排队顺序，呈现12分钟从进入相关视区的 `queuedAt` 算；离开相关区域后清理这一轮候场状态，返回可以重新候场。同一轮超时不会逐帧复活。居民身份、班次、路径、对话保留、5个名额/2个优先名额不改。
- `window.npcPresence()` 仅在主动读取时返回原生模型、动作、节点和流送状态，无写入口。此端口用于验证，未加常驻采样。

三猫共814256字节、940三角面，没有外链。来源、逐件SHA及内部复用范围见 `cat-assets.asset-index.json`、`evidence/cat-audit/AUDIT.md`。AssetIndex sidecar由交付校验消费，运行仍走原stream-index资产组，没有另建加载器。新增资源成本不代表全机帧率/显存验收；性能归DM线。

## 复跑与交接

`evidence/baseline/report.json` 是21665普通标题实测，已目击猫咖无猫和室内遮挡。`evidence/candidate-r2/report.json` 是本候选普通标题复跑，包含进出店、原柜台员工原生idle、实际商品购买一次和重进店（11步）；三猫、三店主及返街由下面同构建街面复跑覆盖。检查钱包扣3、全麦增加1、实际库存减少1；没有第二套钱/物状态。测试通过不代替画面验收。一次自动化长步行在x77.44超时的完整记录保存在 `evidence/candidate-r2-walk-timeout/`；未把它签成通过或擅改碰撞/性能逻辑。最终将面包房交易短链与完整街面/猫流送往返分别复跑，结果以ACCEPTANCE为准。

`evidence/street-cycle-r2/` 以另外11步补主角偏离店员的清楚画面和真实街块离开/返回，最终结果另见 `ACCEPTANCE.json`。

独立复查见 `evidence/independent/final-review.md`（实际构建队列、4项锚定撤修验红、原8/12分钟负对照、完整指纹及逆补丁逐字还原）、`evidence/cat-audit/final-review.md`（原streamer生命周期、原资源SHA、实际支撑面）和 `evidence/motion-audit/live-motion-review.md`（实际mixer/肩手节点，多帧动作，无新NPC姿势修正）。另以原生镜头视锥门限制候场候选，后街画外居民通过原路径和离屏释放逻辑退场，避免占满前街店主的普通名额；不改变广域路径相关判断，入场路线仍受保护。源码入口为 `build.py` 与闭集猫数据；因父版源码入口在共享树已有漂移，针对冻结构建做唯一锚点补丁，未把另一版本的crowd.ts冒充父版源码。

可单独复跑：

```sh
node handoffs/game628-npc-cat-presence-21665-20261213/evidence/independent/final-review.mjs
PRESENCE_URL=http://127.0.0.1:22026/ PRESENCE_CASE=local-recheck PRESENCE_EXTENDED=1 PRESENCE_SHOPS=0 PRESENCE_CATS=0 node handoffs/game628-npc-cat-presence-21665-20261213/verify-route.mjs
PRESENCE_URL=http://127.0.0.1:22026/ PRESENCE_CASE=local-street-cycle node handoffs/game628-npc-cat-presence-21665-20261213/verify-street-cycle.mjs
```

封包目录 `increment/G628-NPC-CATS-a3634784b10a6116/` 为明确白名单。对原父版的**新目录副本**应用：

```sh
python3 handoffs/game628-npc-cat-presence-21665-20261213/increment/G628-NPC-CATS-a3634784b10a6116/apply-increment.py PARENT_DIST NEW_DIST
python3 -m http.server 22026 --bind 127.0.0.1 --directory NEW_DIST
```

应用器核对完整父指纹、每文件SHA和最终构建指纹，拒绝原地覆盖/已有输出。必须同时消费host与配套physics引用，不拷到在途统一目录。交付已封包：10个白名单文件，共2290420字节；实际在新目录恢复并核对完整指纹通过，错误父版和原地覆盖负对照均拒绝。见 `RECOVERY-CHECK.json` 与 `ACCEPTANCE.json`。旧 `7d6cfd13158bb487` 的补跑在原名额占用边界上失败，红证据保存在 `evidence/street-cycle/`，不得接入；旧 `9be6b4e0d713d069` 仅未验草稿（只读端口调用名有误），已撤回，不应接入。

## 明确边界与归属

面包房桂兰在原营业时段存在且动作运行，购买也正常；当前父版室内几何会遮住整个视野，**室内员工的视觉验收仍不通过**。本增量没有动镜头或门面来掩盖它，接既有镜头/场景归属处理。街边三店主是接原在岗位置，未加新柜台劳动动画。居民不在场的真正闭店/离岗规则仍保留。未做全天每个时段、所有30居民、全分辨率与全机性能签收。

## Modern Web Guidance

我核对了 `efficient-background-processing` 的DOM内容可见性与后台动画建议；本次修改是原WebGL街块呈现接线，继续由既有场景生命周期控制，没有强加无关的DOM策略。
