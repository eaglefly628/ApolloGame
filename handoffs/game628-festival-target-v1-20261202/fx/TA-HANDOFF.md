# 梧桐镇节庆草靶 · TA 特效候选

接线标识 `G628-FESTIVAL-TARGET-V1`。这是共享仓库外的 Apollo 渲染器独立试玩。场景用暖木、奶油灰泥、草靶代理件和暖主光，左侧斜看高低台。现场原型和 K 成品尚未接入，代理件用于确定效果尺度和遮挡。

[同阶段开关截图](comparison.jpg) · [标准实机](full-replay.webm) · [关闭实机](off-replay.webm) · [低档实机](low-replay.webm) · [浏览器原始记录](evidence.json)

## 玩法接线

独立模块为 `festival-fx.ts`。创建 `FestivalTargetFx(renderWorld, profile)` 后，在表现更新中用同一演示时钟调用 `event(event, nowMs)` 和 `update(nowMs)`。退出场景或重开一发前调用 `clear()`。同一时刻只有一发试样。接线方使用专属飞行显示节点和草靶显示姿态，并为这两个职责保留独立的渲染节点。

| 玩法事件 | 表现输入与输出 |
| --- | --- |
| `draw` | 传弦两端 `ends` 和弦心 `centre` 的世界坐标。标准与低档显示半透明卡通弦。弦锚点变化时可更新事件数据。 |
| `release` | 传飞行**显示**节点 `visualId`。弦有 180 ms 衰减余振。标准档仅用 `Trail3D` 读取最多 4 个已走过的显示位置，长度随采样变化，最晚 480 ms 清除。 |
| `targetHit` | 传草靶显示用 `visualPose` 和接触表现锚点 `point`。标准最多 7 个草屑，低档最多 3 个。靶面短颤并在 310 ms 回正。 |
| `miss` | 传落地表现锚点 `point`。标准最多 5 个轻尘点，低档这一项省略。 |

使用 Apollo 的深度参与型 `Line3D`、`Trail3D`、`Vfx3D` 和显示用 `Transform3D`。粒子只在事件后的 75 ms 窗口发射，最长 380 ms 销毁。本样板无常驻发射器、泛光、全屏闪动和预画轨迹。命中结果、分数和飞行显示坐标来自玩法或样本。试放使用两段人工编排的显示位置和已标定结果，效果开关不会改变这些值。

关闭档可作为复查基线。低档保留弦和草靶回馈，移除飞行尾迹和落地轻尘，并减少草屑。试玩低档另将阴影图从 1024 调到 512。这一场景设置可以独立于 FX 档位采用。

## 本机复跑

```sh
python3 -B -m http.server 21957 --bind 127.0.0.1
```

在候选目录运行上述命令。浏览器打开 `http://127.0.0.1:21957/?fx=full`，用页面选择器切到 `off` 或 `low`，点击两种重放。预置 `bundle.js` 可直接运行，更新源码时使用同一 ApolloGame 检出的 esbuild。

```sh
APOLLO_ROOT=${APOLLO_REPO}
"$APOLLO_ROOT/node_modules/.bin/esbuild" lab.ts --bundle --format=esm --platform=browser --target=chrome120 --tsconfig="$APOLLO_ROOT/tsconfig.json" --define:process.env.NODE_ENV='"production"' --define:import.meta.env.DEV=false --external:node:module --minify --outfile=bundle.js
APOLLO_ROOT="$APOLLO_ROOT" node verify.mjs
APOLLO_ROOT="$APOLLO_ROOT" node record.mjs
```

试玩与素材代理放在 `lab.ts`。接入游戏时使用 `festival-fx.ts` 及上述事件契约，适配 K 草靶和玩法侧提供的显示节点。验收以四事件的真实发生时机、高低台侧视可读性、遮挡关系和关闭档结果一致为准。此次仅在隔离试玩完成浏览器验收。

## 浏览器帧间隔

Chrome 158.0.8127.37，Apple M5（ANGLE Metal），DPR 1。以界面按钮重放一次约 1.37 秒的命中样本。CPU 列为仅在实际渲染回调取样的 Apollo 平滑 CPU 耗时。此次没有 GPU 阶段计时，也未测真实低端设备。

| 档位 | 浏览器视口 | WebGL 画布 | rAF p50 / p95（ms） | CPU p50 / p95（ms） | 峰值 draw calls |
| --- | --- | --- | ---: | ---: | ---: |
| off | 1152×784 | 1106×541 | 16.70 / 16.70 | 0.46 / 0.51 | 44 |
| full | 1152×784 | 1106×541 | 16.70 / 16.70 | 1.86 / 2.24 | 46 |
| low | 720×560 | 674×386 | 16.70 / 16.70 | 1.61 / 2.05 | 45 |

三个档位的命中与落地事件序列相同。固定时点的飞行位置跨档相等，效果到期后回到空闲。样本较短，帧间隔受显示刷新和主线程调度影响。
