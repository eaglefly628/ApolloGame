# Game 628 · 前街面包房复跑交接

2026-12-13。固定复跑对象为 21657 的 `G628-BAKERY-WINDOW-DISPLAY-0ab3a7f5edac6f57`，从 21618 冻结树 `G628-SHOP-GAP-df6f2fba773a3614` 恢复。此候选包含该版橱窗暖光、檐下暗部、墙棚接收树影、上层橱窗生活陈设、右栏花箱与前街货架调整。确切实体和索引见 [运行数据](overlay/blocks/town-block-02.json) 和 [文件清单](manifest.json)。

## 这次送审的内容

- 21657 的场景与资产索引、玩法入口和树影可见性挂接，以及验证整树指纹的复跑程序。两个运行时模块由冻结宿主现场生成。整树 SHA-256 为 `0ab3a7f5edac6f578125686260461e7cf272aae377691dfc008ff4c80e19a9f0`。
- 独立 TA 暖光 V2 的规则、配方和回执，构建 `G628-EAVE-WINDOW-3b294a35034c60a2`。它用于单变量对照，与 21657 的 PM 实测灯光参数各自固定。 [TA 原参数](ta/recipe.json)
- 23483 场景收件与 23484 真树投影的差分记录。23483 含后街双树、晴天云 R3 与 132 面灰泥。23484 的两个方向字段作用于所有使用此主光的露天画面。 [23483 场景增量](scene-delta.json) · [23484 光向差分](sun-direction.json)
- K 的独立雨棚 v2、黑板 v3 与 LOD0/1 原始哈希。21657 实际使用旧版键对应的调色雨棚和旧黑板。升级到 K 最终模型需要更换两个实体的活动引用，并按最终雨棚与墙面重做树影接收网格。23483 的后街双树、云 R3 和灰泥保留为独立候选。

运行 GLB 在 U 盘目录 `Game628-Bakery-Art-21657`，五件共 9,217,132 字节。它们的路径和 SHA-256 跟随 [清单](manifest.json)。此外需要已冻结的 21618 静态根。此 Git 分支可供代码审查和精确复跑，完整旧运行树及参考图由项目内部保管。

## Windows 复跑

将冻结 21618 目录与 U 盘美术目录复制到本机的任意位置。下例路径按机器替换，输出选择一个新目录。用 Python 3 的 Windows Launcher 执行。

```powershell
$handoff = "docs/design/game628/review/bakery-art-20261213"
py -3 "$handoff/replay.py" D:\Game628\Frozen21618 E:\Game628-Bakery-Art-21657 D:\Game628\Bakery21657
py -3 -m http.server 21657 --bind 127.0.0.1 --directory D:\Game628\Bakery21657
```

打开 [普通标题](http://127.0.0.1:21657/)，核对 [运行 ID](http://127.0.0.1:21657/build-info.json)。选角后从小屋经后街、中巷走到前街约 `x=59.9,z=2.2`，同一时刻、镜头和天气下比较二楼与棚面树影、暗檐、暖亮货架和深色后墙，再左右横移。Mac 上已从干净输出目录逐文件重放，合版全树与 21657 一致。Windows 命令含跨平台路径，实机验证仍待 Windows 完成。

独立回放 TA 暖光用 `py -3 "$handoff/ta/apply_delta.py" D:\Game628\Frozen21618 D:\Game628\BakeryWarmV2`。
