# 同页钓鱼生命周期数据

2026-11-28。只在本目录组合既有 manifest，不改原 logic/fishing.json、共享引擎、UI 或街区。不新增运行期 system，现有 GameFlow/KeyBinding/Effect/EventWhen/Timer 负责全部规则。

浏览器应静态 import `fishing-session.json`，然后 parseManifest / Engine.load。`build-lifecycle.ts` 的 `buildFishingLifecycleManifest()` 仅供离线组装；`generate.ts` 产生 JSON。`read-lifecycle.ts` 的 `readFishingLifecycle(world)` 是只读投影，仅依赖 `contract.ts` 常量，不导入生成器。

## 输入、账本与完成门

- fishing.enter、fishing.exit 分别有 action/down KeyBinding；up 忽略。fishing.action 沿用原单一动作。
- 初始 closed；closed 忽略 fishing.action。enter → idle 保留累计 caught/escaped/rounds/cancelled/exits，只清本轮 progress/tension/原因和旧输入。
- 所有活动阶段首条转移检查已锁存的 exit。casting 到 strain 退出计 cancelled，不计 caught 或 escaped；idle 退出不取消一轮；catch/escape 退出保留已完成结果。
- 结果只在首次转入 catch/escape 的 transition.do 记账，结果 onEnter 不再计数。这样重复 tick、退出、结果入口快照恢复都不会二次结算。
- fishing.phase.closed 和原11阶段为互斥 Flag；fishing.active 是组 Flag。exit.ready 表示 closed 的清理已完成。初始也 ready=true，但 fishing.exits=0。每个有效退出将 fishing.exits 加1；宿主只在 exitReady && exits>lastDelivered 时回调一次。
- 原生 keybind → Commit effect 输入有一个 tick 锁存延迟；同 tick action/exit 入队后，下一次 flow 评估 exit 优先。结果已经转移并记账后收到的退出保留该结果。
- closed 每个完成 tick 通过现有 EventWhen(level) + reset-timer 将战斗计时器保持0；未暂停/改写引擎计时系统。

## 退出摘要

退出分支保存 fishing.exit.phase.<stage> 互斥标记；fishing.exit.reason.early/missed/line-break/timeout/cancelled 保存原因。accepted exit 信号用 Effect.valueFrom 从权威资源复制 fishing.exit.progress/tension/caught/escaped/rounds/cancelled。摘要先保存，再执行 closed 清理；重复 closed exit 不更新摘要或 exits。再次 enter 不清旧退出摘要，但下一次有效 exit 会覆盖，回调以新的 exits 识别。

`readFishingLifecycle(world)` 返回：

```ts
{
  phase, active, exitReady,
  ledger: {caught, escaped, rounds, cancelled, exits},
  round: {progress, tension, reason},
  lastExit: {phase, reason, progress, tension, caught, escaped, rounds, cancelled},
}
```

账本和摘要都来自同一 Engine 的真实 Resource/Flag。模块不发额外奖励、不另写 localStorage、不接管场景资产。宿主可在退出 ready 后使用原生 World.snapshot，配自己的 snapshotOrder；恢复完整已完成出口的 snapshot 后再 enter。read helper 不为缺失 manifest 创建或修补世界。

## 复跑

```sh
node_modules/.bin/vite-node --config handoffs/game628-fishing-20261126/integration-data/vitest.config.mjs handoffs/game628-fishing-20261126/integration-data/generate.ts
node_modules/.bin/vitest run --config handoffs/game628-fishing-20261126/integration-data/vitest.config.mjs
node_modules/.bin/tsc --noEmit -p handoffs/game628-fishing-20261126/integration-data/tsconfig.json
```

测试读取标准 JSON 与生成器逐项深等，检查原 logic SHA，真实 Engine/QueuedInputSource 固定 tick 运行进入、逐阶段取消、成功/失败后退出、输入竞争、重复退出、重新进入和 snapshot 恢复。manifest warnings 和 console.warn 均须为0。此目录不签署水体、UI、场景往返或设备性能验收。
