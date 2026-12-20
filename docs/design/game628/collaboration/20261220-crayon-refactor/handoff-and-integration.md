# 跨机器交付与唯一合版

## 领取和文件归属

每组使用独立检出和独立资源输出目录。推荐交付源码位置 `handoffs/game628-art-refactor-20261220/<face|home|facade|ta>/`；这是一项后续制作约定，本任务包没有生成这些目录或运行资源。

制作前在 [任务板](task-board.json) 写唯一施工人、机器代号、接单时间、基线、复查人；原记录有人时先协调。任务板变更经 Git 同步后才算共享锁。不能把本机写过一行当作对方已收到。

Git 用于脚本、说明和可分发数据；模型、源文件、大贴图和预览包走既有私有 `Game628-PC` Release。共享渲染、UI、存档等仍按原角色域处理。所有机器都能制作，各单只有一个 owner；集成席唯一写最终宿主与资源清单，Windows 验收人独立于被验收资产作者。

## 恢复共同底包

从 [冻结 Release](https://github.com/eaglefly628/Game628-PC/releases/tag/wutong-pc-street-564da152df870857) 下载 ZIP 与同名 `.sha256`，核对 [baseline.json](baseline.json)，解压到新目录。先运行随包 `start.py --verify`，应为 418 项通过。

Windows 使用 Python 3.11+，进程内设置 `PYTHONUTF8=1`；Git 检出采用 LF。PowerShell：

```powershell
$env:PYTHONUTF8 = '1'
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Game628-Street-564da152df870857.zip'
# 核对 baseline.json 的 ZIP 摘要，完整解压后进入包根。
py -3 .\start.py --verify
py -3 .\start.py 24968
```

macOS 同样先验 ZIP，再运行 `python3 -X utf8 start.py --verify`；隔离预览用 `python3 -X utf8 start.py <空闲端口>`。端口已占用时另选端口，不杀其他会话服务。Release 记载的源码提交可达性需制作／集成席单独核对，不能用旧主线检出替代这个底包。

## 每组交付包

每轮用新版本目录，例如 `G628-ART-01-r01/`。以下路径都是该交付包根的相对路径，不是现成运行接口：

```text
delivery.json
overlay/                  # 仅增量资源，使用发行树相对路径
source/                   # 可编辑源、导出说明
data/                     # 绑定、组合、资产索引增量、实体差分
evidence/                 # 固定镜头截图、短视频、机器与浏览器报告
receipt.json              # 作者实测、未测项、独立复查结果
```

`delivery.json` 按 [schema](delivery.schema.json) 填写：精确 parent build/fingerprint、task、styleRevision、作者、依赖、逐文件路径／用途／大小／摘要、替换文件 beforeSha256、精确字段级 sceneEdits。初始模板含占位摘要时 `exampleOnly=true`；示例不能被当作实物交付。

无新增资源依赖时依赖数组仍存在且为空。共享材质依赖必须写明确版本；不能写“TA 最新版”。压缩包另附 SHA-256 和下载后复验记录。不含个人存档、密钥、node_modules、完整共享素材库或未核实分发范围的资源。

文件清单的 `path` 相对交付包根；运行资源必须位于 `overlay/`，应用时仅去掉该前缀后写入发行树。source、data、evidence 不自动复制进游戏。`sceneEdits.file` 相对发行树，且每条增量必须指向明确实体／组件字段；源文件摘要和目标字段前置值都要核对。新增实体用明确不存在的前置约定，由集成席映射到当前场景文件结构，不能把示例 JSON 当作可直接执行的补丁。

## 集成顺序

1. **冻结**：为原包、逻辑数据与实际使用的资源做锁；记录原外观 ID、门／proxy／相机／家具状态接口和基线性能。
2. **合同先行**：TA 材料样板、门面尺寸档与锚点、各组一件样板通过后标记共同 styleRevision；未通过前可做盘点与拆分试验，不批量重制。
3. **精确增量**：校验依赖和 parent，扫描越界路径、大小写冲突、缺件与改动面。两个交付碰同一文件或字段时停止自动应用，交原负责席位协调后重出包。
4. **只在新目录合**：复制已验基线到新候选；按 TA→人物→小屋→店面资源／组合→集成 UI／宿主的固定顺序合。共享文件由集成席应用，不靠后交包覆盖先交包。
5. **来源账**：每个文件保留基线摘要、改后摘要、来源 task/version；每次替换记录预期 beforeSha256。改后值已经相同可明确记录幂等跳过，其余不匹配拒绝。
6. **两类回滚**：保留单组候选与整合候选；撤掉任一组的资源差分应能回到精确父树。父树永不原地修改。
7. **重新标识**：最终 `build-info.json`、完整资源清单、文件摘要和新 build ID 同一轮生成。不能沿用 `564da152df870857` 来标记改后资源。
8. **验收再发布**：按 [验收表](acceptance.md) 跑 Mac 与 Windows；发布唯一私有 Release，附整包 ZIP、SHA-256、完整资源清单、报告和未验项，再从另一机器下载复验。

## 完成状态

`specified → claimed → sample-review → production → author-verified → independent-review → integrated → cross-machine-verified → owner-accepted`。

作者自测不是独立复查；独立组预览通过不是整合通过；上传成功不是另一机器签收。失败记录 `blocked` 并列精确资源／冲突／复现，不删除原证据或修改基线让它变绿。

Git 只提交本单文件；不 stash、重置、搬走他人的在途改动。本轮文档上传不代表各制作工单已认领或完成。
