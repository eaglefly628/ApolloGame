# Game628 梧桐街 · 钢琴与原声乐器

| 时段 | 曲目 | 编曲 |
| --- | --- | --- |
| 白天 | 《面包刚出炉》 | 88 BPM、四拍。钢琴短句带出旋律，尼龙吉他轻轻分解和弦，拨弦低音提琴托住步伐。 |
| 白天 | 《午后有树荫》 | 六八拍，每分钟 112 个八分音符。钢琴两个大拍之间错开和弦，低音提琴拨弦，大提琴隔几小节进来一次。 |
| 夜晚 | 《最后一盏店灯》 | 72 BPM、四拍。右手用较轻的触键，大提琴长音收在钢琴句末。 |
| 夜晚 | 《梧桐树上有月亮》 | 67 BPM、三拍。钢琴、尼龙吉他和大提琴作轻声对答，低音只在需要时落下。 |

旋律、和声和编曲为 Game628 原创。演奏由录制的单音采样编排。曲目均为 20 小节，试听 M4A 和无损循环 FLAC 在 `public/games/game628/audio/wutong-acoustic/`。本组作为昼夜配乐候选交付。

## 音源署名

- 三角钢琴使用 Alexander Holm 的 Salamander Grand Piano V3，Yamaha C5 采样。使用柔触键层，按近邻音高移调，重新编排和混音。[源库](https://github.com/sfzinstruments/SalamanderGrandPiano) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- 尼龙吉他使用 FreePats 的 Spanish Classical Guitar 单音采样。[源库](https://github.com/freepats/spanish-classical-guitar) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 弓奏大提琴声部和拨弦低音提琴使用 Versilian Studios 的 VSCO 2 Community Edition 单音采样。[源库](https://github.com/sgossner/VSCO-2-CE) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

从项目根目录执行 `python3 handoffs/game628-acoustic-music-20261128/render.py`。需要 NumPy、SciPy 与 macOS 的 afconvert。渲染器从固定的音源仓库版本取单音并缓存，随后直接读取 `score.json`，输出母带和试听文件。渲染时逐样本复核无损解码，并检查四条循环的首尾。

## 钢琴和弦连奏版

四首都增加了柔触键钢琴和弦。每小节的三个中声部写在 [harmony.json](harmony.json)，用转位缩短换和弦时的音程。相邻和弦共有的音保留延音，离开和弦的音提前收键。旋律、速度和其他乐器的句子沿用原谱。

从项目根目录运行 `python3 handoffs/game628-acoustic-music-20261128/render.py --connected-harmony`。文件名带 `-connected`，便于在同一曲目下对照两版。
