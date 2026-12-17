# Game 628 小屋与后院 · 12 月 17 日

此处保留从早餐版到可步行、可布置的 3D 小屋增量。独立家庭场景为 G628-ATELIER-678f84618495f2df。带庭院、材质及布置按钮改动的独立复跑版为 G628-HOME-LOCAL-1b34aed7e752d034。它不包含总策的全镇材质、天空和角色增量。旧 Windows 取景源见 docs/design/game628/home-pc-handoff，仅供对照。

## 从空输出目录重放

使用新的检出，Python 3.11+、Node 22，从仓库根运行。将 /path/to/depot 换为内部资产根目录，保留 handoffs 相对路径。脚本检查 inputs.json 中的字节摘要，缺文件时打印路径并退出。已有 dist 时请另用干净检出。PC 设 PYTHONUTF8=1 并使用 LF 换行。

    node handoffs/game628-home-yard-furnishing-20261213/check-rules.mjs
    python3 handoffs/game628-home-navigation-20261217/replay.py /path/to/depot
    python3 -m http.server 21991 --bind 127.0.0.1 --directory handoffs/game628-f-home-20261217/dist

另开终端，安装 Playwright 和 Chrome 后运行。浏览器脚本以 Mac Chrome 为验收环境，可用 HOME_PREVIEW 指定另一隔离服务的根 URL。

    mkdir -p handoffs/game628-f-home-20261217/evidence/furniture
    node handoffs/game628-f-home-20261217/verify.mjs

## 依赖及归属

- host 为场景线早餐版 6d078c861e9a55b2 的内部运行文件，yard 为小屋 12 月 7 日后院数据与 K 线等模型。沿用现有项目内授权，仅由内部发布包恢复，禁止据清单对外再分发。
- decor 为本席制作的 atelier.glb，含门垫和装饰。edit-only 为本席两张门垫及装饰图源，仅 Blender 重新编辑时需要。以上均在内部资产根按 inputs.json 查找。仓库含本席 Blender 源、床、卫浴、移门和庭院等复跑用模型。suite 中间模型参与原有指纹计算。
- 复跑顺序为后院及家具、过门、午后、床与卫浴、atelier 和局部材质。总装可从 atelier/dist 读取，或用相邻 game628-f-home-20261217 内的 integrate.py、surfaces.mjs 和 yard.glb 接入。已有后续全镇版本时勿覆盖宿主或重复安装。无屏幕滤镜。
- 从普通标题进屋，朝左进兔兔门垫卫浴，右侧往返后院，下方去后街。布置模式独占方向输入，移动桌凳后确认，刷新核对 homeFurniture，保留旧档 placed。测试报告写入 evidence/route.json。

## 21992 联合验收

总策的 461 文件校验包括早期未被当前场景引用的三件模型和九个对照页文件。请在干净检出中给 replay.py 追加 --joint，从内部素材根读入清单中 joint-only 的 12 个归档文件。它们只补到 atelier/dist，均不进 Git。将场景席的 G628-F-TOWN-d437998b1e0ba813-overlay.zip 按内部原相对路径放到检出的 handoffs/game628-f-scene-20261217/ 下，然后在仓库根运行以下命令，输出目录须尚不存在。

    python3 docs/design/game628/review/f-20261217/joint.py . ../home-joint-preview --walk /path/to/depot/handoffs/game628-f-walk-check-20261217

此检查以总策的 G628-F-WALK-be780fd7f52a73c3 全文件清单为准。
