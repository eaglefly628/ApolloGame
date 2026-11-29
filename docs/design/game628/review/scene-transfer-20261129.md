# Game 628 梧桐街场景恢复与资产交接

本页记录后街五栋住宅立面与双街镜头的跨机恢复。主线基线 `46a0cd6e05c9b7619aac4463edb50b698e56a85b` 已含 [PR #8](https://github.com/eaglefly628/ApolloGame/pull/8)。当前可玩街长 26.5 米，120 米和公交是[下一轮规划](../wutong-scale-and-routes.md)。

## 源码恢复

场景源码通过项目内部 `wutong-scene-source.bundle` 交接，SHA256 为 `d56ea3c652f9b362a9681cbb85d6c332fec024d102361aa8f03fe88cf0176d26`。交接提交为 `a7d1aab8fae89319cca72b2d255ee78230c71e3f`，仅包含场景源、配置、测试和资产索引。共享仓全量测试有失败，源码提交先留在内部交接包。

在另一台机器，将此包放到 ApolloGame 根目录，确保 Git 已获取上述基线，再执行：

```sh
git bundle verify wutong-scene-source.bundle
git fetch wutong-scene-source.bundle refs/heads/codex/game628-scene-handoff-20261129:refs/heads/local/wutong-scene-transfer
git switch local/wutong-scene-transfer
node --experimental-transform-types handoffs/game628-backstreet-camera-20261127/check-camera.mjs
```

源码分支中的 `handoffs/game628-backstreet-camera-20261127/README.md` 有完整恢复和构建命令。用发布席允许内部传输的 11 月 26 日宿主源与静态资产补齐 `game628-release-20261126` 基线，再生成候选。标题入口可设为 `http://127.0.0.1:18989/`。确认角色后在前街出生点按 W 穿中巷，按 S 返回。

在当前主线原样重编 11 月 26 日宿主时，旧 F2 ModelPool 锚点已变。源码交接里记录了仅供双街镜头用的兼容构建方法，它省略旧插件的足底、步态相位和夜间遮挡增强。兼容构建 `G628-46522e8ecdd3736d` 已在 Chrome 从标题走通前街、后街和返回。原冻结候选 `G628-1bcea57758dc4a59` 也通过同路线。固定步覆盖 18 组镜头轨迹、三条巷、四处墙挡及 32 个边缘取景。

## 给发布席的缺项清单

`Game628-Base-Art-20261129-r1.zip` 的 SHA256 为 `f11138cc57bd1f4121e1726550173fe79f3efd9aa5e01e600ba3bbe110344cab`。112 个显式引用中有 109 个在包内逐字节匹配。余下三件均来自 `game628-release-20261126` 同名相对路径，发布席确认许可后只走项目内部传输。

| 相对路径 | 用途 | 字节 | SHA256 |
| --- | --- | ---: | --- |
| `site/art/neighborhood-v1/custom/broadleaf-tree.glb` | 后街两端阔叶树 | 44056 | `3f707faf264f7d4cfcc28b356bf92317ba87eef398c9e6be2a675188b55a34b1` |
| `site/art/neighborhood-v1/k-library/bench.glb` | 住宅门前长椅 | 29808 | `8c9666d2e46f6f11710a5bf62275750c7eb799e2ba4ac2954a19c14de946b5b5` |
| `site/art/neighborhood-v1/k-library/potted-bush.glb` | 住宅入口与阳台盆栽 | 149376 | `2be54d715825407510413b8bbc9bacc23c29502ce1a3b3a1d19dd193966afee0` |

美术包还需搭配两份基础双街 JSON、标题布局、宿主源码及场景索引。完整 112 项路径、用途、字节、SHA256 和分发范围见内部附带的 `base-assets.json`（SHA256 `9ce06ae2a906f20d4e13ded8cf745aabd84fbb8a639c7fe1d19429bc09bbcba5`）。含动作的角色数据只通过项目现有授权渠道取得。

后街后续美术评审仍在 `handoffs/game628-backstreet-art-review-20261128/`，K 线杂货铺候选在 `handoffs/game628-k-grocery-fit-scene-20261126/`。小屋 V5/V2 整合和复验在 `handoffs/game628-my-home-r4-integrated-20261126/` 与 `handoffs/game628-my-home-visual-review-20261126/`，Cycles 改版在 `handoffs/game628-my-home-cycles-light-fit-20261129/`。各候选的素材与宿主由原负责席继续核定。
