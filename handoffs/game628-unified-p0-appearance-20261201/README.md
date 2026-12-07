# 统一 P0 · 玩家外观交接

负责人为 Game628@捏脸系统，统一场景由场景席接入。外观来源是本机 19074 的 `G628-SWITCH-12-FACE-eafd5471d2000b08`，完整摘要 `eafd5471d2000b0853f05f4f09c47dd7fd0ac86e1991792efe48a6f6dc6c4cd5`，基线 `40768c08be5477c0ad887f3771c7cad8110c9794`。20908 的居民、公交与经济宿主当前从索引直接加载原 `traveler`，生日建档没有外观确认。这两处是场景侧接线点。 [模型路径与指纹](assets-lock.json)

## 标题、存档和场景入口

- 新档的条件是生活档不存在、外观存储键不存在，且读取成功。此时标题预览初始化为暖金双侧长发女性。普通确认之前只留在编辑草稿。保存过外观时先恢复旧数据，无论生活档是否存在；已有生活档但没有外观数据、或外观数据无法解码时，停在编辑器接受显式确认，保留现存档案。
- 外观键为 `game628.appearance.v1`，JSON 为 `{body,look}`。判断新档依据存储是否存在和生活档是否存在。遇到存储访问失败，由宿主保留原始档案并显示恢复或显式确认。旧 JSON 缺 `headShape` 时按已上线工作台的实际显示使用头型 1。八个旧头型 ID 与 19074 的 12 项目录兼容。老深链 `face=v1.####` 继续走原 F1 表情网格。遇到重复参数或不合法 ID 走入口错误处理。
- 标题从当前可见的编辑器模型使用已有 `readAvatar(snapshot(), shownAvatar())` 获取选择。按钮消息只传动作，外层核对同源、活动 iframe、当前页和模型就绪。用户确认时，宿主负责成功持久化 `serializeConfirmedAppearance(selection)`，用 `describeAppearance(selection).face` 传递确认值。未确认返回不写草稿。不同端口隔离浏览器存储，迁移只能由宿主对已授权的旧档导入，无需换掉生活存档命名空间或生日、账本数据。
- 首次默认 `v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1`。其中体型键 0110 是中性、匀称、无帽、标准手，starter 1、发型 32、发色 3、头型 1。匹配模型 `/appearance-preview/art/face-studio-20261120/avatar-0110.gltf`，SHA-256 `33b893984eb4ef176a14f6fbbf89ee612077188846e2d978b8c6b65e2532a4ef`。

## 场景席接线

1. 从标题确认一次取得 `face`，通过 [appearance-bridge.ts](source/appearance-bridge.ts) 的 `appearanceFromFace(params)` 解析。保留一个只读选择对象。选定的 `player.Model3D.modelKey` 为 `street-player-performances-martial.${face}`。同世界切换室内外时保持 player 和该键，只改变落点、相机和边界。若场景重建，在三个场景同一入口重新应用同一个选择，于建世界前写入真实 player，避免回落到每景默认 actor。
2. 注册返回的 model descriptor，并用 `ModelAssetLoader` 取字节。仅选中 key 的字节交给 `appearanceModelBytes`，复用原 v2 动作附加或 v1 几何银行。36 份体型网格、公共缓冲和街景动作缓冲必须按清单提供，压缩、改坐标系或替换模型会改变指纹。动画席负责正式走跑接线。
3. 复用 19074 的 `appearanceBuild(false)`，模型实装时用 `paintStreetAvatar('player',modelKey,object)` 呈现发色、五官、饰品和变形权重。只换 URL 或 Model3D 键，造型细节不会自动应用。验证时 `avatar-probe=1` 可在真实模型克隆时同时读取 model key、显示部件和 look。房间和街区都从同一次确认得到这些值。

## 复跑边界

`source/` 中的模块是隔离接线包。20908 和正式小屋原始宿主保持各自归属。R4 证据使用已签 V5 场景的原 manifest 和美术，在验收页放入 20908 的真实 player 模板，通过同一个实际引擎资产加载和外观渲染钩子挂载角色。该证据用于核对小屋消费接口，正式出门、双巷和生活流程属于统一宿主的联合验收。

## 同外观实证

- Chrome 以空档暖金长发女性、已有男性、自定义女性、缺 headShape 旧档分别启动 19074。四套都核对了编辑器实际草稿、确认前原存档、确认后的持久化、双街真实 player 模型与网格。全程未见失败请求。
- 前两套确认值原样交给 R4 小屋独立验证页。用已签屋内清单和 20908 的玩家模板，真实 ThreeRenderer 与正式 paint 钩子实测小屋、前街、后街得到同一个 model key 和 look。小屋角色的站位只用于验证资产消费。出门连续路线由统一宿主验收。
- 接口测试通过首次、已有档、非法档、男女、旧头型缺省、深链 v1、重复参数拒绝，以及实际三套模型动作数据注入。 [接口日志](evidence/contract.log) · [浏览器记录](evidence/browser.json) · [小屋](evidence/first-r4-probe.png) · [前街](evidence/first-front.png) · [后街](evidence/first-back.png)

复跑浏览器之前确认 [19074](http://127.0.0.1:19074/) 的 HTTP 构建指纹匹配。项目根目录先以 `GAME628_ENGINE_CHECKOUT` 指向 19074 的工作树运行 `./node_modules/.bin/vite build --config handoffs/game628-unified-p0-appearance-20261201/source/probe-vite.mjs`，再执行 `node handoffs/game628-unified-p0-appearance-20261201/verify-browser.mjs`。
