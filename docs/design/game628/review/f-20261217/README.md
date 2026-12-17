# 《小生活》联合审片与版本核对

日常协作用远端 codex/mainbranch。提交时记录父提交、启动入口、改动范围和依赖。各线从最新主线干净副本构建。已导出的游戏目录不会随 Git 更新。个人端口仅供专项试验。合入后由集成方用同一批输入重建，再统一验收。

## 12 月 17 日的可复现样本

[候选指纹](current.json) 和 [整包清单](files-be780fd7.json) 固定本轮 461 个文件。版本号为 G628-F-WALK-be780fd7f52a73c3。这个历史样本依赖场景线外置 F-TOWN 导出和动画线步态补丁。仅克隆 Git 无法生成该样本。不要把缺失文件静默替换成其他场次的导出。

在此目录使用 Python 3.11、Node 和项目的 Playwright 依赖。SCENE 指场景线 G628-F-TOWN-d437998b1e0ba813 的目录，里面有 build-info.json。WALK 指动画线 game628-f-walk-check-20261217 的 apply.py，同目录需要四个驱动模块。OUT 为尚不存在的新目录。联合版在 macOS 上验证过，其他系统的复制命令及换行需另验。

```sh
python3 rebuild.py "$SCENE" "$OUT" --walk "$WALK"
python3 baseline.py check "$OUT"
python3 -m http.server 21992 --bind 127.0.0.1 --directory "$OUT"
```

另开终端到此目录。

```sh
python3 baseline.py live 21992
node verify.mjs http://127.0.0.1:21992/
```

只审材质时可省略 --walk，得到 G628-F-RICH-8fcdcb165cac5187。它不会通过联合版本核对。重建按 object、strokes、pigment、rich 顺序执行，先去除屏幕叠层，再按物体表面、材质、颜色和受光处理。树保持原配方，天空不叠笔触。联合样本的普通标题进入、捏脸、小屋、后街、中巷、面包房内外已实走，17 项材质分类通过。动作、对白、天气和夜间仍需各自验收。

可用 [美术指导](../../wutong-art-direction.md) 与 [对话控件交付](../dialogue-r1/SPEC.md) 审稿。画面和交互均以真实加载的文件为准。

## 各线共用的联合版重建命令

从已同步的主线仓库根目录执行。INPUT 指内部物料根目录，下面保留 handoffs 相对路径。OUT 为尚不存在的目录。脚本只读取输入，通过校验后才生成 OUT。任一依赖缺失时停下并指出路径。重建与浏览器启动分开，避免覆盖其他会话正在使用的端口。

```sh
python3 docs/design/game628/review/f-20261217/joint.py "$INPUT" "$OUT"
python3 -m http.server 21992 --bind 127.0.0.1 --directory "$OUT"
```

已有服务时，在仓库根目录用以下命令核对实际输出。

```sh
python3 docs/design/game628/review/f-20261217/baseline.py live 21992
```

[输入锁定表](inputs.json) 对应下列项目内部输入。Git 不包含整套游戏资源。此命令已在本机用真实输入跑通，核对了最终 461 个文件。其他系统仍需验证动画脚本的复制方式。

- game628-home-navigation-20261217/atelier/dist 提供小屋、院子、动物垫和可玩的基础宿主。
- game628-f-scene-20261217/G628-F-TOWN-d437998b1e0ba813-overlay.zip 提供小屋、场景、TA、捏脸四线联合增量，按[场景重放](../f-scene-20261217/README.md)校验。
- game628-f-walk-check-20261217 提供 apply.py 和四个步态模块，也可以通过 --walk 指定与锁定表匹配的源码目录。

已有主线的常规入口和外置资源恢复办法见[发布交接](../release-main-20261217/README.md)。这个入口有独立构建号。日常联合审片以 461 个文件的结果为准，进入游戏前先对一次。新版本要另存输入清单、复跑和变更说明，保留旧样本用于对照。
