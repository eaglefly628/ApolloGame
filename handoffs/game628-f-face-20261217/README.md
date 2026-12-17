# 梧桐街 F 版人物与角色画册重放

本目录为捏脸组在 12 月 17 日交付的角色几何、材质和画册。原型构建为 `G628-F-AVATAR-0909860199d7fc78`。实际合版由场景组组装。此处的着色只读模型局部坐标，场景继续使用当前对象材质线。旧全屏诊断只用于比对历史父版。

新版通过常规入口核对了暖金长发女性和戴眼镜的圆润男性。两套都从编辑器确认，到小屋、前后街和面包房，再保存退出、刷新并恢复。三体型、十二头型、四种眼色沿用现有外观 ID 和 `game628.appearance.v1`。

## 重建

用 Python 3.12 或以上安装本目录的 requirements.txt，另需 Node 22。完整运行还需项目内部授权的静态场景。输入使用父版 `G628-WAX-F-7d8ce9212d7d` 的素材和着色回调，或使用具有同一角色输入和回调的场景组装树。外观文件、共享输入及回调哈希见 inputs.json。采用当前对象材质版作为项目入口时，请在组装过程中的人物步骤调用 transform，保留场景组后续的材质调色步骤。

从仓库根目录执行，变量指向已有父版和新的输出目录：

```sh
d=handoffs/game628-f-face-20261217
python3 -m pip install -r "$d/requirements.txt"
python3 -B "$d/build.py" --source "$GAME628_FACE_PARENT" --overlay "$GAME628_FACE_OVERLAY"
```

增量包含 36 份 glTF 更新、共享人物几何缓冲、两个实际入口的角色着色回调、画册数据及可生成的纸张与图标。可用 Python 导入 build.transform(path)，然后由场景组装器写入新树和重算构建指纹。重复在已覆盖的输入上执行会因输入哈希不符而停止。普通标题由输入站点提供。素材锁内的原始角色和动画数据及完整场景均通过授权的内部制品恢复，资产字节与路径以输入锁为准。Git 内的生成器会生成所需小资产。

## 验证

```sh
python3 -B "$d/geometry-check.py" --source "$GAME628_FACE_PARENT" --output "$GAME628_FACE_OVERLAY"
python3 -B "$d/verify-replay.py" --source "$GAME628_FACE_PARENT"
node "$d/verify.mjs" http://127.0.0.1:23491 A
node "$d/verify.mjs" http://127.0.0.1:23491 B
node "$d/verify.mjs" http://127.0.0.1:23491 mobile
```

浏览器脚本需要本机 Chrome 和已准备好的候选。几何检查核对原动画与骨架、12 个头型、四种虹膜配色及三体型。重放检查需要的是产生 receipt.json 的精确父版。若其他席同步修改了同一着色回调，退回组装阶段合并该回调后重新验收。逐套发型帽子组合和目标机性能尚未全量验收。
