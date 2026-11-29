# Game628《小生活》跨机交接

2026-11-29 · 总策划交接。设计入口可以直接从 Git 阅读。现有程序候选和试玩使用各专项交接版本，本次设计文档没有可执行入口。

## 另一台机器从哪里开始

1. 打开 [设计入口](README.md)，先阅读 [高层设计](wutong-gdd.md)、[开档状态](town-initial-state.md) 与 [30 人关系图](town-residents.md#开局关系图)。
2. 从 [设计回顾](design-review.md) 选要继续的讨论或实现项。第一套验收剧本是 [双时钟下的面包房两班](time-and-work.md#现实周四的第二个早晨) 与 [三人长期记忆案例](residents-and-memory.md#面包房三人的完整案例)。
3. 查看 [已合入的 PR #8](https://github.com/eaglefly628/ApolloGame/pull/8) 及其 [程序交接](../../../handoffs/game628-review-20261122.md)。该批已有场景与项目侧原型代码；各专项 README 记录所需模型、场景数据、动画及运行时。

在新电脑复验冻结试玩时，由发布席提供已确认可交接的解包或最小运行包，再从解包根目录验证并启动。

```sh
python3 pack-local.py --verify
python3 launch.py --port 19031
```

浏览器打开本机的 19031 端口，从标题进入。这个入口对应发布席的既有双街回归包。骑行、音频和更新的场景候选见各自交接。

## 本机专项交接

下列均为仓库根目录下的源位置。干净检出本次设计分支后，向对应席位取得匹配版本、来源与授权信息，再恢复运行依赖。

| 范围 | 相对路径 | 跨机状态 |
| --- | --- | --- |
| 冻结双街、捏脸与雨晴回归 | `handoffs/game628-remediation-integrated-20261125/`、`handoffs/game628-remediation-f3-f4-20261125/`、`handoffs/game628-independent-f1-f4-20261125/REVIEW.md` | 已有本机回执，最小基础包及跨机启动由发布席交接 |
| 菜单、外观、天气数据整合 | `handoffs/game628-remediation-data-integrated-20261125/README.md` | 独立候选，运行依赖及验收由对应席位交接 |
| 前后街、店面和场景尺度 | `handoffs/game628-two-streets-20261122/README.md`、`handoffs/game628-storefront-art-20261122/README.md`、`handoffs/game628-k-props-storefront-20261126/README.md`、`docs/design/game628/wutong-scale-and-routes.md` | 场景与美术席各自维护。120 米、两站和排班对齐是待试玩的规划 |
| UI 视觉 | `wiki/ui-design/game628.md` | 本机 UI 风格和构建参照，由对应席位交接 |
| 有声双街 | `docs/design/game628/audio.md`、`handoffs/game628-street-audio-20261126/README.md`、`public/games/game628/audio/catalog.json` | 音频席与相关运行包另行交接 |
| 食品店和小屋 | `handoffs/game628-food-shop/README.md`、`handoffs/game628-my-home-concept/README.md` | 本机交互候选，正式接线待做 |
| 表演、跑步与骑行 | `handoffs/game628-martial-preview-20261120/verification.json`、`handoffs/game628-player-run-20261126/README.md`、`handoffs/game628-bicycle-20261126/README.md` | 本机专项。运行按各席位版本恢复，动画与模型随授权资源包获取 |
| 池塘钓鱼 | `handoffs/game628-fishing-20261126/PROTOTYPE.md`、`handoffs/game628-fishing-20261126/verification/README.md` | 逻辑原型已有验证，指定池塘与可玩接线待确认 |

发布席核对冻结基线可用以下记录。它只用于识别手头已有的本机回归包；跨机交接包的内容和可分发范围由发布席确认。

| 相对路径 | 用途 | 字节 | SHA-256 | 来源与范围 |
| --- | --- | ---: | --- | --- |
| `handoffs/game628-remediation-f3-f4-20261125/628-WUTONG-20261125-F3-30eadd14-LOCAL-TEST.zip` | 辨认冻结双街、捏脸和雨晴回归 | 197272276 | `90031b004f95680b797d8eff2fa44da0c69990952b116e670a425ea2e6829a8c` | F3/F4 发布席从 `G628-30eadd147c31b483` 打包的本机验收基线。包与素材经发布席核对后交接 |

总策划本批交付为 Markdown 设计、居民关系图和验收剧本。该批无需美术或音频资产即能评审。要跑实机，由发布席和各专项补齐匹配的生成场景、宿主运行时、人物／环境模型、贴图、动画和对应音频。待本地运行包的版本和分发范围确认后，按各自清单取用。
