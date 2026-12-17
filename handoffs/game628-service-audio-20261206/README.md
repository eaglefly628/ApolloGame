# Game628 首周联调 · 银行与诊所场景音频

本交接使用银行《靠窗的柜台》与诊所《候诊窗边》的原母带。两处沿用现有室内音量 0.50 和对白压低系数 0.43。进门时室外环境声退下，五条街区声部淡到静音并继续走拍。出门后恢复室外环境和当时的停留／走路配器。和声、循环与户外拍网沿用上一轮候选。

## 场景与发布接线

以 [service-cues.json](service-cues.json) 为地点和素材映射，以 [ServiceAudio](service-audio.ts) 为可直接消费的表现层适配器。宿主保留标题或同页共享的 CandidateAudio 实例，在完成真实交互后调用 `audio.serviceAudio.dispatch(action)`。给每次新入场分配本次访问内稳定的 `visit`，用于同一次进门、对白和出门。成功返回 true，重复或与当前访问不匹配的消息返回 false。

| 场景已完成的动作 | 音频事件 | 对应接线 |
| --- | --- | --- |
| 成功落在银行柜台所在室内 | `service.enter`，`place: 'town-bank'` | 弹门声，循环 bank.flac，街区五轨淡下 |
| 成功落在诊所接待空间 | `service.enter`，`place: 'town-clinic'` | 弹门声，循环 hospital.flac，街区五轨淡下 |
| 值班对白已打开／已关闭 | `service.dialogue`，`open: true / false` | 在原播放点把室内配乐压到 43%／恢复。UI 关闭、取消或对白自然结束都应发关闭事件 |
| 已回到原室外落脚点 | `service.exit`，地点与 visit 沿用入场值 | 关门声，恢复室外环境，从共享拍网恢复街区音乐 |
| 回标题、载档或丢弃宿主 | `audio.serviceAudio.reset()` | 清理室内音频状态 |

事件在宿主确认门切换后发送。候选交互提示、被锁的门、失败的传送和银行账本动作继续按原玩法处理。地图地点 ID 沿用[场景交接](../game628-town-resident-schedules-20261201/bank-and-clinic-scene.md)，银行与诊所分别绑定实际门和室内落脚点。音频变化不写游戏存档。

## 复验手顺

1. 从正常标题进入，记录街区五轨的同一起播时间。站在街边留几秒，让户外环境声开始播放。
2. 实体场景接好后走进银行，在柜台打开并关闭对白，再走回街上。核对银行母带循环，环境声随室外／室内切换。对白前、开启、关闭的音量在总音量 65% 时应分别为 0.325、0.13975、0.325。
3. 用同样的手顺走诊所，听《候诊窗边》，然后快速连续复走银行和诊所一次。确认每次出门恢复街区音乐，五轨起播仍只有一组。核对每个通过的门只响一次；错门、重复回调和过期对白回调不改变声音。
4. 在首周合版复验时加走柜台原账本和诊所轮班问候。报告实际门坐标、出门落脚、对话来源、构建号和 Mac／Windows 实测范围。

[本机独立候选](http://127.0.0.1:20960/) `G628-service-audio-65bfca5f5ccdbd` 已用 Mac Chrome 从标题选角进入真实街景。QA 脚本启用测试开关后交替触发银行和诊所各两次进出。两首母带均开始循环，对白开关前后音量为 0.325 → 0.13975 → 0.325。每次出门恢复环境声，街区五轨共用一次起播且没有停止。日志记录 4 次开门与 4 次关门。[浏览器复验证据](verification.json)

测试开关由 `verify.mjs` 自动启用。实体门、柜台和诊所对白由合版绑定后按上面的实走手顺复验。

从仓库根目录重建。输入为已经构建的自适应候选 `G628-unified-audio-223e4edfd6dbb3` 和街景引擎的隔离检出 `9c504fb48c6dd5dd3103c589e66214a596398883`。输出使用新的目录。只重编标题和街景，保留原棋牌、钓鱼和公交构建。

```sh
d=handoffs/game628-service-audio-20261206
git worktree add --detach "$street_engine" 9c504fb48c6dd5dd3103c589e66214a596398883
python3 "$d/prepare.py" "$built_adaptive_candidate" "$street_engine" "$service_candidate"
python3 handoffs/game628-unified-audio-playtest-20261201/serve.py "$service_candidate" --port 20960
```

保留服务运行，在另一个终端从仓库根目录启动复验。

```sh
node handoffs/game628-service-audio-20261206/verify.mjs
```
