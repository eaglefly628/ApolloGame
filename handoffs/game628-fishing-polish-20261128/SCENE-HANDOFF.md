# 梧桐街钓鱼原型 v1 · 场景接入登记

2026-12-01，Jun 确认河口原型的第一版表现，要求由「Game628@场景」合入游戏。

## 合入内容

- 采纳河口原型已验证的抛竿、浮漂入水即前滑和下沉、等待、咬钩、提竿、收线及上鱼收尾。最后左手接鱼，在胸前展示，再放进岸边水桶，收尾约 3.2 秒，提前按 F 不截断动作。
- `landing.mjs` 是收尾时点与桶尺寸的来源。角色骨架使用 `fish-hold`、`fish-cast`、`fish-set`、`fish-reel` 和 `fish-land`。鱼挂左手、放鱼及桶内表现可对照 `fishing-view.mjs`。
- 正式入口沿用玩法席 [g628-fishing-session-v1](../game628-fishing-20261126/INTEGRATION.md) 的同页会话、固定 tick 和渔获结算。以游戏中的真实钓点配置站位、水面、落漂点、桶口、机位和返回点。河口试玩的固定坐标、私有 Vite 渲染注入和本地宿主仅供对照。
- 指定池塘如仍缺可玩场景，按 [池塘联验前置核查](../game628-pond-integration-20261128/README.md) 注册真实源后再接线。河口候选的两机位验收不能代替正式池塘或合并构建的验证。

## 内部资产

| 项目相对路径 | 字节 | SHA-256 |
| --- | ---: | --- |
| `handoffs/game628-fishing-polish-20261128/public/art/traveler-fishing.glb` | 2981164 | `b8cb9539a316b78e7d6b6f73a4155a4c76af735da7933f1b15fc8a833d88c5ef` |
| `handoffs/game628-fishing-polish-20261128/public/prototype.json` | 79569 | `0c30c0660e3c53d41ede2432b88cc5c19c9aaff7693afc27338195bf7ba3c474` |

GLB 从现有旅行者骨架派生，动作库来源及指纹见 `motion.json`。GLB 交项目组内部资产路径，原片和导出的独立动作 GLB 不进公开源码库。

## 验收

河口侧面和正斜侧都通过浮漂入水、咬钩、四次收线、左手展示、桶口释放和保留单次钓获。合并后走游戏正常入口，复测场景到钓位、上鱼入桶、返回原位置。另查提前操作、脱钩和主动退出的账本行为。
