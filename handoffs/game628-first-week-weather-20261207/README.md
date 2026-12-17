# Game628 首周天气

首周候选 `G628-FIRST-WEEK-WEATHER-38d2ebfa7f62f0b9` 使用既有镇内日次和分钟驱动晴天、风雨、雪与昼夜。小屋沿用室内布光。公交继续读取原班表与同一镇钟。此增量适用于冻结源 `G628-HOME-PLACEMENT-d8929a37e6d23a17`。

## 复建

需要发布席的冻结小屋宿主源码与该宿主的合法美术依赖，以及冻结引擎提交 `daa00abb25b9891f5e2afc83cdfc463ef3749e4a`。恢复检查 [源码指纹](intake.json)，给出独立源码树。工作目录应放在仓库的 `handoffs/` 下，以便冻结宿主的 Vite 配置引用仓库脚本。宿主还引用同层 `game628-backstreet-camera-20261127/sole-contact.ts`、`game628-cat-turn-20261121/apollo-two-bone.mjs`、`game628-player-foot-ik-v1/transition-candidate/` 和 `game628-player-run-20261126/run-ground.mjs`，由各负责席提供对应冻结版本。

```sh
npm ci
python3 handoffs/game628-first-week-weather-20261207/restore.py FROZEN_HOME_SOURCE handoffs/game628-weather-work
export TOWN_ENGINE_ROOT=/path/to/frozen-engine
node handoffs/game628-weather-work/check-types.mjs
npx vite build --config handoffs/game628-weather-work/vite.config.mjs
python3 handoffs/game628-weather-work/fingerprint.py
python3 -m http.server 20965 --bind 127.0.0.1 --directory handoffs/game628-weather-work/dist
```

普通入口在 [20965](http://127.0.0.1:20965/)。诊断入口用 `play.html?qa=1&weather=rain` 或 `weather=snow`。`verify-route.mjs` 实走小屋、次晨、后街和公交到公园。`verify-light.mjs` 验雷阵雨、正午、夜间与日末。测试需 Node、Playwright 和本机 Chrome。在复建目录创建 `evidence/` 后运行两个脚本。

旧双街 Windows 输入、SHA-256 和补齐来源见 [逐项清单](legacy-input-recovery.json) 与 [深圳天气交接](../game628-shenzhen-weather-cycle-20261201/README.md)。首周候选所用到的公园仍是公交终点与可走步道。
