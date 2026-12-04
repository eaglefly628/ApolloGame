# Game628 音频跨 PC 交接 · 2026-12-04

新增送审覆盖棋牌和钓鱼三首循环、七段场景短配乐、天气声床及 NPC 音节、48 项交互音效变体、联合试玩、自适应五轨、银行与医院两首母带。此草稿叠在 [音频底稿 PR #13](https://github.com/eaglefly628/ApolloGame/pull/13) 的 `31221592bae2ed384d51600146bfd2b7d47c5b59` 上，切到后续分支就会同时取得底稿文件。

## Windows 上先试听

已有 ApolloGame 检出时在 PowerShell 执行：

```powershell
git fetch origin
git switch --create codex/game628-audio-followup-20261204 --track origin/codex/game628-audio-followup-20261204
py -3 -m http.server 20950 --bind 127.0.0.1 --directory public/games/game628/audio
```

打开[自适应五轨试听](http://127.0.0.1:20950/adaptive-20261201/audition.html)或[银行与医院母带](http://127.0.0.1:20950/bank-hospital-20261201/)。播放器、配方和 FLAC/M4A 都随 Git。直接试听不要求 Node 或采样缓存。原声重渲染脚本仍依赖 macOS 的 afconvert。[原声音源署名](../game628-acoustic-music-20261128/README.md)

## Windows 上恢复有声游戏

将发布席审定的 U 盘文件 `Game628-Adaptive-Audio-PC-20261204.zip` 复制到 PC。它对应可试玩构建 `G628-unified-audio-223e4edfd6dbb3`。使用 Python 3.11 或更新版本。PowerShell 当前目录为 ApolloGame：

```powershell
Get-FileHash .\Game628-Adaptive-Audio-PC-20261204.zip -Algorithm SHA256
Expand-Archive .\Game628-Adaptive-Audio-PC-20261204.zip -DestinationPath .\Game628-Preview
py -3 handoffs/game628-audio-pc-20261204/verify_runtime.py .\Game628-Preview
Set-Location .\Game628-Preview
py -3 serve.py . --port 20952
```

然后打开[游戏标题](http://127.0.0.1:20952/)，也可双击解压目录的 `Start-Game628.cmd`。这个入口包含原街面、奶茶店、棋牌、河口钓鱼和公交接驳。五轨在真实位移、对话、五子棋和钓鱼等待状态切换时连续运行。银行与医院在当前交接中是单独试听的母带。正式公园池塘、银行或医院实体入口来自对应场景／玩法席。

## 发布席的内部运行包

- ZIP 内的 `runtime-manifest.json` 对每个相对路径记录字节、SHA-256 和来源。整包指纹见 [receipt.json](receipt.json)。街景美术只覆盖这个有声候选的街区、捏脸和近距购买路径。棋牌、河口、公交使用各席已冻结的本机编译件。授权范围是 Game628 项目内恢复试玩，素材权利由发布席核准后随 U 盘复制。GitHub 交付含音频席源码、配方、测试和已编曲／混音的媒体。
- 这份 ZIP 提供冻结试玩。要修改场景或玩法源码并重新编译，需要对应场景、商店、棋坛、钓鱼和公交席的源检出与输入资产。音频侧的迁机重建入口和各角色的处理界面见 [自适应候选说明](../game628-adaptive-runtime-20261201/README.md)、[联合试玩说明](../game628-unified-audio-playtest-20261201/README.md)和 [活动候选说明](../game628-activity-audio-20261201/README.md)。音乐本地运行与游戏素材恢复可以分别验证。
