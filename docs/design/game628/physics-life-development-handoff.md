# Game 628 生活玩法开发入口

以下是截至 2026-12-17 已核对的独立候选和恢复入口。街区联调使用另外的场景交付。联合预览 21992 对应 `G628-F-WALK-be780fd7f52a73c3`，其构建号不等于本分支的 Git 提交。

| 玩法 | 可追溯版本 | 恢复入口 |
| --- | --- | --- |
| 钓鱼、动态布料 | [PR #12](https://github.com/eaglefly628/ApolloGame/pull/12)，源码头 `a52cbc2a38d2721eafcdf832ed32ce111f76556b` | 钓鱼目录的 README 和 MISSING-INPUTS 记录池塘依赖。布料目录给出原横移回归输入 |
| 面包房生活两班、街边棋坛、捕虫花园、节庆草靶 | 本席治理门禁前的冻结源码提交 `c6562835fa6e081d456c656c6af7ae257aa08d58` | 组内迁机包 `Game628-Physics-Life-Source-Review-20261204.bundle`、`Game628-Physics-Life-Runtime-20261204.zip` 及同目录 `play.mjs` |
| 街坊传话与自行车短班 | `G628-CAUSAL-BIKE-R2-fffafd088f10f43c`，源码 `d07b63f6e32e7b1ec38f7f2a6771b2d1874d2050` | `handoffs/game628-causal-bike-20261206/R2-fffafd088f10f43c/` 下的源码包与运行包 |
| 猫咖晚班 | `R1-cdd1a6f9f9ac6f03`，源码 `9bdac8a5582646a64b339053c390aff68d61b7f1` | `handoffs/game628-catcafe-20261208/R1-cdd1a6f9f9ac6f03/RESTORE.md` 和同目录的运行包、源码 bundle |
| 步行、骑行与公交 | `G628-TRANSPORT-R1-35c942d20accf94c` | `handoffs/game628-transport-state-20261212/` 中的增量与构建脚本，父版 `G628-TOWN-LIGHT-CUFF-175e83452d6c1f3b` |
| 面包房入口诊断 | `G628-BAKERY-ENTRY-2af4b61a480757b8` | `handoffs/game628-bakery-entry-21484-20261212/` 中的增量，父版 `G628-AWNING-BOARD-e3ba2ffc00b978f9` |
| 街面居民与三只原街猫 | `G628-NPC-CATS-a3634784b10a6116` | `handoffs/game628-npc-cat-presence-21665-20261213/` 中的恢复数据与应用器，父版 `G628-BAKERY-BREAKFAST-6d078c861e9a55b2` |

迁机时先在独立目录核对组内交付的 SHA-256。面包房两班等候选的迁机包可用 `restore-assets.py` 核验和恢复，随后在对应源码副本运行 `node handoffs/game628-physics-life-pc-20261204/play.mjs life`，参数另有 `board`、`garden`、`festival`。花园还需要引擎席的保存适配器 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a`，草靶需要 K 成品模型与 TA 特效。钓鱼的正式公园路线需要场景席的实际池塘与岸边落点。

短班和猫咖的 `runtime.tar.gz` 可在空目录解压后用 `python3 -m http.server 22011 --bind 127.0.0.1 --directory web` 试玩猫咖，短班使用 21998。继续开发时，从各自的源码 bundle 还原固定版本并运行根目录 `npm ci`，从对应 `web` 用 `restore-public.py` 按散列恢复，再执行该包 README 的测试及 Vite 命令。

街猫增量使用 `apply-increment.py PARENT_DIST NEW_DIST`，应用器会校验父版、包内文件和候选的指纹。普通标题已验证三位店主、三只原街猫、离街返回去重及一次购货。面包房室内几何遮挡仍需镜头与场景交付处理。

以上包名和路径用于定位项目内部资料。大型运行输入、原始第三方资源及权限未确认的素材由各资产归属席通过组内渠道恢复。
