# Game 628 捏脸与手部 IK · Windows 交接

此分支以 `40768c08be5477c0ad887f3771c7cad8110c9794` 为基线。八个已有脸型 ID 保持，新增 ID 8–11，男女共用。外观选择继续通过 `game628.appearance.v1` 与 `face=v2.*` 传入街区。首次档默认暖金长发女性，单独的场景接线契约和素材锁见 [统一 P0 外观交接](../game628-unified-p0-appearance-20261201/README.md)。

## 恢复内部素材

发布席从已核准的冻结运行制品复制到 U 盘，保持仓库根相对路径。正式捏脸双街清单有 83 个文件，手部验证台另需 9 项。[捏脸清单](../game628-unified-appearance-20261126/runtime-inputs.json) · [手部验证台清单](runtime-inputs.json)

12 脸型的 `avatar-*.gltf` 对应内部冻结版 `G628-SWITCH-12-FACE-eafd5471d2000b08`。保留的旧版八脸型网格可作为重建输入，具体命令为在候选外观目录执行 `py -3 bake-switch-heads.py <冻结的八脸型候选目录>`，需要 NumPy。冻结源目录应包含旧版目录 JSON、场景 JSON、运行输入清单以及 36 个角色模型与共用缓冲。重新生成后以 Git 上的 12 脸型清单对比。外部来源的动作运行制品由发布席确认项目内可复制范围。核准前保留在原位置。

在仓库根目录以 PowerShell 恢复两项清单，替换 U 盘根目录。以下命令会先检查全部输入，再复制。干净检出下使用。

```powershell
$assetRoot = 'E:\Game628-internal'
$locks = @(
  'handoffs/game628-unified-appearance-20261126/runtime-inputs.json',
  'handoffs/game628-body-hand-clearance-20261201/runtime-inputs.json'
)
$items = foreach ($lock in $locks) { (Get-Content -Raw -Encoding UTF8 $lock | ConvertFrom-Json).files }
foreach ($item in $items) {
  $inputPath = Join-Path $assetRoot $item.path
  if (!(Test-Path -LiteralPath $inputPath -PathType Leaf) -or
      (Get-Item -LiteralPath $inputPath).Length -ne $item.bytes -or
      (Get-FileHash -LiteralPath $inputPath -Algorithm SHA256).Hash -ne $item.sha256) {
    throw "Missing or mismatched input: $($item.path)"
  }
}
foreach ($item in $items) {
  $parent = Split-Path -Parent $item.path
  New-Item -ItemType Directory -Force $parent | Out-Null
  Copy-Item -LiteralPath (Join-Path $assetRoot $item.path) -Destination $item.path
}
```

## 本地入口

安装 Node.js 22、Python 3.11 以上和 Chrome。按以下顺序在 PowerShell 启动标题、工作台和真实双街。

```powershell
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed' }
$env:PYTHONUTF8 = '1'
Push-Location handoffs/game628-unified-appearance-20261126
..\..\node_modules\.bin\tsc.cmd --noEmit -p tsconfig.json
if ($LASTEXITCODE -ne 0) { throw 'Type check failed' }
foreach ($mode in 'production','title','editor') {
  ..\..\node_modules\.bin\vite.cmd build --mode $mode
  if ($LASTEXITCODE -ne 0) { throw "Build failed: $mode" }
}
py -3 fingerprint.py
if ($LASTEXITCODE -ne 0) { throw 'Runtime validation failed' }
$env:GAME628_AVATAR_PORT = '19074'
py -3 -B serve.py
```

打开 [捏脸及双街](http://127.0.0.1:19074/)。在第二个终端，从仓库根目录运行以下命令。

```powershell
Push-Location handoffs/game628-body-hand-clearance-20261201
..\..\node_modules\.bin\vite.cmd --host 127.0.0.1 --port 20924 --strictPort
```

打开 [体型与 IK 验证台](http://127.0.0.1:20924/)，按 I 切换修正。Chrome 回归分别在外观目录运行 `node verify-switch-heads.mjs`，在 IK 目录运行 `node verify.mjs`。统一生活版的场景宿主及其配套制品由场景席交付。主街 IK 试接原来挂在 `feet.mjs` 的混合后回调，下一帧混合前复原，限制 idle、walk、run。60 Hz 独立验证台通过手掌判定，前臂仍有剩余代理重叠。实际试玩接入还需场景席验收求解开销。

场景席可从独立统一候选的 `feet.mjs` 基线复用 [接线补丁](feet-integration.patch)，适用基线文件 SHA-256 为 `5c2c0f1a40ea1dc39d386b6f7d89fdd31e8bf83de55c86ba8f417ed1f7eb2ebe`。仅在隔离候选目录使用 `git apply --check --unidiff-zero <补丁路径>` 核对，再由场景席评估接入。
