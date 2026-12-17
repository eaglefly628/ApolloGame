# Game628 深圳天气与昼夜交接

这份增量用于在双街测试九档天气、24 小时光照、屋棚积雪与脚印。雨天接续已合并的 PR #8。场景输入固定为带跑步资产的 11 月 27 日双街 `G628-1bcea57758dc4a59`。12 月初的全域统一场景、钓鱼、海岸、角色编辑和骑行各走对应专项交付。

## Windows 恢复与启动

使用 Git、Node 22 和 Python 3.12。在本分支的仓库根目录打开 PowerShell。将 `PC-INPUTS.json` 中无 `repositoryPath` 的依赖按 `path` 放进专用输入目录。通过发布席取得相应文件。标有 `repositoryPath` 的文件自动从本分支的基础提交恢复。恢复器逐项核验大小与 SHA-256，再生成独立的 `handoffs/game628-weather-work`。如果该目录已存在，保留此前工作并为本轮使用新的检出。生成目录由 Git 忽略，天气修改以本交接目录内的源码为准。

```powershell
npm ci
$weather = "handoffs/game628-shenzhen-weather-cycle-20261201"
py "$weather/restore.py" --inputs "E:\Game628\WeatherInputs"
npx vite build --config "$weather/vite.config.mjs"
py "$weather/serve.py"
```

在浏览器打开 <http://127.0.0.1:19014/prototype?scene=reference-walk>。备用场景配置在网址后加 `&profile=alternate`。用天气栏切换，拖动时刻，或点「全天播放」「看天空」。本入口使用检出版本的渲染器，不加载冻结预览里的脚底接地插桩。跨场景路线需要其他负责席的场景包。

源码单测可在取得素材前运行。

```powershell
npx vitest run "$weather/weather-cycle.test.ts" "$weather/snow-footprints.test.ts"
```

## 素材与归属

- `PC-INPUTS.json` 列出 57 个游客直入双街所需的冻结输入，包括来源、用途、字节、SHA-256 和内部复制限制。它们共 49,801,456 字节。
- 发布席现有 `Game628-Base-Art-20261129-r1.zip` 按内容匹配 25 项。雪效果补包提供 3 个运行时文件和 3 个雪材质原料。两包有 2 项重合。仓库基线另提供 19 项完全相同的文件，其余 12 项需发布席或宿主负责席补齐，包含双街宿主源码、两份场景和少量运行资产。逐项状态以清单为准。Git 里的月亮和星空是本席生成的轻量贴图。
- `host.patch` 包含天气接线及已检出渲染器的销毁签名调整。宿主源码原件、冻结场景、店面和角色素材由负责席提供。依赖从仓库锁文件安装。历史试玩、编译产物和第三方原始资产留在各自来源。
- `bake-snow.mjs` 可独立重烘檐雪和雪堆。第一个参数使用 11 月 25 日雪切片的前街 GLB，第二个参数使用雪补包中的 `snow-authoring`，第三个参数指定新 GLB 文件。已知正确的成品 SHA-256 记录在清单中。

原版小样在 macOS 浏览器验证过日夜、雨、时刻和界面切换。Windows 真机帧耗和跨场景玩法需各自复验。
