# Game 628 视觉复验素材交接

以下来源是原工作区相对路径。发布席可据此向场景与小屋负责人收齐项目内部开发包，分发限项目成员跨机开发。其他分发范围需由素材负责人确认。

| 来源（相对仓库根） | 用途 | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| `handoffs/game628-my-home-v2-street-review-20261126/dist/art/home-window-light/window-branch.glb` | V2 屋檐上方枝叶 | 74452 | `6c5d567c509e66328bd7f00bd88b13e0d0b9898948ff4b38122d44335ce4995a` |
| `handoffs/game628-my-home-v2-street-review-20261126/dist/art/home-v5/left-bounce.png` | V2 路面叶光贴图 | 16679 | `d750449b89222fcb71c32e84fbc315fe1ee123c334cbd2c23bd46395b0af48ca` |
| `handoffs/game628-my-home-r4-integrated-20261126/dist/art/home-v5/window-light-r4/floor-oak-baked.svg` | R4 地板窗光 | 48823 | `2345f46949d0d3299ec35a7793a1cbb94cea5a244f4c460d398c9b6712b6dc56` |
| `handoffs/game628-my-home-r4-integrated-20261126/dist/art/home-v5/window-light-r4/baked-oak-workbench.glb` | R4 固定桌位 | 533612 | `4815f93e83dbd834556184e7a9eef86ed62d507cd922ce21f2ed8b05b039086b` |
| `handoffs/game628-my-home-r4-integrated-20261126/dist/art/home-v5/window-light-r4/window-reflected-light.svg` | R4 窗下斜光 | 1153 | `6829e74ddc671abc741ac7fe8daa3b59f0773ba6965c5b438fc1a03b44f07c6a` |

还需由场景席交付可启动的完整基线及其资源索引。

- 后街标题试玩源位于 `handoffs/game628-backstreet-camera-20261127/`。构建 `G628-1bcea57758dc4a59`，街景 JSON SHA-256 `f6941f9c1df5d2d609361e68b4c77875c8d35feb8bd81977006d84545beea1a3`。包括标题、角色确认、双街与中巷所依赖的原模型与贴图。
- 小屋签前 V2 静态基线位于 `handoffs/game628-my-home-v2-street-review-20261126/dist/`。R4 签后合版位于 `handoffs/game628-my-home-r4-integrated-20261126/dist/`，构建指纹 `ef004cd92750c3e8ce7ef5b795b3eefa87197dd36dd7c4f5b560188b8af40a31`。还依赖既有 K 家具、建筑模块、窗外图和运行时。
- Cycles 仍处于日景返修，来源 `handoffs/game628-my-home-cycles-bake-20261128/`，由小屋负责人保管烘焙源和贴图。其资产未进入 R4。
