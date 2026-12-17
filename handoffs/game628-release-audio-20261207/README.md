# Game628 发布席收件 · 首周场景音频

> 20962 保留为慢加载对照。20963 等目标环境声开始播放后，再用 320 ms 淡出原环境层。

本包从发布席的 20936 首周合版 `G628-FIRST-WEEK-R2-160bed52aeedb9d1` 派生，音频候选为 `G628-RELEASE-AUDIO-d5840c450f807c6e`。保留两首已验银行与诊所母带的原字节。音频运行在标题宿主，共用一个街区分轨时钟。路线和门的信号来自实际场景。

[候选标题 20963](http://127.0.0.1:20963/) · [静态回退 20936](http://127.0.0.1:20936/) · [发布收件指纹](intake.json) · [16 项音频路径、字节、SHA-256、来源及范围](audio-assets.json) · [运行包署名](AUDIO-CREDITS.md)

## 场景绑定与缺省行为

20936 冻结地点表仍将 `town-bank`、`town-clinic` 标为 `unplaced-offstage`，`anchor.meter` 均为空。候选清单以 `null` 登记两个地点的 `serviceBindings`。本候选普通路线继续按小屋、街区、面包房、乘车和公园播放对应环境声，随身账户沿用当前场景音轨。街区任一分轨加载或解码失败时使用已审的晴天单件备用配乐。

实体门交件后，在现有宿主中按已提交动作发 `TownAudioMessage`。通过 `parent.postMessage({kind:'game628-town-audio',attempt,service},location.origin)` 投递给当前标题宿主。沿用 iframe 自己的 `entryAttempt`。标题校验同源、窗口、尝试标识及当前画面。通过一次逻辑访问共用一个唯一 `visit`，动作落地后再发音频通知。

| 实际动作完成点 | 事件内容 | 预期 |
| --- | --- | --- |
| 正常门已落到银行柜台的室内 | `{type:'service.enter',place:'town-bank',visit}` | 门声一次，《靠窗的柜台》起播。室外五轨淡出并继续走拍 |
| 正常门已落到诊所接待空间 | `{type:'service.enter',place:'town-clinic',visit}` | 门声一次，《候诊窗边》起播 |
| NPC 对话显示／关闭 | `{type:'service.dialogue',place,visit,open:true/false}` | 乘现有对白系数 0.43／恢复 |
| 玩家已回到原室外落脚点 | `{type:'service.exit',place,visit}` | 关门声一次，恢复户外环境与五轨当前拍点 |

两处使用相同映射契约和同一 [ServiceAudio 适配器](../game628-service-audio-20261206/service-audio.ts)。自动接入从正常门提交开始。合版完成后，从新候选真实标题分别走银行、诊所的正常门与值班 NPC，重复跨门各两次，并记录正式构建号。银行柜台沿用原余额，诊所核对轮班。此步骤等待场景席提交门位。

## 与 20960 的精确差异

| 项目 | 20960 · `G628-service-audio-65bfca5f5ccdbd` | 20963 · `G628-RELEASE-AUDIO-d5840c450f807c6e` |
| --- | --- | --- |
| 底包 | 12 月 1 日自适应街景和独立棋牌、钓鱼、公交，街区引擎 `9c504fb48c6dd5dd3103c589e66214a596398883` | 20936 首周合版，含 R4 同世界公交、蓝杯和生活玩法接线，冻结引擎 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a` |
| 真正走过的路线 | 标题选角到原街景。银行和诊所各两轮通过测试开关发送事件 | 正常标题选角、绿门、面包房、东站上车与公园下车。银行和诊所保持待绑定 |
| 音源和规则 | 两首原母带、同一个分轨调度、室内 0.50、对白 0.43 | 同两首原字节和音量规则。新增原住处／面包房／车厢／河边环境映射，沿用晴街环境与五轨，新增衔接 320 ms |
| 降级 | 上轮证明两处室内配乐可进出，五轨保持相位 | 普通路线继续使用已确认的街区声音。缺分轨走晴天母带，静态回退是 20936 |

[20960 原始证据](../game628-service-audio-20261206/verification.json)

## 包体和故障回退证据

20963 在 Mac Chrome 从普通标题选角，走小屋绿门、面包房正常进出、东站购票上车，到河边公园正常下车。五次环境切换都观察到两层重叠，135 个采样点无静音。街区五轨共用一次起播且没有停止。启明的车上问候使车厢环境声从常态 `0.1495` 压到 `0.064285`，对话结束回到 `0.1495`。两处服务地点的母带在这条路线中均未被请求。 [20963 正常路线证据](verification-route.json) · [20962 对照](route-playback.json)

TypeScript 检查和 Vite 生产构建通过。207 个静态文件逐项与构建 SHA-256 一致。16 项音频另经 HTTP 回读校验，银行和诊所各与 20960 的原文件逐字节匹配。 [HTTP 资产回执](assets-http.json)

20963 从普通标题走出绿门时拦截钢琴分轨请求，同时将街环境声加载延迟 1.1 秒。旧小屋声一直保留至街环境层实际开始播放，两层交叠期间没有采到静音。晴天备用母带以 `0.221` 循环，街环境层恢复至 `0.1495`。 [延迟加载与缺分轨复验](verification-fallback.json)

## 复建与复验

发布席可使用 24 项静态叠包，按收件指纹核对 SHA-256 后解压到 20936 的独立副本。包包含构建清单。原父版本静态文件中只有两个 HTML 入口被替换，其余是新打包代码、音频及署名。

从源码复建时在仓库根运行。第二个参数为新的输出目录。脚本校验 20936 冻结快照和 16 项音频，只把入口、打包代码和新音频叠到现有发布静态根。美术、地图、角色数据与存档格式沿用父版本。

```sh
git worktree add --detach "$engine" daa00abb25b9891f5e2afc83cdfc463ef3749e4a
python3 handoffs/game628-release-audio-20261207/prepare.py "$engine" "$out"
python3 -m http.server 20963 --bind 127.0.0.1 --directory "$out/dist"
```

在另一终端从仓库根执行。

```sh
node handoffs/game628-release-audio-20261207/verify.mjs
node handoffs/game628-release-audio-20261207/verify.mjs --missing-stem
python3 handoffs/game628-release-audio-20261207/verify-assets.py
```
