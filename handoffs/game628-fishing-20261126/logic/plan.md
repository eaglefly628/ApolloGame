# 钓鱼规则能力计划

2026-11-26。本目录只实现隔离玩法数据与真实引擎回归，不改渲染 Session、水体、共享引擎和其他候选。父任务负责池塘和 UI 接线。

已实读 CLAUDE.md、docs/playbooks/events-logic.md、pick-list.md、src/assembly/capability-registry.ts，以及 flow/event-when/effect-apply/keybind/timer 的实际实现。结论：现有能力可以重组，零新 system，零游戏规则解释器。无需引擎缺口 A/B。

| 能力 | 用途 |
|---|---|
| t3-flow | 状态、onEnter、按 tick 的 after 门、阈值及分支优先级 |
| t2-keybind / t2-effect-apply | 单一 fishing.action 入队后锁存输入 Flag；UI 不直接改世界 |
| t2-event-when / e1-timer | 钩住鱼后重置 900 tick 总战斗时限 |
| f1-resource / f2-flag | 进度、张力、鱼获/失败/轮次账本、阶段投影 |
| w1-random | 固定种子保留；本最小玩法没有随机抽鱼，不消耗随机序列 |

fishing.json 是标准 manifest，直接由 parseManifest + Engine 运行；不是待写解释器的自定义规则表。抛竿 42 tick、等鱼 180 tick、咬钩窗口 120 tick、钩住过渡 18 tick。收线窗口 48 tick，鱼挣扎 45 tick；好时机收线加 1/4 进度并减张力，错时机加张力，错过收线窗口同样加张力。张力 3/3 或总时限 900 tick 逃脱；进度 4/4 上鱼。收线/失误过渡 12 tick 防止同一窗口连点刷进度，入态清锁存输入。

UI/键盘统一发送 fishing.action；两个现有 KeyBinding 分别匹配 action 和 down，相位 up 不会重复提竿。成功或失败后按一次回到 idle，再按一次开始新一轮。结果态入口只记账一次。用户无操作会错过咬钩或因连续错过窗口逃脱，不会无限挂住。

GameFlow.current 是转移权威；fishing.phase.<state> Flags 在新态 onEnter 时更新，可能晚一 tick（16.7ms），UI/渲染应统一消费这些投影以保持一致。每态入口清全部其他阶段标记，便于 visibleWhen/resolveVisible。fishing.fighting、fishing.cast-active、fishing.result 是组标记。失败原因使用互斥 Flag fishing.reason.early/missed/line-break/timeout，idle 清空原因。资源使用 fishing.progress/tension/caught/escaped/rounds。

实际组合测试发现 j1-state/state-sync 与 t3-flow 会经 State 组件推断出定序环并告警，因此本数据不加载不需要的 j1-state，不用 State 镜像，直接复用 Flag 投影，保持零排序告警。没有修改系统排序或共享源码。

测试通过真实 Engine、parseManifest、QueuedInputSource、applyCommands 的固定 tick 接缝推进；无 requestAnimationFrame、墙钟和伪造状态机。稳定种子重复比较真实世界 hash。逻辑测试不对父任务尚未完成的水体/视觉/设备性能签署。
