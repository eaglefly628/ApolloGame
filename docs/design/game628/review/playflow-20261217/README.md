# Game 628 玩家流程与转身复验

本目录归 PM 与视觉总监，接续 visual-handoff-20261129。这里提供冻结候选的装配、外观预览修复和验收工具。当前主线可单独读取报告，重建还需要各席内部交接包。21992 的材质联调和正式试玩由各自负责人维护。

## 从内部交接包重建

在仓库根安装锁定依赖，使用 Python 3.12、Node、esbuild、Playwright 和 Chrome。下列命令从本目录执行。外部输入默认取仓库根的 handoffs，也可以把 G628_HANDOFFS 设为另一个已安装依赖的完整工作副本的 handoffs 绝对路径。请用可信的内部副本，装配器会执行其中的 Python 模块。不要用 python -O。

| 步骤 | 需另备的输入 | 验证输出 |
| --- | --- | --- |
| integrate.py | 以下 20261213 目录及居民冻结包 | G628-PLAYFLOW-REVIEW-5c421d0dcfa2daed |
| preview-fix.py | review63-art-ui 的 first-look.ts 和 conversation.json，原 esbuild | G628-AVATAR-READY-3be30e02c1ba8a00 |
| tap-lowfps.py | game628-tap-npc-fix-20261213/dist-r2 | G628-TAP-R3-ecfa1ea9d989e509 |

装配依赖均按 game628-名称-20261213 命名。需 bakery-art-match 的 G628-BAKERY-BREAKFAST-6d078c861e9a55b2、npc-cat-presence-21665 的 G628-NPC-CATS-7d6cfd13158bb487 及 increment.json、review63-art-ui 的增量与校验表、dialogue-art 的四张控件、arrival-ui-21665、task-dialogue-focus、home-yard-furnishing、bakery-room-camera、front-jitter-21665、loading-performance-21665 的装配依赖。为复现历史输入，paper.css 只取校验过的前 1254 个字符。居民包同样按原指纹固定。

已有 21694 冻结包时，可将其完整放在本目录 dist/G628-PLAYFLOW-REVIEW-5c421d0dcfa2daed 并从第二步开始。输出仅供历史回归对照，R3 的反点问题未通过。运行时素材、其他席源码、预览包及个人存档均不随此目录分发。

```sh
python3 -B integrate.py
python3 -B preview-fix.py
python3 -B tap-lowfps.py
node stride-check.mjs
python3 -m http.server 21695 --bind 127.0.0.1 --directory dist/G628-AVATAR-READY-3be30e02c1ba8a00
```

另开终端进入同一目录。外观检查覆盖男女各 8 条脸型与 16 条头发选择路径。续玩检查从标题经过问答、确认、小屋、手册、保存退出，比较再次进入时的角色标识。没有覆盖旧档跨日。

```sh
node avatar-repro.mjs 21695 m
node avatar-repro.mjs 21695 f
node route-review.mjs http://127.0.0.1:21695
```

## 左右反点

用动画席原版 R5 replay.mjs 作为本地采集依赖。turn.py 校验源码摘要，仅替换测试动作序列和临时证据目录。目标端口需另行启动 R6 冻结包。使用新的样本名以免覆盖数据。

```sh
python3 turn.py ../../../../../handoffs/game628-tap-step-r5-20261217/replay.mjs 23721 pm-r6
python3 report.py pm-r6
```

12 月 17 日独立复跑 G628-TAP-R6-70f81401b19e5dbc，普通标题到默认女主前街，采样中位约 45 fps。pivot 组先左后右，按 180 ms、松 30 ms，交替 10 次。记录到 9 个输入事件，松开后约 212 ms 进入 start，累计横移约 0.644 m，最终朝右。输入事件数不足以判断丢键原因。fast 组松手后位移为零。此轮不签连续转身。判定时要同时看最终朝向、松手后新起步、累计路径和承重脚，不能只看净位移或回放脚本退出码。
