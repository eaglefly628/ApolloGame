# Game 628 TA 材质源码交接

此目录收录可复用的物体层 F 公共模块、小屋桌柜材质发生器和床卫浴的按材质名补丁。各项输入指纹见随附回执。联合实机 21992 是本地复核样本。当前的 F-OBJECT、STROKES、PIGMENT、RICH 合版继续使用各自所属的接线和参数。

## F 材质与 UI

`f/f-style.mjs` 和 `f/f-profiles.mjs` 是物体局部坐标的基础实现。合版器在场景主绘制前调用 `createStyle().sync(renderView, enabled, ShaderMaterial)`。后续已合入的居民 ID、地面和树木增量沿用联合版。按 [UI 规范](f/UI.md) 将 `createFTheme(STARTER_THEME)` 传给现有组件。可运行 `node --test f/contract-check.mjs` 验证基础分族与保护规则。

## 木桌、斗柜、床、卫浴

木桌与斗柜各用日照和普通两份 GLB。发生器保留原光照、原几何和原放置节点，读取已锁定的 `G628-AFTERNOON-5b24bee286a6b107`，要求 Python、NumPy、Pillow、SciPy。在可写的独立目录运行 `python3 home/make_honey_oak.py /path/to/afternoon/dist /path/to/new-preview`。脚本基于自身所在目录写生成资产索引及回执，重放前可复制本交接到新的临时目录。四个原始文件的相对路径和校验值见 [桌柜回执](home/honey-oak-receipt.json)。

床和卫浴的 [材质补丁](home/patch_suite.py) 以模型本地米制坐标、Y 向上和原材质名为输入，同样使用 NumPy、Pillow、SciPy。用 `python3 home/patch_suite.py bed source-bed.glb output-bed.glb` 或 `python3 home/patch_suite.py bath source-bath.glb output-bath.glb` 生成独立 GLB。现有 Suite 和 K 床可分别核对 [Suite 回执](home/suite-receipt.json) 与 [K 床回执](home/k-bed-receipt.json)。载入时更新对应流式资源字节数。

## 面包房

独立 21618 两灯与檐下暗部源件位于 [面包房 TA 目录](../bakery-art-20261213/ta/)。使用 `python3 apply_delta.py /path/to/frozen-21618 /path/to/new-preview`，脚本核对父构建与材质、灯位预像。配方与现有面包房美术交接 PR 里的 TA 文件相同。当前联合版的后续灯光、天空和树影由各所属增量衔接。

本交接依赖各席对应的父版资产。四组 replay 都可在独立目录执行。
