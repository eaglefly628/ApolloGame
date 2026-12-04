# Game 628 P0 主角走跑交接

独立验收入口 <http://127.0.0.1:20919/>，构建 `G628-P0-LOCO-0078b906a8500ff9`。从正式 19074 外观候选的标题与编辑器进入原双街前街。空白浏览器确认得到暖金长发女性，实际键为 `street-player-performances-martial.v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1`。正式外观引擎基准为 `40768c08be5477c0ad887f3771c7cad8110c9794`。新宿主的统一构建仍由场景席整合并由 J 复跑。

## 接入统一宿主

1. 由捏脸接口交付玩家真实模型键和 GLTF descriptor。对验证后的 v2 主角，加载层调用 `addStreetClips(bytes)`，把 `avatar-motion.ts`、`street-motion.json` 和相同版本的 `site/appearance-preview/art/face-studio-20261120/street-motion.bin` 一起接通。二进制来自 `game628-backstreet-camera-20261127` 下同一路径，保留表演并新增原跑步候选的 Jog Forward。三档正式模型均实测映射了全部 66 个跑步轨道。
2. 使用 `character-presentation.ts` 的 `CharacterPresentation`。取正式街景 `characters` 中 `entity: player` 的既有 idle/walk、标定步速和表演条目。该适配器根据实际平面位移写 AnimState3D，并按实际位移给 walk/run 定播放倍率。保留现有运动、朝向、碰撞和模型选择。20908 的组装覆写把两处替换成了 traveler 和固定 walk，应从统一宿主的对应玩家分支撤换这两处。已核对本次冻结的正式宿主从 `characters` → `CharacterPresentation` → `AnimState3D` 选片，该基线的数据和引擎没有名为 `CharacterLocomotion3D` 的运行组件。
3. 场景载入后调用 `bindSprint(world, window)`。每 tick 在接受输入之前传入有效玩家移动指令状态 `sprint.update(moving)`，菜单、搭车、过场或禁走时传 false，销毁世界时调用 `dispose()`。本基线以 60 Hz 跑，walk 为 0.02 m/tick，run 为 0.04 m/tick。使用这一处速度写入，移除 20908 帧尾的旧 Shift 速度覆盖。
4. 在唯一适用的街景 Vite 构建加入 `locomotionBuild()`。它保留已使用的角色外观钩子，替换已有 F2 或走跑脚底钩子的同一段，避免叠加。它只进入正式角色键的 player 实例，复用走跑触地相位映射、F2 高度校正、FootTransition 起停和跑步保留腾空的穿地修正。项目依赖见 `feet.mjs` 的动画交接目录导入。引擎渲染锚点变动时会构建失败并指出具体位置。在正式屋内、坡道和不平接缝使用前核对实际地面高度。本次脚底以模型根平面为地面。
5. 这次的 `wire-preview.py` 只供 19074 隔离副本复建，宿主方按上面接线并保留自身代码和数据。目录内无对 20908 宿主的改动。男女共用的三个体型均核过骨架和双足，实际输入及渲染验收集中在指定金发女性。手臂体型避让另有独立候选。

## 验收证据和复跑

`node verify-rig.mjs <隔离外观源码目录>` 核对三档本地 GLTF。候选服务运行时，从本目录执行 `node verify.mjs` 和 `node summarize.mjs`。脚本用两份空白 Chrome 存档，每份都经标题确认默认造型，分别测修正开/关。通过 D 起步、D 转 A 反向、松键、W/S、左右 Shift 和走跑互切，确认保持同一真实玩家模型。浏览器采样无失败请求。

本轮候选平面样本最低鞋底约 0 mm，保留了约 53 mm 的跑步腾空。负对照最深约 −41 mm。随鞋转动变化的鞋底包围盒中心在距平面 6 mm 以内也有明显横向位移，90–125 ms 窗中测到最多约 488 mm。这个测量混合了转向、鞋滚动与真实滑移，尚未达到支撑触点锁定验收。输入和竖直接触通过独立复跑，横向滑步及统一构建实际屋内、后街和换街仍需复验。 [逐段统计](evidence/summary.json) · [浏览器数据](evidence/browser.json) · [角色骨架](evidence/rig.json) · [构建指纹](build-info.json) · [前街画面](evidence/candidate-front.png)

当前隔离副本的位置记在 `.preview-root`。复建时以原 19074 工作树副本的资产和已编译标题、工作台作输入，复制本目录前五项所列文件，运行 `python3 wire-preview.py <副本>`，在副本内执行 Vite build。资源复制和 Vite 输出均写自己的候选。构建后可用 `python3 fingerprint.py <副本>` 生成身份，随后在副本以 `GAME628_AVATAR_PORT=20919 python3 -B serve.py` 启动。
