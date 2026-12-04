# Game 628 双骨 IK 独立审查与 PC 复验

审查基线为 `40768c08be5477c0ad887f3771c7cad8110c9794`。目录内的探针复现该基线的行为。极点跳变、越界回退和错误链顺序的断言用于确认已知现象。共享渲染层获准修复后，应把相应断言改为持续性和最终接触门槛。

## PC 入口

在 ApolloGame 检出本交接分支，从仓库根目录运行。使用 Node 24 和仓库锁文件安装依赖。

```powershell
npm ci
node node_modules/vitest/vitest.mjs run --config handoffs/game628-two-bone-ik-review-20261204/vitest.config.mts --cache=false --minWorkers=1 --maxWorkers=1
```

默认使用合成骨架和道具。开启真实资产复验后，再核对两个冻结街景清单、36 个外观变体的摘要和 skin 声明，并用 GLTFLoader 实际采样三种外观和基础 GLB。

```powershell
$env:APOLLO_REVIEW_INPUT_ROOT = (Get-Location).Path
node node_modules/vitest/vitest.mjs run --config handoffs/game628-two-bone-ik-review-20261204/vitest.config.mts --cache=false --minWorkers=1 --maxWorkers=1
Remove-Item Env:APOLLO_REVIEW_INPUT_ROOT
```

独立 WebGL 复验可调用仓库已有的 `scripts/verify-bone-sockets-browser.mjs`。把 `RENDER_PROBE_CHROMIUM` 设为本机 Chrome 可执行文件的绝对路径。

## 发布席迁机清单

权威清单为 [runtime-inputs.json](../game628-unified-appearance-20261126/runtime-inputs.json)。它逐个列出路径、字节数、SHA-256、来源和分发范围。下方选择这次真实资产复验需要的 40 项。来源为 18931 冻结工作台、捏脸和双街试玩。仅限 Game 628 项目内部迁机，经发布席核验授权后复制。

USB 根目录保留仓库相对路径。把 `$usb` 改成已批准的制品根目录后，从 PC 的 ApolloGame 根目录运行。程序先核验整批 USB 摘要，再检查目标检出中的已有文件，最后补齐缺项。

```powershell
$usb = 'E:\ApolloGame-628'
$manifest = Get-Content handoffs/game628-unified-appearance-20261126/runtime-inputs.json -Raw | ConvertFrom-Json
$prefix = 'handoffs/game628-unified-appearance-20261126/'
$rows = @($manifest.files | Where-Object {
    $_.path.StartsWith($prefix) -and $_.path -match '/(avatar-\d{4}\.gltf|shared-body\.bin|traveler-martial-preview\.glb|crowd-street\.json)$'
})
if ($rows.Count -ne 40) { throw "Expected 40 review inputs, found $($rows.Count)" }
$rows | Select-Object path, sha256, source, distribution
foreach ($row in $rows) {
    $inputFile = Join-Path $usb $row.path
    if (!(Test-Path -LiteralPath $inputFile -PathType Leaf) -or (Get-FileHash -LiteralPath $inputFile -Algorithm SHA256).Hash -ne $row.sha256) {
        throw "Missing or mismatched USB input $($row.path)"
    }
    if ((Test-Path -LiteralPath $row.path) -and (Get-FileHash -LiteralPath $row.path -Algorithm SHA256).Hash -ne $row.sha256) {
        throw "Local file differs from the frozen input $($row.path)"
    }
}
foreach ($row in $rows) {
    if (Test-Path -LiteralPath $row.path) { continue }
    New-Item -ItemType Directory -Force -Path (Split-Path $row.path -Parent) | Out-Null
    Copy-Item -LiteralPath (Join-Path $usb $row.path) -Destination $row.path
}
```

## 复现结论与参考

- 628 冻结街景用 `AnimState3D` 播放 `walk`。每份场景含 3,248 个实体，`IK3D`、`BoneSockets3D`、`Attach3D` 均为 0。36 个外观变体无 `skins`，实载样本的右臂关节为 `Object3D`。当前资产能播片段，无法按原生 `Bone` 契约绑定实时握姿。见 [冻结清单](../game628-unified-appearance-20261126/runtime-inputs.json) 和 [骨骼绑定](../../src/renderer/three/inverse-kinematics.ts#L119-L129)。
- 0.33 m／0.27 m 双骨链的极点过轴会让肘部单帧跳约 300 mm、上臂转约 56°。约束刚跨出最大伸展时，整条握姿退回约 297 mm。目标丢失时台架腕点立即跳约 173 mm。见 [解析解](../../src/renderer/three/two-bone-ik.ts#L16-L53) 和 [缺目标及越界处理](../../src/renderer/three/inverse-kinematics.ts#L90-L166)。
- 按主手、随身杆、辅手的依赖求解时两手对齐。反序时辅手偏 273 mm。重叠写骨的三条链全部报活跃时，最终两手各偏 209 mm。见 [每帧定序](../../src/renderer/three-renderer.ts#L572-L616)。
- 权重归零逐分量复原，固定姿态重复 10,000 次无漂移。模拟槽有权重时，覆盖层资源等待或 SHA 拒收依然允许 IK 修改手臂。CPU 台架会打印帧分位数和遍历次数，时间随机器负载变化。见 [槽权重](../../src/renderer/three/ik-params.ts#L37-L43)。

下一项工程验收是让一套 628 角色通过真实原生骨架和命名 socket 检查，随后在最终渲染姿态测双手。建议稳定持握时每手位置误差 p95 ≤ 5 mm、最大 ≤ 10 mm、朝向最大 ≤ 3°。极点退化和伸展边界需检查肘腕连续性。文件为审查证据和迁机入口，实际持竿画面、网格接触和 Windows／移动端性能均待实机验证。
