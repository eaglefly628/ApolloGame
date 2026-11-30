# Game 628 · 扩充捏脸迁机交接

这是扩充捏脸工作台接进双街试玩的源码候选，来源是端口 18931 的本机验收构建 `G628-avatar-efe7eb9e6b68317c`。GitHub 主线中的 PR #8 是更早的 11 月 22 日工作基线。数据继续走原来的外观契约。

- 工作台各项选择在 `appearance-catalog.json` 及 `site/appearance-preview/scenes/avatar-studio.json`。标题确认在 `main.ts` 和 `avatar-handoff.ts`。确认后的造型以 `face=v2.*` 给实际街景玩家，存储键为 `game628.appearance.v1`；老的 `face=v1.####` 继续由 F1 消费。
- 街景应用使用 `street-avatar.ts`、`appearance-presentation.ts`、`avatar-motion.ts`。F2 的候选构建钩子适配当前主线的旧版 mixer 循环，仍避开由独立动画驱动器控制的实体。变更只在候选目录。
- `../game628-appearance-preview-20261122/` 保留编辑宿主、原创几何生成器、展现规则和验证脚本。该编辑宿主可以继续修改；要重新编译它还需要布料席冻结的 `runtime/`、`cape-*.ts` 与 `inputs/`，以及 `public/` 中的场景和模型数据。运行主试玩时，发布席可先按清单恢复已验证的冻结编辑运行时。
- 18946 统一 UI 及后续动效原型由 Game628@UI 另行交接。动态挂件、冻结布料引擎和最新场景版本各由对应负责人交接。

## 在另一台机器复跑

从仓库根目录安装此分支锁文件中的依赖（`npm ci`），然后按 [runtime-inputs.json](runtime-inputs.json) 的仓库相对路径恢复项目内素材包，并比对字节数和 SHA-256。该清单仅覆盖工作台、默认或备用双街入口及 F1 几何回归；附属诊断场景由场景席单独交接。

```sh
d=handoffs/game628-unified-appearance-20261126
./node_modules/.bin/tsc --noEmit -p "$d/tsconfig.json"
(cd "$d" && ../../node_modules/.bin/vite build && ../../node_modules/.bin/vite build --mode title)
GAME628_AVATAR_PORT=18931 python3 "$d/serve.py"
```

同机浏览器打开 `http://127.0.0.1:18931/`。从标题点「点击进入游戏」，确认默认金发女性，或换一套五官、体型和配饰再确认。上下键移动到后街，Esc 后继续游戏，返回标题再开工作台检查恢复。运行浏览器验收需要安装 Chrome。

```sh
(cd "$d" && mkdir -p evidence && node verify-avatar.mjs)
(cd handoffs/game628-remediation-f1-20261125 && ../../node_modules/.bin/vitest run --config vitest.config.mjs)
```

素材清单对应用途、来源、体积和摘要。工作台的冻结运行时仅列实际引用的四个 JS 模块及入口 HTML。三维网格和街区资源依旧在项目内交接，由发布席核验分发范围。Git 分支可复编标题和街景宿主，完整试玩依赖恢复素材包。
