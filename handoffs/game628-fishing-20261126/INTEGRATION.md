# Game628 公园钓鱼接入契约

版本 `g628-fishing-session-v1`，2026-11-28。玩法施工归属：本目录；场景线拥有街区、公园、摊位和路径。首轮无支付、经济、流体物理或新玩法 system。此文件先交接可消费接口，实测与状态随后记录在 `STATUS.json`；文档存在不表示整条街区路径已验收。

## 路径及双方边界

目标：梧桐街 → 公园 → 池塘边「钓鱼摊」→ 钓鱼 → 退出回摊位。

场景线提供指定池塘实际源及指纹、原生表现消费方式、角色落点/朝向、浮漂水面落点、镜头与返回摊位位置；核验可从街区抵达，并在退出后恢复位置、相机及输入。找不到源时保持未确认，不能将河口或其他水面标成原池塘。

玩法侧提供独立会话模块与确定性生命周期 manifest；不修改街区，不改指定水体。现有 `logic/fishing.json` 保留原始指纹，通过 `integration-data/` 组合进入/退出数据。钓鱼动作候选 `../game628-fishing-motion-20261128` 当前为河口草稿，先核质量，非首版必需依赖。

## 同页模块接口（实现入口 `session.ts`）

```ts
mountFishingSession({
  container,       // 场景现有 LayoutNode 挂载位，HTMLElement
  presentation,   // 场景提供已核验池塘及钓鱼表现标准 manifest / AssetIndex
  sessionId,      // 场景分配的稳定本地会话 ID
  initialCheckpoint,// 可选：上次退出回调返回的检查点，含标准 snapshot/order 与会话标识
  onExit,         // 收到已完成清理的退出结果后恢复摊位；不用于另发渔获
})
// Promise<FishingSession>；进入失败必须释放新增资源并保留场景的可恢复状态。

interface FishingSession {
  enter(): void;       // 入队 fishing.enter；重复进入不清账本
  action(): void;      // 入队 fishing.action；不直接写世界
  exit(): void;        // 入队 fishing.exit；等 fishing.exit.ready 后回调一次
  read(): SessionView;// 只读阶段、资源、成功/失败及状态
  dispose(): void;     // 移除监听、停止引擎、释放自己创建的渲染器/资产/UI；重复调用安全
}
```

该会话单独运行既有 Engine 固定 60Hz 与标准 manifest；同页挂载，无 `window.open`、新标签或跨源消息。场景进入前暂停漫游输入并保存返回点；会话进入确认后展示。返回由场景恢复原渲染面与输入。`dispose()` 是释放，不是成功、失败或记账命令；正常离开先 `exit()`，等退出回调保存快照后再释放。

`enter()` 返回代表命令已入队；场景等待 `read().active===true` 再显示/聚焦接入面，不能将同步返回误当成模拟已入态。`read()` 不推进模拟。挂载 Promise 完成表示资产和现有模型解析预热完成；场景切换取消时 abort 本次挂载，并保留旧场景。

注意：暂停旧 Engine 本身不等于卸下它的键盘监听。场景必须 gate/卸下旧 KeyboardInputSource；`preventDefault()` 不会阻止另一个仍注册的监听器收同一个 F/Escape。模块只负责自己监听器的活动期与退出清理，不越权访问街区输入源。

场景也可直接消费 lifecycle manifest，在自己的已有统一宿主内运行相同动作/旗标协议；不需要复制一个钓鱼判定器。

## 输入与旗标

| 输入/投影 | 语义 |
|---|---|
| `fishing.enter` | 从 closed 进入 idle；保留 ledger，只清本轮状态 |
| `fishing.action` | 抛竿、咬钩窗口提竿、松劲时收线、结果确认；原有规则不变 |
| `fishing.exit` | 优先于本拍普通动作，所有阶段返回 closed；取消未完成轮不伪造逃鱼/渔获 |
| `fishing.active` | 生命周期已进入；场景据此控制漫游输入与 UI |
| `fishing.phase.<state>` | closed 及原11阶段的互斥 UI 投影 |
| `fishing.exit.ready` | closed 清理完成；宿主可读取结果和标准快照，然后恢复摊位 |

F 为钓鱼动作；退出按钮发 `fishing.exit`，Escape 在钓鱼活动期间发同一动作。原生按钮 Enter/Space 保持原生行为。跨场景进入的按键不重放；同页旧键盘源在钓鱼期间由场景暂停/卸下。KeyBinding 只接 action/down，up 不二次触发。

## 成功、失败与账本

