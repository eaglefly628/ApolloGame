# Game628 梧桐街有声版

[从标题进入游戏](http://127.0.0.1:19064/)。点「点击进入游戏」，确认角色后进入 A 前街。用 WASD 或方向键走动，按住 Shift 跑步。开场向左走到面包房，再向屏幕上方走几步。出现店主提示后按 E 交谈，继续按 E 推进，Esc 告辞。杂货铺在更左侧，猫咖在右侧。

- 按 4 听雨、5 回晴天、6 听雪，2 和 3 可切换傍晚及夜景。由中走廊去 B 后街可听到后街环境声与曲目。《屋檐下面》过走廊时继续播放，雨声切换到屋檐声。
- 街面音乐比初版降低约 11 dB，环境声降低约 13 dB，雨声降低约 17 dB。街面曲目的高区用较柔和的正弦音色，开口时两层背景声会再降低。
- 街景中按 Esc 打开菜单，再到「设置」调总音量。菜单降低背景层，继续游戏后接着原曲目播放。
- 从标题选「车道骑行」，到车店路边按 E 上车。踩踏、滑行、刹车和下车声由已有车道宿主的骑行状态触发。

## 接线

有声入口基于已打包的跑步／骑行版 `G628-29cb0ff8ae60a64f`。标题、捏脸、双街和车道都通过这个入口进入。声音读取 [原音频包](../../public/games/game628/audio/catalog.json)。音乐和动作音用现有合成端口，场景环境声由 WebAudioPort 循环播放。步声随主角实际移动距离触发。车道音效观察既有上车状态、速度和里程。声音播放在表现层。

面包房店主复用已有试点对话脚本，杂货铺和猫咖使用声音包中各自的字幕和音色。三人复用试点已实现的 `t2-interaction` 和引擎的 `t3-dialogue`。交互取玩家距离和朝向，字幕沿用 LayoutNode。推进或退出时切断上一句。首次按键或点击后启动声音。

食品店结账、小屋、公交、棋局和池塘钓鱼仍是独立原型或待接玩法，它们的声音已在音频包内。这版覆盖当前标题、街区对话、双街活动和标题可进入的骑行分支。

## 上游交接

本分支的 `street-entry.patch` 记录标题与街景宿主的音频差异。恢复发布席核准的上游源码和运行文件后，先运行 `prepare.py --assets street ride`。它会核对文件大小和 SHA-256，再派生本地标题与街景源码。完整文件身份见 [baseline-assets.json](baseline-assets.json)。全身工作台为可选，连同它一起安装时加上 `avatar`。主街的现有音乐和对白可单独通过[素材目录](../../docs/design/game628/audio.md)检查。

音频备选母带在素材目录下。街区目前按 `cues.json` 使用既有合成配乐，新增的钢琴连奏曲以可复用母带交接。面包房剧本来自交互试点，街区交互能力需要试点席的 `interaction.ts`。PR #8 中的试点入口源码与本机运行文件的交接范围以依赖索引为准。双街复建使用主线渲染器，11 月 26 日的足底注入针对旧 ModelPool；需要该动画验收项时由动画席提供与主线兼容的实现。车道仍读取基准包自己的构建。

## 复跑

从 ApolloGame 根目录运行，Windows 用 `py` 代替 `python3`。

```sh
npm ci
python3 handoffs/game628-street-audio-20261126/prepare.py --assets street ride
npx --no-install tsc --noEmit -p handoffs/game628-street-audio-20261126/tsconfig.json
npx --no-install vite build --config handoffs/game628-street-audio-20261126/vite.config.mjs --mode title
npx --no-install vite build --config handoffs/game628-street-audio-20261126/vite.config.mjs
npx --no-install vite build --config handoffs/game628-street-audio-20261126/vite.config.mjs --mode ride
python3 handoffs/game628-street-audio-20261126/serve.py
```

服务启动后另开终端复测。浏览器证据检查真实的 Web Audio 振荡器启动、对白截断、浏览器流式媒体播放、设置静音和脚步事件。

```sh
node handoffs/game628-street-audio-20261126/verify-audio.mjs
```
