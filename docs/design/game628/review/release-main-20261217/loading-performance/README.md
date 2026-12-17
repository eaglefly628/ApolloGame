# Game 628 · 21665 启动预加载复验

冻结输入是 `G628-BAKERY-BREAKFAST-6d078c861e9a55b2`，整树 SHA-256 为 `6d078c861e9a55b2fc9e453d9877f9fe83c0b4d00b1775cd119a70e1cb12efd0`。从项目内部取得这一冻结根。生成一个独立的复验目录。

```sh
python3 apply.py /path/to/frozen-21665 /path/to/new-candidate
python3 serve.py /path/to/new-candidate 21667
```

候选 `G628-LOAD-PRUNE-f39e81583e3515c9` 将 18 项当前场景无引用的旧资源移出首进预加载。冻结父树、差分锚点、实体与资源索引均校验。Chrome 21665 级别对照的冷跑进屋前传输从 122.22 MB 降到 116.44 MB。前后各两次完整冷走通过，完整热走有超时，耗时改善未签收。

从仓库根安装依赖后，使用 `measure.mjs` 对正常标题、工作台、小屋、前后街及入面包店取证。基线和候选可通过 `G628_PERF_URL`、`G628_PERF_BUILD`、`G628_PERF_LABEL` 分别指定。候选路径和作用域仅限这份冻结父树，其他宿主需要单独重放数据引用核查。
