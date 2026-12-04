# Game 628 动画席 PC 接续

以 `40768c08be5477c0ad887f3771c7cad8110c9794` 为底交动画席隔离候选。公交、三档体型手臂 IK、钓鱼、街道载具和 P0 起停为不同验收入口，场景集成仍由场景席负责。

## Windows 入口

在已获项目权限的 PC 上使用 Node.js 22、Git、Python 3.11+ 和 Google Chrome。发布席按 [USB 清单](usb-inputs.json) 保持仓库相对目录提供已授权文件。清单记录原路径、体积、SHA-256、来源和内复制范围。动作片段的上游原件及许可未确认的素材由权利人处理。

```powershell
git clone --branch codex/game628-animation-handoff-20261204 https://github.com/eaglefly628/ApolloGame.git
cd ApolloGame
npm ci
py -3 handoffs/game628-animation-handoff-20261204/restore-inputs.py --source "E:/Game628" --group bus --copy
npx --no-install vite --config handoffs/game628-bus-rider-animation-20261201/vite.config.mjs --host 127.0.0.1 --port 20907 --strictPort
```

打开 [公交动画](http://127.0.0.1:20907/)。在第二个 PowerShell 窗口从仓库根目录运行：

```powershell
cd handoffs/game628-bus-rider-animation-20261201
node verify.mjs
```

| 候选 | USB 组和入口 |
| --- | --- |
| 真实体型手臂避让 | 用同一恢复命令改为 `--group body-ik`。从仓库根目录运行 `npx --no-install vite --config handoffs/game628-body-arm-ik-20261201/vite.config.mjs --host 127.0.0.1 --port 20918 --strictPort`。从该候选目录执行 `node verify.mjs`。 |
| 钓鱼原型 | 恢复 `fishing` 组后，从仓库根目录运行 `npx --no-install vite --config handoffs/game628-fishing-polish-20261128/vite.config.mjs --host 127.0.0.1 --port 20874 --strictPort`。已恢复的角色和场景数据可直接试抛竿、鱼漂和手持展示入桶。重新烘焙还需既有动作源和装配源。 |
| 自行车、电动车、滑板车 | 恢复 `vehicles` 组；在街道载具候选目录创建 `art` 后执行 `node build-models.mjs`、`node verify-models.mjs`。完整预览还需场景席提供两街流式场景、引擎与行人接线，其中包括 `game628-pedestrian-life-20261121/pedestrian-response.ts`。启动步骤见[载具说明](../game628-street-vehicles-20261201/README.md)。 |
| F2 旧版接地负对照 | 恢复 `f2` 组，在 `handoffs/game628-remediation-f2-20261125` 下创建 `evidence`。从仓库根目录执行 `node --experimental-strip-types handoffs/game628-remediation-f2-20261125/measure.mjs`。 |
| P0 足底与走跑 | 场景席恢复冻结合版 R4 `G628-P0-INTEGRATED-R4-a3f1b403970b6a86`、对应两街源资产和引擎 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a` 后，在独立副本串行替换 [R4 的三个动画接线文件](../game628-p0-ground-r4-20261202/README.md)。当前历史证据覆盖候选支撑脚窗口，原始 W 误差和剩余非配对窗口仍需场景侧复验。 |

去掉 `--copy` 仅检查 U 盘。脚本会拒绝异版目标，若 PC 已有不同的同名素材，请使用新 checkout。历史录像和本机已构建预览由各自验收席管理。播放当前源码候选无需恢复历史 `dist` 或 `node_modules`。
