# Game 628 河口抛竿精修

[新版侧面](http://127.0.0.1:20874/) · [新版正斜侧](http://127.0.0.1:20874/?view=front) · [旧版同机位](http://127.0.0.1:20873/)

按 F 抛竿。用现有旅行者在河口栈道验证。场景和钓点沿用上一版，规则内的抛竿阶段从 78 调到 85 tick，留足浮漂飞行和入水的时间。

- 抛竿源片重排蓄力和腕部翻转时间，头尾混入持竿姿态，后摆抬高。
- 握柄的位置和朝向从右手掌局部坐标计算。竿身逐段变细，蓄力时弯曲，甩出后回弹。鱼线经过导环。
- 浮漂在出手前挂在竿尖，释放后沿单独轨迹飞行，鱼线随之展开，浮漂落水时先减速再出现涟漪。

[逐帧对照](review/cast-comparison.jpg) · [侧面记录](review/new-side-trace.json) · [正斜侧记录](review/new-front-trace.json) · [完整钓获](browser-verification.json) · [正斜侧完整钓获](front-browser-verification.json)

两机位各捕获 80 个抛竿采样，竿尖均在取景内。第 51–52 tick 放线，第 83–84 tick 到达水面，差异取决于首个渲染采样时机。两机位都通过了抛竿、咬钩、提竿、四次有效收线和单次结算。视觉复查覆盖抬竿、后摆、放线、飞行与入水。握持只在当前角色上核对，保留原手指动作。

抛竿阶段划分参考 [The Angler 官方玩法演示](https://www.youtube.com/watch?v=n_nvrlIpBws)，握竿和出线参考 [Orvis 握法](https://howtoflyfish.orvis.com/video-lessons/fly-casting/237-fly-casting-grip-and-rod-tip-position) 和 [Orvis 出线](https://howtoflyfish.orvis.com/video-lessons/fly-casting/239-shooting-and-handling-line)。

```sh
node handoffs/game628-fishing-polish-20261128/bake.mjs
node handoffs/game628-fishing-polish-20261128/assemble.mjs
node_modules/.bin/vite build --config handoffs/game628-fishing-polish-20261128/vite.config.mjs
node_modules/.bin/vite preview --config handoffs/game628-fishing-polish-20261128/vite.config.mjs --host 127.0.0.1 --port 20874 --strictPort
```
