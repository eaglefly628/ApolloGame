# Game 628 · 主线与运行资产交接

## 主线源码入口

主线的双街与角色工作台从 [已入库的正式入口说明](../../../../../handoffs/game628-unified-appearance-20261126/README.md) 重建。外置运行输入由该入口的 `runtime-inputs.json` 固定。清单共 83 项、100,930,378 字节，与使用同名文件或同一端口无关。请将项目内部的核准输入放在沿仓库相对路径存放的目录内，再运行：

```sh
python3 docs/design/game628/review/release-main-20261217/restore-runtime.py . --source /path/to/runtime-inputs
npm ci
d=handoffs/game628-unified-appearance-20261126
(
  cd "$d"
  for mode in production title editor; do
    ../../node_modules/.bin/vite build --mode "$mode" || exit
  done
  python3 fingerprint.py
  python3 serve.py
)
```

默认本机地址为 <http://127.0.0.1:18953/>，也可通过 `GAME628_AVATAR_PORT` 指定空闲端口。运行输入校验器从完整清单核验大小及 SHA-256，可用 `python3 docs/design/game628/review/release-main-20261217/restore-runtime.py .` 仅做回读。

## 现有候选的复跑边界

- 面包房 21657 的精确复跑、TA 暖光 V2、23483 场景及 23484 真树光向差分见[面包房交接](../bakery-art-20261213/README.md)。复跑需要冻结 21618 与五件 U 盘 GLB。
- [21665 加载复验](loading-performance/README.md)可从精确父树重放。这份优化的 18 项请求已消除，实际时延仍待进一步收敛。
- 12 月 17 日的 21992 `G628-F-WALK-be780fd7f52a73c3` 为本机联合候选。其 461 项静态运行输入的全清单指纹为 `7ea1f7f42b9d0a6fa99d2578e97e6355b501aaf195a9dd173db9cfbcc36f1ad4`。上一条 21657 的 U 盘增量用于面包房基线，跨机复跑 21992 需要相应线路的主线提交、可重放交件和另行签收的外置资源。
