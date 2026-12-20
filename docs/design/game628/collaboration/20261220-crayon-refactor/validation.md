# 本次任务包的验证记录

2026-12-20。本记录只验证工单与接口文档，不是三组美术制作或独立复查的完成回执。

- JSON 文件全部解析成功；两份 Draft 2020-12 Schema 通过 Ajv 8.17.1 严格编译，两个格式示例均有效且标记 `exampleOnly=true`。
- 负样例：替换资源缺 beforeSha256、锚点向量维度错误均被拒绝；绝对路径、盘符、反斜杠、空路径段、点与上级路径段均不匹配路径约束。
- 本地相对 Markdown 链接逐项存在性检查通过；任务板五个任务 ID 唯一、工单目标存在，均为 specified 且未虚构接单人。
- baseline.json 的 build ID 和 fingerprint 与已验运行包一致；ZIP 摘要沿用实际下载并核对同名 SHA 文件的结果。
- `node scripts/scoped-gate.mjs --run`：DOCS-ONLY，通过 docs-ref、context-budget 与 art-ledger 门。art-ledger 的历史 WARN 是 game-a／game-c 既有挂账，门禁允许退出码 2，本次没有新增台账或运行资源。
- Windows 执行时通过外部临时 preload 仅规范 scoped-gate／art-ledger 两个旧 CLI 的入口 URL 比较，使 main 真执行；没有修改仓库守卫或降低检查条件。

未执行：新资源 importer、门面模块替换、捏脸／小屋新美术、跨机新版本回归。它们属于本任务包后续工单，必须另出作者与独立复查证据。本次原有可玩服务及用户存档未更改。
