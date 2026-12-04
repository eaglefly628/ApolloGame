# Game628 · 自适应配乐与交互音效试听

[实时分轨试听](http://127.0.0.1:20950/audition.html)。点播放后切换状态。五条原声分轨同起点、同循环长度，在同一个音频时钟上连续运行。状态在下一拍生效，各轨用一拍渐变。切换和快速反复点击都会保留乐段位置。

| 状态 | 跑现场时可取的信号 | 编曲变化 |
| --- | --- | --- |
| 安静停留 | 停止移动一段时间 | 轻钢琴与连奏和弦，少量大提琴 |
| 轻快散步 | 真实位移进入漫游 | 吉他弱拍与拨弦低音加入 |
| 与街坊聊天 | 对话节点处于打开状态 | 保留和弦骨架，旋律、吉他和低音退下 |
| 专注等一等 | 棋局思考、钓鱼等待 | 节奏声部退后，大提琴延音，给落子和咬钩留空间 |

试音采用晴街的原创三音动机，84 BPM、四四拍、8 小节，每条声部 22.857 秒。试听页使用手动状态按钮，状态表见 [mix.json](mix.json)。真实游戏的心情和精力等数值仍需要玩法提供稳定信号，分轨正在独立监听候选试听。

[连续混音](../../public/games/game628/audio/adaptive-20261201/state-mix.m4a) 依次在 00:00、00:11.43、00:22.86 和 00:34.29 切换四种状态。[分轨与单件目录](../../public/games/game628/audio/adaptive-20261201/)

## 交互音效

12 类共 48 件，每类有四种轻微不同的起音、共鸣或尾音。确认声上行、返回声回落、失败声短促偏低。陶杯、纸牌、棋子、公交门和咬钩用不同的敲击、擦动与水滴音型。游戏候选按声音家族轮换，连续重复时不会抽到同一个版本。

[交互音效连听](../../public/games/game628/audio/adaptive-20261201/interaction-reel.m4a) · [合成配方源](effects-source.json) · [游戏事件映射](effect-map.json)

本机重制需要 NumPy、SciPy 和 afconvert，原声音色沿用梧桐街的单音采样和署名。自仓库根目录运行：

```sh
python3 handoffs/game628-adaptive-music-20261201/render.py
python3 -m http.server 20950 --bind 127.0.0.1 --directory public/games/game628/audio/adaptive-20261201
```

服务开启后用 `node handoffs/game628-adaptive-music-20261201/verify.mjs` 验证五轨同步和四次状态切换。

另有[交互音效候选](http://127.0.0.1:20951/)。它在上一轮联合候选的隔离副本中接入表内 10 个实际事件。纸物拾取、木门开启声音已做好单件，保留给对应的新动作。复建时将以下路径替换为上一轮各音频候选的根和新的输出目录：

```sh
d=handoffs/game628-adaptive-music-20261201
python3 "$d/prepare-variants.py" "$audio_candidates" "$interaction_candidate"
python3 handoffs/game628-unified-audio-playtest-20261201/serve.py "$interaction_candidate" --port 20951
node "$d/verify-variants.mjs"
```
