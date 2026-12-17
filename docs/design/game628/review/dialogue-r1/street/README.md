# 前街对话移植与复验

来源为 Game628@UI 在 2026 年 12 月 12 日交给集成的 game628-street-dialogue-20261212 版本。当前目录保留对话增量、样式与两套验证脚本。对话面板展示姓名、短句和结束按钮。问候仅在反馈文字完全相同时清掉重复状态，其他任务提示保留。美术交付见 [R1 控件与状态](../SPEC.md)。

使用兼容的外置冻结宿主和未创建的输出目录。由 port-dialogue.py 导入 build.py 中的变换函数。不要直接运行历史整包构建入口。

```sh
python3 -B port-dialogue.py --parent "$PARENT" --output "$OUTPUT"
```

总策划在 12 月 17 日以 G628-RIDE-ROOM-ee9a1523f48daecc 复跑，生成 G628-STREET-DIALOGUE-002f5178772f7a34。增量中的 town-dialogue-2e6b002b7136.js 和 street-dialogue.css 与 UI 交付 544679d28fee2f75 逐字节一致。手册由宿主提供，整包号不同。两套浏览器脚本已做语法检查，本次没有重新验证居民的每条对白。尚未在联合候选中启用这套独立对话移植，禁止把旧宿主直接覆盖到新场景。
