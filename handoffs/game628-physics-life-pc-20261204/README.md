# Game628 物理与生活玩法 · PC 续接

迁机候选 `G628-PHYSICS-LIFE-PC-20261204-r1`，以上海日期 2026-12-04 的远端 `codex/mainbranch` 提交 `40768c08be5477c0ad887f3771c7cad8110c9794` 为基线。独立分支 `codex/game628-physics-life-pc-20261204`，仅 Draft 送审，不合并、不发布。

本次补传生活两班、街边棋坛、最新捕虫花园及节庆草靶的源码、参数、接入契约和测试。旧钓鱼和布料已在 [Draft PR #12](https://github.com/eaglefly628/ApolloGame/pull/12)，核验 head `a52cbc2a38d2721eafcdf832ed32ce111f76556b`，本分支不重复覆盖它。早期项目接线 [PR #8](https://github.com/eaglefly628/ApolloGame/pull/8) 已合入，merge `9acbe99128fa80cceca4fde0613d04b8efdc62e2`。

## Windows 开发入口

需要 Git、Node.js 22 LTS（随仓库锁文件安装 npm 依赖）和 Python 3.10+。命令在仓库根目录执行。内部运行资源由发布席用 U 盘交付，不在 Git 内；不要把本地运行包提交到仓库。

```powershell
git clone --branch codex/game628-physics-life-pc-20261204 --single-branch https://github.com/eaglefly628/ApolloGame.git ApolloGame-Physics-Life
cd ApolloGame-Physics-Life
npm ci
py handoffs/game628-physics-life-pc-20261204/restore-assets.py "E:/Game628-Physics-Life-Runtime-20261204.zip"
node handoffs/game628-physics-life-pc-20261204/play.mjs festival
```

将 `E:/` 换成 U 盘实际路径。恢复工具校验整包与每个对象，拒绝路径越界和覆盖不同内容。重复恢复相同文件安全；`--check` 只校验。Mac/Linux 将 `py` 换成 `python3`。依赖安装需要网络；没有捆绑其他平台的 node_modules 或本机浏览器。

生活、棋坛和节庆可以在该检出直接启动。花园还需要引擎席已提交、尚未在远端主线中的 `strictRead` 存档依赖；启动器缺此依赖时会明确拒绝运行，不静默降级。发布席另提供 `ENGINE-DEPENDENCY.json` 指定的 15,702 字节 Git bundle。用同一份源码创建另一份隔离运行目录：

```powershell
py handoffs/game628-physics-life-pc-20261204/prepare-garden.py "E:/Game628-Life-Engine-Dependency-20261204.bundle" ../ApolloGame-Garden
cd ../ApolloGame-Garden
npm ci
py handoffs/game628-physics-life-pc-20261204/restore-assets.py "E:/Game628-Physics-Life-Runtime-20261204.zip"
node handoffs/game628-physics-life-pc-20261204/play.mjs garden
```

该工具只新建目标目录，拒绝已有目录及本地源码改动；不切换原检出，不把引擎席的提交推到本席 GitHub 分支。引擎依赖来源、先决 commit、完整 head 和 SHA 见 `ENGINE-DEPENDENCY.json`。依赖 bundle 只包含基线之后三份已有项目提交。

同一启动器支持以下独立入口。它先校验对应资源，再构建并启动严格端口；端口占用会停止，不会终止已有预览。

| 参数 | 地址 | 可继续的工作 |
|---|---|---|
| `life` | http://127.0.0.1:19101/ | 面包房两班、记忆、工资幂等、单一钱包/背包、货架购买和保存；古代仅明示测试切换 |
| `board` | http://127.0.0.1:19072/ | 同页五子棋、四人德州、既有日麻；友谊筹码，不接钱包 |
| `garden` | http://127.0.0.1:19114/ | 专用花园、拿网慢行、蝴蝶/树干甲虫、挥空/惊逃/捕获、满包及保存 |
| `festival` | http://127.0.0.1:21986/ | K 五件成品道具与 TA 特效、拉放、遮挡/落地/草靶、五次一局和重开 |

例如 `node handoffs/game628-physics-life-pc-20261204/play.mjs garden`。退出终端中的服务可用 Ctrl+C。四个入口保留原候选独立的存档命名空间，不读写统一版 :20908 的存档；不要清空整个站点存储。

## 源码与归属

| 源码目录 | 来源/归属 |
|---|---|
| `handoffs/game628-life-slice-20261201`、`library/game628-life-slice` | 本席生活纵切冻结源，原 `G628-LIFE-883c7b3d15fee473`；复用项目已有街区/捏脸/商店宿主源码，不另造钱包库存 |
| `handoffs/game628-street-boardclub-20261201` | 本席棋坛接入，复用 game-b/game-c 原规则 |
| `games/game-b/core/game-state.ts`、`games/game-c/game-session.ts` | 仅棋坛所需显式普通牌局选项；保留旧调用默认行为；差异与回归测试一同送审 |
| `handoffs/game628-bug-garden-20261201`、`library/game628-bug-garden` | 本席最新花园，原 `G628-BUG-GARDEN-20261202-r1`；含冻结的项目生活/镇钟/调度依赖源码，未改统一版现场 |
| `handoffs/game628-festival-target-v1-20261202`、`library/game628-festival-target-v1` | 本席玩法与宿主、协作产出的核心测试；TA 源码按内部交接复制，K 成品模型转 U 盘 |

`SOURCE-MANIFEST.json` 是实际送审白名单，记录原文件与导出散列。只对文档/来源字段做个人路径脱敏，必要的测试和启动工具作可移植化；原冻结目录、包、预览均保留。没有搬入共享引擎或渲染器在途修改、其他席的未提交变更、根依赖清单/锁文件、凭据、浏览器日志、历史试玩、缓存或二进制美术。

旧 bugcatch/R2 被花园候选取代，本次不重复上传整套历史宿主；原包仍留本席，恢复索引见发布交接。游戏主策五份设计契约由策划 PR #10 交付，本次不拿旧归档覆盖它们。最新综合镇/NPC/商店属于其他席，本次不冒称已接入统一版。

## 资源与边界

`runtime-assets.json` 给出每项相对路径、用途、字节、SHA-256、来源与内部复制范围；`BUNDLE.json` 固定对应 U 盘 ZIP。不能以此次内部迁机推导新的公开分发权。K 原创模型、花园可编辑母件和来源链另外列在 `RELEASE-HANDOFF.md`；没有把未经确认的外部源素材上传 GitHub。

原目录 README/VALIDATION 记录的是各冻结候选的历史实测；本次当前基线上的检查以 `VALIDATION.md` 为准。规则与模型指纹不等于新引擎基线下的同一完整构建，不能复用旧录像冒称本次实测。Windows 真机、GPU/触屏硬件及统一街区往返仍需 PC 复验；原花园/道具的美术签收也没有在本轮代签。

花园的两个“重建原始美术”测试保留为显式跳过：原件与生成器属于编辑交接，不是运行必需；其余实际 GLB、碰撞、锚点和规则测试可随 U 盘复验。节庆模型测试在恢复后的模型上核对 K 交接散列及真实 GLB 节点，不再访问制作者电脑绝对路径。

## 复验命令

```powershell
py -m unittest discover -s handoffs/game628-physics-life-pc-20261204 -p "test_*.py"
npx vitest run --config handoffs/game628-life-slice-20261201/vitest.config.mjs
npx vitest run --config handoffs/game628-street-boardclub-20261201/vitest.config.mjs
npx vitest run --config handoffs/game628-bug-garden-20261201/vitest.config.mjs
npx vitest run --config handoffs/game628-festival-target-v1-20261202/vitest.config.mjs
```

各目录保留独立 tsconfig，运行 `npx tsc --noEmit -p handoffs/<目录>/tsconfig.json`。`play.mjs <参数> --build-only` 可只构建。`node scripts/scoped-gate.mjs --run --base 40768c08be5477c0ad887f3771c7cad8110c9794` 运行实际全仓送审门禁；不要把“源码已迁移”当作所有平台或正式游戏已验收。
