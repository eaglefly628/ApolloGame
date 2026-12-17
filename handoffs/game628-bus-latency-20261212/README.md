# Game628 · 下车提示延迟

[隔离试玩 22029](http://127.0.0.1:22029/) · `G628-BUS-CUE-7699460d4c14e5c6`。此差分以 [22028](http://127.0.0.1:22028/) `G628-BUS-AUDIO-5d567113abf14a55` 为输入。DM 可把 两文件叠包 解压到 22028 的独立副本。运行差分仅替换公交音频模块和构建身份。原有三个音频文件沿用 22028 的字节。[校验值与文件差分](intake.json)

旧版的慢样本在下车提交送达后约 1 毫秒内调用了 `play()`。当时媒体元素只到 `HAVE_METADATA`，之后约 2.56 秒才收到播放 Promise 确认。这将延迟定位在媒体播放请求之后。旧日志没有非静音采样，无法再细分读取、解码、媒体调度及回调排队的耗时。[22028 慢样本](../game628-bus-audio-20261212/verification.json) · [HTML 媒体就绪状态](https://html.spec.whatwg.org/multipage/media.html#dom-media-readystate)

22029 在标题的真实输入后预解码原到站提示，只在街景原有 `alight` 提交后安排一次缓冲播放。室内车厢循环、上车提示、车费、门动画和角色落脚仍走原路径。音频上下文未就绪或解码失败时，沿用原媒体播放路径。

测量以街景提交写入的时间为起点。AudioWorklet 从有效音量之后的声路取首个高于 0.0001 的样本，换算到浏览器音频输出时钟。这个数字是浏览器估算的输出时间，外接设备和扬声器的额外延迟另计。两次普通标题前台实走在公园下车分别为 **31.3 ms** 和 **23.3 ms**，同序号重复投递后仍各起播一次。[前台原始样本](foreground-observations.json) · [Web Audio 输出时钟](https://www.w3.org/TR/webaudio/#dom-audiocontext-getoutputtimestamp)

同源音频协议单测切到另一标签后，在原页已失焦时提交下车事件，首个有效采样的输出估算为 **29.9 ms**。同序号再送两次，仍只响一次。切回后再跑一组上下车，第二组下车为 **29.8 ms**，只响一次。Chrome 在切标签期间仍报告原页 `visible`。[音频协议单测数据](audio-only.json)

完整往返实走从标题进街区，东站上车，切到另一标签，在公园落地，切回后再搭车回东站。车费逐程扣除，余额 40 → 38 → 36。两笔真实下车分别为序号 2 和 4，各投递三次、各起播一次。公园下车时原页已失焦，提交到音频排程 **4.3 ms**，到 AudioWorklet 回传首个有效采样 **25.3 ms**，后者是音频图渲染的上界。当时 Chrome 输出时钟给出了早于下车提交的时间，测试已判该输出估算无效。前台返程下车的输出估算为 **30.0 ms**。完全隐藏、冻结及扬声器回录未覆盖。[完整往返原始证据](background-round-trip-observation.json)

源码重建使用 ApolloGame 仓库内的 esbuild 和同行交接中的封包哈希工具。将冻结 22028 静态目录设为 `base22028`。复跑使用独立目录，测试命令在服务器启动后另开终端运行。

```sh
python3 -B handoffs/game628-bus-latency-20261212/prepare.py "$base22028" "$new"
python3 -m http.server 22029 --bind 127.0.0.1 --directory "$new"
node handoffs/game628-bus-latency-20261212/verify.mjs
node handoffs/game628-bus-latency-20261212/verify.mjs --background --round-trip
node handoffs/game628-bus-latency-20261212/verify-audio-only.mjs
```
