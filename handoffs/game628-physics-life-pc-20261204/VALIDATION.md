# 本次迁机验证

候选 `G628-PHYSICS-LIFE-PC-20261204-r1`。主源码基线 `40768c08be5477c0ad887f3771c7cad8110c9794`。本机 macOS 复验，不代替 Windows 真机验收。

## 已完成

- 原生活/花园/草靶归档与逐文件清单核验：76、184、99 项分别匹配；散列记录在 `ORIGINAL-ARCHIVES.json`。未直接上传这些包含美术和历史证据的原包。
- 明确文本白名单暂存，个人路径/凭据/二进制检查，保留原文件与导出散列。最终清单见 `SOURCE-MANIFEST.json`。
- 生活规则/业务/保存/UI 模块：43 项通过；恢复 `run-asset.json` 后 TypeScript 退出 0。实际新入口 :19101 浏览器 13 项通过，errors/failedResources 均空。
- 花园规则、存档/背包、场景与动作：39 项通过。远端基线的专项 TypeScript 指出三个 strictRead 缺项，没有删保护选项。通过 `prepare-garden.py` 实际新建独立目录、恢复引擎席依赖和同一运行 ZIP 后，专项 TypeScript 退出 0，`play.mjs garden` 在 :19114 重新构建成功。该实际入口的连续浏览器流程执行挥空、蝴蝶捕获、树干甲虫警觉后沿枝惊逃，console warnings 空；最终因连续录制超过30秒断言退出1，不把整条录制脚本记为通过。
- 草靶规则：23 项通过；TypeScript 退出 0；实际 GLB、K 五件散列、接点、台高、目标网格：6 项通过。
- 花园运行 GLB、索引、碰撞、锚点和最终几何报告：5 项通过。2 项原始素材/生成器重建检查显式跳过，输入留给美术编辑交接；不计为运行验证通过。
- 街边棋坛 45 项模块测试通过，专项 TypeScript 退出 0；实际新入口 :19072 浏览器 14 项通过，errors 0。普通模式选项只修改两处既有会话；原调用缺省行为保留。
- 四个专项在远端基线构建均退出 0。Vite 报告大于 500 kB 的代码块警告，未做性能验收或擅改阈值。花园必须使用单独引擎依赖才能保留严格读档语义，构建成功本身不能证明这个依赖存在。
- 三个 TS 卡带 canonical cart-logic-check 均退出 0（life / bug-garden / festival）。
- 恢复工具 3 项路径/符号链接/预检后并发冲突测试通过。实际 99 路径干净恢复、重复恢复、冲突拒绝通过。独立复查另验证全量预检无部分写入、--check 零写、字节篡改拒绝和重复恢复不改 mtime。复查另发现写前外部新建冲突文件可能误报成功，已加写阶段复核、排他创建竞争检查和最终逐文件校验；3项单测覆盖该竞态且不覆盖外部内容。
- 花园隔离准备已从实际 dependency bundle 跑过。另对校验后源文件可能变化的窗口修正为先缓存全部已验 bytes，再创建和写入新目录；不重新读取变化后的源文件。独立复查使用真实 Git bundle/fetch/worktree，并在源校验后修改源文件：修正版仍复制已验 SHA；只撤回缓存写入的唯一锚点后，同一探针真实变红。既有目标目录拒绝且未改内容。

## 明确失败与未完成

`node scripts/scoped-gate.mjs --run --base 40768c08be5477c0ad887f3771c7cad8110c9794` **退出 1**，停在 `inert-comp:game-b+game-c`。game-b 只有 buildTableBlueprint，不提供守卫要求的 buildBlueprint/default；game-c 没有 blueprint，被筛出；最终零覆盖。能力审计和红旗棘轮先行通过，但不代表全门禁通过。

独立复查在原样、tracked clean 的 `40768c08…` 克隆运行同一 inert 命令，复现退出 1；基线无本次两处选项。守卫/core/scoped-gate 与候选逐字相同。这只能证明该项基线失败与选项增量无起因关联，不能推导后续检查正常。根守卫未被修改或跳过。另行执行的后续诊断中 ESLint、依赖围栏（1608 modules / 5990 dependencies）、manifest-check 3项和整仓 TypeScript 均退出0；它们不把 scoped gate 改记成绿。

后续全库 Vitest 诊断退出1：输出796个文件通过、4个文件失败，9116项通过、4项失败、4项跳过，另有 worker onTaskUpdate 超时，不能当作一次完整成功回归。四个失败分别是 golden-shot/browser runtime 夹具、render-probe/browser runtime 夹具、旧 remediation-f1 的 traveler GLB 缺失、style-tokens 生图夹具 pending.json 缺失；涉及的代码不在本次白名单、相对40768c基线未修改。未把这四项称为已经独立复现的基线失败，也未为迁机改动共享测试或伪造夹具。

[CLAUDE.md](../../CLAUDE.md) 要求“全绿才推”，未规定 Draft 或基线红自动豁免。因此新增 GitHub 推送仍需用户明确允许带失败记录的 Draft 例外，或先由相应归属修复并完成独立复查。没有把“已整理源码”写成“已上传”。

草靶实际新入口 :21986 的旧录制脚本：五次投出依次 near30/screen0/far50/ground0/near30，结算110，重开清零后键盘再中far50；七项玩法断言全部执行，console warnings 空。脚本最终 **失败** 于录像总时长 <30 秒断言。本轮不以它作为合格连续录像，也不把整条脚本报通过。

后续全仓生产构建、docs-ref、context-budget均退出0；art-ledger退出2，为门禁明确允许的已有台账警告，详细警告仍保留，不视为无警告。后续诊断已结束，不能替代或抹去原 scoped gate 的退出1。

Windows GPU、实体触屏、统一街区往返、正式存档迁移和美术签收未验收。不沿用历史冻结候选的测试数量充作本次结果。
