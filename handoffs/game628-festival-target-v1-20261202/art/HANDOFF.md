# G628-FESTIVAL-TARGET-V1 本地资源与场景交接

本目录为本地候选数据，未获Jun/美术总监批准；资源仅复制到本模块，未修改共享资源库、宿主、game.ts或规则配置。

## 消费

`art/index.json` 与 `public/art/index.json` 相同，走标准 `parseAssetIndex` → `registerAssetIndex`；材质条目通过 `buildMaterialCatalog` 提供给ThreeRenderer。路径为本地 `/art/models/...`。5件主角模型key固定为 `festival/bow`、`festival/arrow`、`festival/target`、`festival/stage-low`、`festival/stage-high`。全部按K最终交接的原字节copy，scale1；版本/来源绝对路径/字节/SHA/局部挂点见manifest.json。原始模型及可编辑母件均仍归K线。

`scene.json` 为 `{entities}`，只含背景、固定发射支架和近/远台座；弓、箭、草靶与碰撞屏由host/core依据配置建立，不在静态背景中复制。近台原点(1.2,0,0)，顶.24；远台(4.5,0,0)，顶.48，均z0。场景不含Transform/Shape/Velocity/RigidBody3D，不产生新的sim权威。

固定节庆支架握点(-4.2,1,0)，与core配置一致，原生木底脚/立柱/后伸臂/水平夹环承托，不含人物。零角弓emit(-4.02,1.025,0)仅用于说明；实际仰角发射点必须使用core.read().launchPoint。箭tip=(0,0,.36)，对齐命中点时应以tip而非模型原点计算位姿。

camera.json为闭集 `{Camera3D}`：初始正交、yaw-.78/pitch.30，从-X/+Z看，让横向行程与面朝-X的草靶都可读；host负责随画幅调整orthoSize/注视点覆盖实际飞行边界。light.json为 `{entities}`，sun/ambient稳定ID，采用暖主光及柔和补光。相机与灯光是初值，尚未声称已完成主机正常/宽画幅视觉复查。

## 场景连接约定

- 主院完成面Y0，外层草地顶-.012，两层不共面；铺装与外缘厚差是有意结构。
- 两台都按K地面原点落Y0，不缩放；板缝及台下空腔是原件有意开口，高低台由core分别定义承托与碰撞。
- 固定支架立柱从底脚顶.07接到.99；短后臂与夹环在1.0附近受控搭接。水平夹环内半径.04224，握柄布套横截面半径约.041；支架位于发射点后方。当前为固定道具支架，未做物理夹紧/人物握持证明。
- 后墙/侧墙、廊架、园艺台和少量盆花只在背景区域，真实5件模型仍为主角。背景复用K/小屋原件，仅10个GLB共1,819,348B；没有复制旧完整花园。

## 弦与动作边界（已查现有能力）

当前基线 `src/engine/protocol/components/render.ts` 的Model3D只有modelKey/scale/tint，`src/renderer/three/models.ts`整体克隆模型，无标准节点隐藏或局部材质覆盖字段。未改GLB来删弦、未绕入three对象改节点。

最终弓的 `soft_decorative_ribbon` 静态直带保留。TA draw另画Line3D，因此本版应称节庆装饰拉线反馈，不能称真实弦变形；不得把双线错当绑定成功。五件成品均skins0/animations0，未提供人物专用握弓、拉开、松手和恢复动作。固定支架与人物握持验收分开。

## 草靶实际表面与TA

manifest.geometryScoring记录最终GLB实际POSITION/index+节点平移的射线证据：靶心(0,.72,.068)，中心盘半径.07；砖红环.11..19/z.064；外奶白环.23..32/z.062；连续草盘正面z.055、48边外接半径.38，内接半径约.379186。分数并非K模型提供；命中轮廓应排除支脚和绑带等外缘装饰，不能使用整个模型包围盒。实际规则/分值由core负责。

TA源仅只读核验：draw/ release/targetHit/miss坐标均需世界坐标，now以毫秒计。targetHit会短暂修改传入visualPose.rotZ，应指向独立表现实体组件；clear用于退出清理。TA效果不能决定命中/计分或写入sim。TA模块本目录未复制/修改，宿主负责按授权接入。

## 验证与复跑

art.test.ts 六项：标准索引/材质引用、10个本地文件与原件SHA原字节一致、五GLB真实命名挂点、原生Three.Raycaster对草靶真实三角面命中、低/高台实际顶面与scale1、支架对齐core及地表分离。测试不打开浏览器，不冒充主机视觉/玩法门禁。原生主机截图和玩法由父级独立复验。

```sh
python3 handoffs/game628-festival-target-v1-20261202/art/prepare_art.py
npx vitest run --config handoffs/game628-festival-target-v1-20261202/art/vitest.config.mjs
npx tsc --noEmit -p handoffs/game628-festival-target-v1-20261202/art/tsconfig.json
```

prepare_art.py只在本art/public-art范围生成数据与复制资源；检测到本地模型与源字节不同时会拒绝覆盖。再生仍需manifest中的K/小屋只读原件；运行时只需要本地索引与文件。最终文件指纹见FINGERPRINTS.json。

## 指南依据

- `${APOLLO_REPO}/.agents/skills/resource-manager/SKILL.md`：本地标准AssetIndex、资源闭集spec与来源追溯。本任务源不在共享assets/index.json中，按父级明确授权进行原字节本地复制，并未绕过共享vendor工具去改共享库。
- `${LOCAL_ART_SOURCE}` 及 `references/seam-check.md`：连接/开口预声明、实际几何而非metadata、静态技术校验与角色/用户视觉批准分开。
- 项目 `docs/playbooks/3d.md`、`docs/playbooks/assets.md`；组件实查 `src/engine/protocol/components/render.ts`，模型消费 `src/renderer/three/models.ts`。
