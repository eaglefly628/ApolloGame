> 2026-12-04 跨机续接入口：[`../game628-physics-life-pc-20261204/README.md`](../game628-physics-life-pc-20261204/README.md)。下文保留原候选的历史验证与限制，原端口及基线不代表本次迁机复验。

# 梧桐镇 · 节庆草靶挑战

构建ID `G628-FESTIVAL-TARGET-V1`，2026-12-02。本地独立候选，正常入口 **http://127.0.0.1:21966/**，无需QA参数。只在本候选接入K成品和TA模块，未改统一版本、共享引擎源码或正式资源库，没有提交、推送、合并或发布。

在场地内向左下拉后松手：拉长增加拉力，改变拉的方向调整抬高角度。也可使用有名按钮微调，再按“投出”；键盘↑↓调角度，按住空格蓄力、松开投出。轻点、取消触控或失去指针捕获不消耗次数。五发结束出现结算，点“重来”或在结算时按Esc开始下一局；本轮分数与次数清空。当前单局为内存状态。

近低台、远高台草靶同用K最终模型，远台分值更高。靶心、砖红环、外奶白环、草缘分别为近台30/20/10/5、远台50/35/20/10；色带之间露草归相邻外档。木屏、木台和落地不计分。同一发只结算一次，已中的靶可继续挑战。

界面可切特效“关 / 标准 / 低档”。四事件draw、release、targetHit、miss来自真实玩法；TA只修改独立表现世界，不判命中。低档减少草屑并移除尾迹/落地尘，阴影图512；标准阴影1024。档位不会重开玩法或改变分数。

## 成品与场景

五件K最终GLB原字节入本地标准AssetIndex：弓v1r2、棉头箭v1r2、草靶v3r2、低台v1r2、高台v1r2。五件合计562,668B；含少量小屋/K背景共10模型1,819,348B。模型版本、实际SHA、grip/emit/tip/target-center及真实三角面采样在 `art/manifest.json`、`art/FINGERPRINTS.json`。没有加载TA实验室的代理草靶或预排弹道。

固定支架托住grip=(-4.2,1,0)，发射点由同一量化方向和K emit前偏.18/上偏.025求得。箭显示原点用实际tip=(0,0,.36)反推；不能拿模型原点当箭尖。两台按scale1落地，台顶.24/.48，盘心.96/1.20。场景沿用项目暖木、奶油、草编和砖色，主角全部成品。父级将木屏细化为同一截面内的三块木板和横档，并延长院外地面覆盖相机；这些纯表现改动在host里，不改原模型或规则。

## 物理与边界

本版是固定竖直平面玩法。唯一权威运动来自现有t1-accel-apply、t1-motion-apply、d1-overlap-detect、t2-collision-resolve，240Hz；卡带负责输入、局数和计分，不复制重力积分或碰撞数学。GU是游戏视觉单位，参数按每tick配置，没有现实武器或实物标定。

碰撞对象是.02GU箭尖方盒、实际盘厚/保守盘缘、台板与z0横梁截面、木屏和地面；不是整箭/全部装饰网格的三角碰撞或CCD。限制单tick位移低于最薄板的半厚加尖端半宽，使原生解算保持入射侧。终止后的模型尖端距中心靶面或板面约.01GU，来自代理半宽；外圈前表面深浅不同会有额外小间隙，不能称完全贴面。

首版没有人物握弓/拉放动作。K静态装饰直带保留，TA另画拉线作节庆反馈，硬弓没有真实弯曲/弦变形。母件保持原状，没有用挥网动作冒称握弓。触控复验为Chrome原生触控仿真，未声称物理手机测试或全屏幕阅读器验收。

## 复跑与交付

引擎底座 `3e6569c260eada56d3ec4ae9f3b96390c2503301`；隔离目录 `${CANDIDATE_CHECKOUT}`。在该底座的独立checkout解压source.tar.gz到项目根，安装项目依赖后：

```sh
node_modules/.bin/tsc --noEmit -p handoffs/game628-festival-target-v1-20261202/tsconfig.json
node_modules/.bin/vitest run --config handoffs/game628-festival-target-v1-20261202/vitest.config.mjs
node_modules/.bin/vite-node scripts/cart-logic-check.mjs game628-festival-target-v1 logic.ts
node_modules/.bin/vite build --config handoffs/game628-festival-target-v1-20261202/vite.config.mjs
node_modules/.bin/vite preview --config handoffs/game628-festival-target-v1-20261202/vite.config.mjs
```

开发端口21965、固定预览21966，均strictPort。网页包解压后通过静态HTTP服务器运行，不使用file://。source包是玩法源码、卡带、TA模块和运行资产；K可编辑母件留在K交接目录，原始路径与SHA有记录。重新制作资源需对应原件，已复制的运行模型可独立加载。内部候选使用范围不新增对外素材分发许可。

最终包的字节/SHA见 `PACKAGE-INDEX.json`，实际测试和未验证项见 `VALIDATION.md`，独立复查见 `VISUAL-REVIEW.md`。连续MP4为完整普通入口录制，含近/远命中、木屏、落地、五发结算和重开；本版无音轨，附动作字幕和文本描述。
