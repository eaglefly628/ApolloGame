# Game 628 · 我的小屋 Windows 续接

本目录提供已签 R4、统一 P0 挂载数据和最新局部反弹光试装的场景源。已签 R4 保留原场景 SHA；暖墙、昼夜和局部反弹仍是独立候选。场景、材质绑定和光照预设可直接编辑。P0 跨场景、存档与经济仍由统一宿主接入。

## Windows 启动

从 GitHub 切到 `codex/game628-my-home-pc-20261204`。把 U 盘里的 `Game628-Home-PC-20261204.zip` 原件复制到电脑。对照 [U 盘资产清单](usb-manifest.json) 可核对归档和逐文件的 SHA-256、来源、字节数与内部开发用途。

在仓库根目录的 PowerShell 执行，替换 ZIP 路径为实际所在位置。

```powershell
py -3 .\docs\design\game628\home-pc-handoff\restore.py "E:\Game628\Game628-Home-PC-20261204.zip" .\home-preview
py -3 -m http.server 19007 --bind 127.0.0.1 --directory .\home-preview
```

- [局部反弹光试装](http://127.0.0.1:19007/?scene=my-home-v5)，右上角切换昼夜和吊灯。
- [昼夜基线](http://127.0.0.1:19007/?scene=my-home-v5-bounce-base) · [19001 暖墙](http://127.0.0.1:19007/?scene=my-home-v5-warm-base)。
- [已签 R4](http://127.0.0.1:19007/?scene=my-home-v5-r4) · [V2 扩建](http://127.0.0.1:19007/?scene=my-home-v2-expanded)。
- [P0 游玩取景](http://127.0.0.1:19007/?scene=my-home-p0-walk) · [P0 绿门检查视角](http://127.0.0.1:19007/?scene=my-home-p0-door)。统一宿主消费 [P0 挂载](p0-mount.json) 与 [P0 资源指纹](p0-asset-lock.json)。

静态试玩只需 Python 和支持 WebGL 的 Chrome。Windows 的 Chrome 实机仍待复验。安装仓库的 Node 依赖后，从另一终端执行横屏及窄屏复拍。

```powershell
npm ci
node .\docs\design\game628\home-pc-handoff\verify.mjs http://127.0.0.1:19007
```

## 编辑与复跑

- 直接编辑 `scenes/*.json` 中相应场景，恢复时传入新的输出目录。保留已签 R4 原场景 `my-home-v5-r4.json`，在候选副本上调光。
- `recipes/` 是离线美术脚本，供重做法线、AO、暖墙、昼夜、局部反弹。复制对应配方目录到自己的工作区，把已恢复的 `home-preview` 复制为该配方目录下的 `dist` 再运行。配方含 19001、19005 和 19007 所需的原现场景别名，法线和 AO 则各自随附 `base-scene.json`。PNG 生成需 NumPy 与 Pillow，AO 用 Blender 后台执行 `bake-furniture-ao.py`。
- ZIP 中的静态宿主和美术运行件来自小屋本机已跑版本。K 线原始 Blender 源、授权不明资产以及个人存档有各自归属；本包提供可运行 GLB 与贴图，适用于 Game 628 内部继续开发。

Git 送审基线 `40768c08be5477c0ad887f3771c7cad8110c9794`。本交接为小屋独立候选，不代表统一试玩签收。
