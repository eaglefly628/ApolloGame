# Game628 单仓跨机指南

Game628 的正式仓库是 [eaglefly628/ApolloGame](https://github.com/eaglefly628/ApolloGame/tree/codex/mainbranch)，开发分支为 `codex/mainbranch`。Game628-PC 留作历史备份。游戏代码整理到 `games/game628/`，设计和交接从本目录进入。

Mac 和 Windows 均可执行以下命令。请使用尚未存在的新目录名，以免影响正在使用的工程。

```sh
git clone --branch codex/mainbranch --single-branch https://github.com/eaglefly628/ApolloGame.git ApolloGame
cd ApolloGame
git rev-parse HEAD
git merge-base --is-ancestor a6573d5ef02018c0fe341830c5c67a8f7bb4ca43 HEAD
```

退出码为 0 表示包含已验证的[公开混合设计基线](https://github.com/eaglefly628/ApolloGame/commit/a6573d5ef02018c0fe341830c5c67a8f7bb4ca43)。可直接使用的资料包括[街区品牌和地点](hybrid-town/README.md)，以及本目录的玩法与制作规范。重复更新时在该分支使用 `git pull --ff-only`。

## 当前可复建的范围

最近同版桌面签收的游戏是 CAT-01 `G628-CAT-01-9e1fdafd946eea54`，覆盖混合街景、小屋及猫咖参与和不参与路线。该签收对应项目本机冻结测试。公开主干目前缺少该候选的引擎兼容接入、可公开的完整资源和正式游戏入口，干净检出尚不能启动该版本。手机和异机仍待验。

发布侧提供新的可运行提交后，同一交付清单应提供该提交、资源版本及 SHA-256、安装和启动命令。旧的 [2026-12-04 跨机交接](cross-machine-handoff.md) 保留供找历史构建和依赖。
