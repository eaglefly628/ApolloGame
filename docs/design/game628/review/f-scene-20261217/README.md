# 梧桐镇 F 版场景重放

本目录移交场景席的模型源、纹理处理、摆位、碰撞代理、面包房机位和街道 HUD 接皮肤方法。场景覆盖梧桐街前后街五个街块。F-TOWN 的审查版本为 G628-F-TOWN-d437998b1e0ba813。后续联合候选 G628-F-WALK-be780fd7f52a73c3 曾在 21992 端口运行，由联合版本的登记文件识别。

## 重建场景增量

准备 G628-F-HOME-4e6f966017fcebc4 的完整解包目录。配方按实际字节校验，兼容基线也需通过 scene-lock.json 内 56 项输入哈希。重放记录使用 Python 3.12、Pillow 12.1.1 与 NumPy 2.4.2。PNG 编码版本差异会以对应输出文件名报出。四个新模型由配方生成，模型用米和 Y 轴朝上。

```sh
python3 -B test_scene.py /path/to/F-HOME
python3 -B build.py /path/to/F-HOME /tmp/f-scene-overlay --camera --ui-tokens /path/to/f-ui.mjs
```

默认输出 55 个场景路径及 scene-receipt.json。各路径记录输入和输出 SHA-256。机位选项应用于尚未修正的面包房宿主，已经接过该增量的宿主会触发锚点校验。可选 HUD 输入使用 TA 的 f-ui.mjs。同一宿主上还有其他席的变更时，按相同输入顺序合入，逐项核对前置哈希。日后采用 OBJECT、STROKES、PIGMENT、RICH 的版本继续沿用物件表面笔触。

## 还原历史 F-TOWN 试玩

精确重放使用 G628-ATELIER-678f84618495f2df 静态基线与场景席冻结的 G628-F-TOWN-d437998b1e0ba813-overlay.zip。ZIP SHA-256 为 `17f20e549e7d43bf21497af4151376431b0c4a5d04c4586235243180d3fd6ec3`。配方逐项检查 137 个增量路径。原审查构建的完整指纹为 `d437998b1e0ba8138ec28fdbb0313044a0f16bb1893262dffd1846d1af9cc515`。

```sh
python3 -B replay.py apply /path/to/atelier-dist /tmp/f-town /path/to/G628-F-TOWN-d437998b1e0ba813-overlay.zip
python3 -m http.server 21994 --bind 127.0.0.1 --directory /tmp/f-town
```

从独立证据目录运行本目录的 verify.mjs 并传入试玩地址。本地使用仓库 Playwright 与 Chrome。流程从标题进入，确认角色，经过小屋、后街、中巷，进出面包房，检查前街东西段，经东巷回后街。脚本检查室内机位、货架模型请求、HTTP 和 WebGL 错误。原审查版已走完该路线。

## 还原基础游戏所需的上游

场景锁记录 F-HOME 的实际资源路径。重放历史基础游戏需要 atelier 静态基线本身，包含入口及宿主、已编译的引擎和玩法、跨街与室内地图、基础角色和家具、K 道具、天空云山、原素材和交互。精确 F-TOWN 另需小屋和院子增量、TA 材质与 UI 令牌、新版角色编辑器及模型。合版 ZIP 和上游资源从对应席或联合版本归档取用。基础游戏构建入口以联合版本的主线登记为准。场景配方适合把上述版本接起来，也可按配方逐项校验收到的资产。
