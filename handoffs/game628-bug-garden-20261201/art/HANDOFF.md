# 小花园资源交接（本地候选）

这是专门的小花园静态资产，未获 Jun 美术签收。主机接线、两虫动作/玩法/存储与主机帧率由宿主另验；本目录不修改这些逻辑，也不替代正常玩法录像。

## 消费接口

- `index.json` 是标准 AssetIndex；运行时只注册其中本地 `/art/garden/` 模型。GLB 内嵌所有贴图，Model3D 原点采用 `scene.json` 的世界(303,0,19)。单位米、地面完成面Y=0；路径石面顶高0.008m、廊架铺石顶高0.012m、连续垫层顶高0.002m。
- `scene.json` 为 `{entities}`，仅静态模型、天空、雾与后期；`camera.json` 为 `{Camera3D}` 固定透视正常玩法机位；`light.json` 为 `{entities}`，sun/ambient稳定ID。16:9/21:9保持相同垂直尺度。
- `anchors.json` 提供spawn、两虫/真实花心/树皮点及推荐落脚；`collision.json` 提供原生Transform/Shape/Mass、62个显式category2/mask1静态盒与netOccluders。盒高来自真实几何，不把高架冠/屋顶误当从地到顶整堵墙。遮挡不能用模型包围盒自动替代。主干上半段收分后，原冻结XZ盒仍作为保守行走包围盒保留；并非声称它与缩后高处轮廓逐点相等，实际source-regions保留真实缩后范围。
- 入口南(+Z)1.8m，绿门固定打开，无门玩法。园外来路只用于画面承接，未声称接通正式街区。

## 制作与可编辑性

最终源为 `garden-editable-v5r3.blend`，保留每个制作部件及稳定名称；实际纹理已pack。`garden-export-v5r3.blend` 是按实际PBR材质合并后的导出源。生成脚本为 `build_garden.py`（种子6281202），数据生成是 `write_data.py`。最终指纹/字节/面数见 `FINAL-MANIFEST.json`。

源资产来自已获本线授权复用的K庭院砖墙/绿门/种植床/廊架与低密藤，以及小屋R4中的花、园艺台与凳。原始路径/字节/SHA逐项记录在 `source-provenance.json`；原件未改。运行时不依赖K目录。完整重新生成脚本仍依赖该记录中的只读原始文件；packed blend可直接继续编辑，不要求这些绝对路径仍存在。材质为自身PBR纹理及原造型，未搬室内窗斑/室内场景烘焙。自制草/土/树皮/石面纹理也已嵌入。

## 关键修复与证据口径

旧版叶子被错误按glTF索引连通域当成独立叶片：UV/硬法线分离后364个4–20tri碎片；对复制源几何按1µm位置焊接后，恢复64片、每片56tri的完整闭合叶。原始GLB没有改。`diagnose_leaf_islands.py` 与 `leaf-islands-before-after.log` 保留诊断，`check_leaf_library.py`/`leaf-library-final.json` 防止回退。叶片语义不能用未焊接的索引岛推断。绿色池按实际面引用材质筛选，不能根据未使用的材质槽判定。

树冠有曲折一级枝、错位二级枝、短三级枝和交替挂叶，地被为近地横展绿叶，未用原304tri团冠。旧树干斜截端面需取完整上向面包覆，不能只取最高8cm的局部顶点。冠体在原有数量内重排为前后左右四个交叠立体叶团；主树360叶、两外树各300叶未增加，source-regions及shape-profile记录实际范围。内部深/中绿、少量亮叶，缩小部分叶片。2m以上旧干收分，树皮纹理降对比；3.05m细侧干顶端有真实渐细枝接入冠体。甲虫低位细侧干、1.12m锚点和冻结62盒未动；高处冠体不能混入规则数据改高命中容差。

检查曾有两类假红，均保留过程报告：未link/update的Blender库对象matrix_world导致高度误报；mathutils单精度叉积抵消导致微小三角形退化误报。最终checker链接源对象、更新依赖图，并用Python double算面积；也直接重新导入最终GLB，不靠编辑源的绿报告替代最终字节。

## 复跑

在worktree根目录：

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --python handoffs/game628-bug-garden-20261201/art/build_garden.py
python3 handoffs/game628-bug-garden-20261201/art/write_data.py
/Applications/Blender.app/Contents/MacOS/Blender --background --python handoffs/game628-bug-garden-20261201/art/check_leaf_library.py
/Applications/Blender.app/Contents/MacOS/Blender --background --python handoffs/game628-bug-garden-20261201/art/check_final.py
npx vitest run --config handoffs/game628-bug-garden-20261201/art/vitest.config.mjs
npx tsc --noEmit -p handoffs/game628-bug-garden-20261201/art/tsconfig.json
node handoffs/game628-bug-garden-20261201/art/audit_garden.mjs ./garden-art-review-new --shape-only
```

过程审计8视图含两种正常画幅、花根/花心、树皮、整树侧面、廊架工具、入口角与后侧底面。经父级要求，最终四团树冠只重拍正常+整树侧面2图，保存在evidence/final-native；此前8图均属过程，不能冒充最终字节的完整8视图验收。所有视图使用项目真实ThreeRenderer和标准AssetManager；最终整机宽画幅/录像由宿主独立复查。静态画面统计不能代表动态游戏帧率。

网圈结果仅证明impact24时实际树皮三角面与28段环管的采样/Lipschitz净空，不证明网袋或整个挥网动画无接触。花心锚为实际中心几何采样，虫中心高于花心，不混为花瓣顶面。所有可见接口仍须正常机位自检与独立美术复查。

## 依据

- `${LOCAL_ART_SOURCE}` 与 `references/seam-check.md`：连接预声明、最终GLB重导入、接缝/背底面视觉检查、技术与美术验收分开。
- `${APOLLO_REPO}/.agents/skills/resource-manager/SKILL.md`：本地标准AssetIndex、运行时不直接依赖共享源、闭集Model3D消费。
- 项目 `docs/playbooks/3d.md`、`assets.md`、`art-pipeline.md`、`visual-scorecard.md`。
- `${APOLLO_REPO}/handoffs/game628-my-home-v5-local-bounce-20261202/GARDEN-ART-REFERENCE.md`：实际小屋方向与复用来源。其R4资产批准不等同于本花园批准。

## 终态范围

`FINAL-ART-FREEZE` 指本地候选资源停止改动以供宿主统一构建，不表示Jun已批准美术。父级已目击四团重排的正常/侧面、同意方向；最后仅将新增冠外续枝收回冠内，保留叶体/低位原干/规则锚点。最终模型565248三角面、42材质批，未为压低绘制数削空花境。51MB未压缩GLB的加载/显存与宿主动态性能仍应按实际统计披露，不称低端设备已达标。

制作环境是Blender5.2.3 LTS RC。离线日志保留Material.use_nodes将于Blender6移除的弃用提示；这不是原生浏览器运行告警，未来升级制作工具需另适配。未将该提示隐瞒为整个工具链零告警。
