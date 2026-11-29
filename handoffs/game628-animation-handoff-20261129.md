# 梧桐街动画席迁移交接

基线是远端 `codex/mainbranch` 的 `46a0cd6e05c9b7619aac4463edb50b698e56a85b`。PR #8 已在 `9acbe99128fa80cceca4fde0613d04b8efdc62e2` 合入，其中 11 月 24 日的停步和接地送审仍可回读。此次带来后续本机候选的项目侧源码。

## 河口试钓

`handoffs/game628-fishing-polish-20261128/` 包含抛竿重定时、手掌握持、竿身回弹和鱼线及浮漂表现。等待有横移和起伏，咬钩有明显的下沉和回浮。此入口沿用河口栈道，指定池塘接入归场景席。

取到后面的最小包并放入对应相对路径。用 Node 22 和 npm，从仓库根目录执行：

```sh
npm ci
npx vite build --config handoffs/game628-fishing-polish-20261128/vite.config.mjs
npx vite preview --config handoffs/game628-fishing-polish-20261128/vite.config.mjs --host 127.0.0.1 --port 20874 --strictPort
```

浏览器打开 [河口试玩](http://127.0.0.1:20874/) 并按 **F**。运行 `node handoffs/game628-fishing-polish-20261128/verify.mjs` 复验，附加 `--front` 可用正斜侧镜头。验证脚本使用已安装的 Chrome，记录等待位移、咬钩最低高度、回浮高度和最终钓获。换端口时给验证脚本设置 `APOLLO_FISHING_PREVIEW_URL`。本轮在远端基线的隔离工作树上，两个机位都通过了等待、咬钩和完整钓获。

`bake.mjs` 是可选的重烘焙入口，需要带原始目录结构的授权动作库 `APOLLO_MOTION_LIBRARY` 和跑步主角资产。动作源的 ID 和 SHA-256 见 `motion.json`。持竿和出竿使用 Fishing Idle / Fishing Cast，提竿、收线及上鱼从同一骨架派生。直接使用经过核验的成品 GLB 可跳过重烘焙。`assemble.mjs` 需要场景席的 estuary 场景及玩法席的 `logic/fishing.json`、`ui/layout.json`、`ui/theme.json`。已有合成数据可直接用于独立预览。

## 步行、跑步、自行车和 F2

- `game628-player-foot-ik-v1/` 含后续逐足接地、鞋沿及脚底探针的项目侧实现，含逐帧检查器和可重采样脚本。延续 PR #8 的代码路径。跑步和自行车候选复用它的场景配置。
- `game628-player-run-20261126/` 含 Shift、走跑互切相位、跑步腾空和重定向配方。依赖街景及其角色数据。Jog Forward 动作源的 ID 和 SHA-256 见 `run-asset.json`。
- `game628-bicycle-curb-20261127/` 含最新骑乘控制、同轴掉头、路缘停车和骑行姿态。`game628-bicycle-road-20261126/` 含店铺提前加载器和索引。完整启动依赖街景快照、街区及店铺资产，详见两个目录的 `serve.py` 和 `stream-index.json`。本轮纯几何复测涵盖两侧路缘和两个初始方向，共四种。旧骑行版本留在原位置。
- `game628-remediation-f2-20261125/` 含 18873 两街与面包房基线的接地注入、同相位负对照、F1 两种外观键的探针。应由场景席在冻结基线上接线。共享 ModelPool 已演进，注入锚点需要随目标版本核对。上一轮的成果只覆盖当时的场景构建。依赖冻结 18873 的 GLB 和场景清单，脸型专测另需 F1 实际模型。18878 上两套外观接地观测曾通过。

## 发布席最小包清单

路径相对仓库根目录。各运行产物仅作为授权项目成员之间的开发输入，公开分发资格待发布席按来源确认。原始动作库、运行生成物、旧构建和个人目录不随 Git 提交。优先交试钓两项即可直接运行。

| 路径 | 用途 | 字节 | SHA-256 | 来源 |
| --- | --- | ---: | --- | --- |
| `handoffs/game628-fishing-polish-20261128/public/art/traveler-fishing.glb` | 直接试玩钓鱼动作 | 2857532 | `a92e1065e769a1ab01dd6f97e03650a34895566d5dea6331a3bdd1f7d6f38c92` | 跑步主角及本机 Fishing Idle/Cast 来源见 `motion.json` |
| `handoffs/game628-fishing-polish-20261128/public/prototype.json` | 直接试玩清单 | 79557 | `fcda8d3e631344d1d817cef805492848f153096475daaadccf2fa26267b895b9` | 河口场景和玩法席钓鱼数据，经 `assemble.mjs` 合成 |
| `handoffs/game628-player-run-20261126/traveler-run.glb` | 跑步、骑乘和钓鱼重烘焙 | 2338768 | `438d5350d81bea94b246cb7a5b67660c6996826c732249883e22717f52792a56` | 走路主角及本机 Jog Forward |
| `handoffs/game628-bicycle-road-20261126/bicycle.glb` | 骑乘车体 | 229404 | `8a9e546f78030c5098bba9c77404b0747f33e66b176664c85545affe73708786` | 店内既有自行车，源路径见 `bicycle-source.json` |

| `handoffs/game628-bakery-weather-integrated-20261125/site/art/street-performers/traveler-martial-preview.glb` | F2 冻结主角 | 2196856 | `f6a7f769e4f5848acc4e12c7d85ad16b6f853a2e1c3222ded037f73c613f2bc0` | 18873 两街与面包房候选 |
| `handoffs/game628-bakery-weather-integrated-20261125/site/scenes/crowd-street.json` | F2 测试播放倍率 | 1608760 | `2da087e7ff8eefdab18b02cad79c4835077c191168c04bffd5a432eaa802b3ea` | 18873 两街与面包房候选 |

F2 用以上两个输入就能独立测量。先创建 `handoffs/game628-remediation-f2-20261125/evidence/`，再运行 `node --experimental-strip-types handoffs/game628-remediation-f2-20261125/measure.mjs`。本轮用同相位复跑，起步由 −16.253 mm 到 0.000 mm，停步由 −14.552 mm 到 0.000 mm。

全量步行、跑骑候选的构建当前依赖行人席尚未随 PR #8 上传的 `handoffs/game628-pedestrian-life-20261121/pedestrian-response.ts`。恢复该依赖后还需确认目标引擎和场景版本的注入锚点。完整跑骑还需场景席确认骑行 `crowd-street.json`、`blocks/`、`storefronts/` 与步行服务引用的场景底包。逐文件字节与 SHA-256 见 `game628-bicycle-road-20261126/runtime-asset-inventory.json`。完整 F2 仍由场景席交集成素材。主试玩和现有服务的发布流程由对应席位负责。