原 `fishing.progress` 0..4、`fishing.tension` 0..3、`fishing.caught`、`fishing.escaped`、`fishing.rounds` 均为真实 Resource。四次有效收线进入 catch。接入版本只在首次转入 catch/escape 的 `transition.do` 中结算一次，结果 `onEnter` 只投影，恢复快照不重复记账；这是为保证已锁存的退出请求先于结果转移。提前提竿、漏咬钩、断线、总超时通过互斥 `fishing.reason.early|missed|line-break|timeout` 区分。

宿主 read/退出结果是这些权威字段的只读投影，不发钱、不加背包、不重复授奖。额外累计 `fishing.exits` 为有效退出序号，`fishing.cancelled` 只统计未完成轮的取消。idle 和已完成结果退出均不增加 cancelled。退出摘要由数据保存至 `fishing.exit.phase.*`、`fishing.exit.reason.*` 和 `fishing.exit.progress/tension/caught/escaped/rounds/cancelled`。

回调带 `{protocol, sessionId, sequence, view, snapshot, order}`；`view` 含 `{phase,active,exitReady,ledger,round,lastExit}`。`ledger` 为 `{caught,escaped,rounds,cancelled,exits}`；`lastExit` 记录退出前阶段/原因和本轮进度、张力及账本。`snapshot/order` 是退出完成的标准 World.snapshot/snapshotOrder；整个回调对象可作为 `initialCheckpoint`（结构上允许多余字段）。模块只接收同 sessionId/协议且 closed 清理完成的检查点，拒收正在结算的活动态快照。再次到摊位 closed → enter → idle 后累计渔获继续保留。首版不承诺跨浏览器重启存档；若场景已有存档只保存同一检查点，不另写结算规则。

## 资源与来源要求

`presentation` 必须持有：已核验的 `renderSource`（kind=pond、实际源路径/哈希及核验记录）、标准渲染 manifest、游戏本地 AssetIndex。可原样消费指定池塘的已存在实现；需要新增共享渲染能力时按 owner A/B 流程，不在此宿主另画水或塞私有物理。

精确字段：`renderSource:{kind:'pond',verified:true,source:string,sha256:64位十六进制,evidence:string}`、`manifest:{capabilities?,entities}`、`assetIndex:{version,assets}`、可选 `background`。这些标记只有结构校验，不替代场景线的真实来源核查。`manifest` 只交池塘/钓位表现实体，不重复放入原钓鱼逻辑；`fishing-*` 实体和 `fishing.*` 语义ID为玩法保留。AssetIndex 使用本地 mesh/texture/material 统一注册路线，首版不需要动作草稿特有的 renderer Vite 补丁。资源加载及模型首帧预热先完成，调用方再显示接入面；取消支持 `signal`，取消后立即释放会话，晚到资源结果丢弃，不承诺中止已经发出的网络请求。

无角色动作模型依赖的第一版可以先消费已确认的场景角色/现有姿态。动作草稿、竿线握点与浮漂属于后续验证的表现面，不能因此阻塞生命周期接口。具体落点从场景数据提供，不复用河口草稿写死坐标。

## 联验门

场景验证完整来回路、同源同页、返回摊位的坐标/朝向/输入/镜头；玩法验证逐阶段退出、退出与动作竞争、成功/失败/取消只结算一次、重复退出、重新进入与快照恢复。联合实玩至少一轮上鱼、一轮逃鱼和一次途中退出，再检查返回后可移动、再次试钓账本不回退。独立预览与原街区入口并存；不推送或发布。

## 可直接导入的启动示例

```ts
import { mountFishingSession } from '../game628-fishing-20261126/session.js';
// 在场景的既有交互/流程动作确认后，由其已有切场宿主执行：
// 1. 保存真实摊位返回点/朝向/相机并停用漫游输入。
// 2. 在已有 LayoutNode 中准备隐藏但有尺寸的独立挂载面。
let fishing;
try {
  fishing = await mountFishingSession({
    container: fishingSurface,
    presentation: verifiedPondPresentation,
    sessionId: 'park-stall-1',
    initialCheckpoint: previousFishingCheckpoint,
    signal: loadingAbortController.signal,
    onExit(receipt) {
      previousFishingCheckpoint = receipt; // 保存同一权威账本，不另发鱼/钱。
      fishing.dispose();
      restoreStallSurfacePoseCameraAndInput();
      restoreStallEntryFocus();
    },
  });
  fishing.enter();
} catch (error) {
  restoreStallSurfacePoseCameraAndInput();
  restoreStallEntryFocus();
  showExistingSceneLoadFailure(error);
}
```

示例中的保存/恢复和错误提示由场景的既有宿主提供，不是新增玩法逻辑。模块包可单独构建为 `session-dist/fishing-session.js`；同仓消费优先源码 import 以共享已有依赖。独立接口预览使用 `integration.vite.config.mjs`（18992，产物 `dist-integration-20261128`）；缺少 `public/prototype.json` 的真实池塘配置时明确显示待接入，不作为可玩池塘交付。
