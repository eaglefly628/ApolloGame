# 小生活 · 梧桐街正式入口候选

入口沿用标题「点击进入游戏」。确认角色后打开同源的实际梧桐街，编辑器与街景使用同一套外观目录。前后街继续共用 `face=v2.*` 外观，旧链接 `face=v1.####` 仍由 F1 消费。已确认选择保存在 `game628.appearance.v1`。标题和设置保留暖纸版布局。此候选只接入入口、捏脸与前后街玩家外观。

## 重建与启动

工作树的基线是 `8fafa4acd1b04ebfc145de2284ea059cc57cf5cb`。捏脸代码和 F1 来自 [PR #14](https://github.com/eaglefly628/ApolloGame/pull/14) 的 `78937b760fd3a0945be6742bbf01cb8cf20e3bd1`，UI 来自 `cd121742f26c59b1897a4e6cf5e09eb479027a23`。候选使用主线引擎构建三端。编辑与街景构建各校验一处现有渲染锚点，再接入游戏专用外观绘制。

从项目内核准的制品恢复 [运行输入清单](runtime-inputs.json) 的对应文件。F1 的几何库可按[原 F1 说明](../game628-remediation-f1-20261125/README.md)重建。完整试玩需要内部制品，Git 检出只有源码与允许入库的数据。

在仓库根目录执行：

```sh
npm ci
d=handoffs/game628-unified-appearance-20261126
./node_modules/.bin/tsc --noEmit -p "$d/tsconfig.json"
(
  cd "$d"
  for mode in production title editor; do
    ../../node_modules/.bin/vite build --mode "$mode" || exit
  done
  python3 fingerprint.py
  python3 serve.py
)
```

同机入口为 <http://127.0.0.1:18953/>。同一端口的 `/build-info.json` 公布构建指纹与已核验文件摘要。每次重建后重新生成指纹并重启服务。端口可用 `GAME628_AVATAR_PORT` 指定。

## 验收

```sh
(cd handoffs/game628-unified-appearance-20261126 && mkdir -p evidence && node verify-avatar.mjs)
(cd handoffs/game628-remediation-f1-20261125 && ../../node_modules/.bin/vitest run --config vitest.config.mjs)
node scripts/scoped-gate.mjs --run --base origin/codex/mainbranch
```

浏览器回归以 Chrome 运行，记录标题、默认金发长发女性、修改后的男性、前后街实际模型和可见网格、暂停继续、重开恢复、窄窗以及模拟的标准手柄输入。F1 覆盖 81 套旧版五官组合。

## 十二头型与 F 版衔接

现有目录包含十二头型与独立外观消费接口。保持旧的外观 ID。缺少 `headShape` 的存档在标题接口恢复为原默认柔圆头型。恢复体型、五官、配饰可用 `appearance-bridge.ts`。纯契约测试无需静态美术，末尾提供核准的原素材目录时再检查 11 个头部形态和走路、招手等动作缓冲。

```sh
d=handoffs/game628-unified-appearance-20261126
./node_modules/.bin/vite-node --script "$d/verify-bridge.ts"
```

跨机恢复的路径和哈希见 runtime-inputs.json。重建十二头型时，在独立副本里用 `python3 bake-switch-heads.py "$EIGHT_HEAD_INPUT"` 从冻结八头型版生成。运行该命令前恢复八头型父版的 36 份 glTF 和其共享缓冲，再按当前清单校验。后续 F 版角色画册和局部材质的生成器在同级 `game628-f-face-20261217`。
