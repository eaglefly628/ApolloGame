# 梧桐街 PC 接手说明 · 2026-12-04

在新的目录克隆本仓库。Game 628 的开发基线使用 `codex/mainbranch`。

```powershell
git clone --branch codex/mainbranch https://github.com/eaglefly628/ApolloGame.git
Set-Location ApolloGame
npm ci
```

各席的新交付使用 GitHub 审查分支。取某一席时，先 `git fetch origin`，再以其远端分支创建独立本地分支或工作树，按该 PR 里的启动说明复跑。初始远端清单如下。

- [视觉评审 #9](https://github.com/eaglefly628/ApolloGame/pull/9) 与 [策划 #10](https://github.com/eaglefly628/ApolloGame/pull/10)
- [场景 #11](https://github.com/eaglefly628/ApolloGame/pull/11) 与 [生活玩法 #12](https://github.com/eaglefly628/ApolloGame/pull/12)
- [音频 #13](https://github.com/eaglefly628/ApolloGame/pull/13) 与 [外观 #14](https://github.com/eaglefly628/ApolloGame/pull/14)

## U 盘运行和素材

把发布席准备的 `Game628-PC-USB-20261204` 目录完整复制到 PC 本地盘。美术文件单独放在 `Game628-Art`，预览代码在 `PC-Preview`，两者保持同级。安装 Node.js 22 后双击 `Start-PC.cmd`。看到 `Verified 181 files` 后，打开 `http://127.0.0.1:20924/`。

USB 内的预览是 `G628-P0-INTEGRATED-R4-a3f1b403970b6a86`，仍是隔离复验候选。其构建关联的引擎提交为 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a`。其他席后续提交与该候选分别验收。USB 中另有旧双街开发的基础素材与 Git bundle，按 USB 的 README 恢复。

GitHub 仓库存放可分发源码、数据与说明。美术原始工程、许可待核内容与大体积运行素材由发布席在公司内部交接，按照素材清单恢复。实际 Windows 机器仍需复验。
