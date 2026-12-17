# 猫咖窗边晚班 · 独立候选

正常标题入口：http://127.0.0.1:22011/ 。WASD／方向键走路，Shift跑步；账户内保存并退出会回同页标题。新样本空槽明确从原06:50存档走原离线结算到16:50；原R4旧信封直接恢复原时钟、钱、库存和前史，不改正式开局。

从小屋绿门出门，经中巷到前街向右，猫咖窗前靠近米拉和瓦片。米拉16:30–20:45在场才能接班与验收。接下静观试班，保持不走动至少3镇分钟且12前景秒；移动、离开、失焦、隐藏或重登中断未完成观察，不处罚、不离线代劳。完成还不出钱，回米拉面前验收才一次结算。候选12元／动物照料2XP见cafe-config.json，未定版。

米拉亲见与动物适用经历引用同一次照料Fact ID。离开后再靠近，已有项目原生猫路线会响应保存的经历；这是限定路线候选，不是任意地形导航或实时四足IK。瓦片在真实人行面；完整猫咖室内、换水、闻手、抚摸、全职业循环尚未制作。

第一阶段已验收的人际链路／自行车版本保留在21998，源提交d07b63f6e32e7b1ec38f7f2a6771b2d1874d2050；本候选另分支codex/game628-catcafe-20261208，未推送、未合并、未发布。各origin独立；不会自动搬用户的真实浏览器档。

## 恢复开发

引擎基线daa00abb25b9891f5e2afc83cdfc463ef3749e4a，安装根package-lock指定依赖。将本目录放在handoffs/game628-catcafe-20261208，library适配器放library/game628-catcafe-slice，补齐同包public资产。运行时与原资产来源SHA在public/art/*provenance.json及cafe-assets.json，只限项目内部续作，不新增外部分发许可。

```sh
node handoffs/game628-catcafe-20261208/check-types.mjs
node_modules/.bin/vitest run --config handoffs/game628-catcafe-20261208/vitest.config.mjs
node_modules/.bin/vite-node --config handoffs/game628-catcafe-20261208/vite.config.mjs scripts/cart-logic-check.mjs game628-catcafe-slice logic.ts
python3 handoffs/game628-catcafe-20261208/stamp-build.py
node_modules/.bin/vite build --config handoffs/game628-catcafe-20261208/vite.config.mjs
node_modules/.bin/vite preview --config handoffs/game628-catcafe-20261208/vite.config.mjs --host 127.0.0.1 --port 22011 --strictPort
```

构建前将TOWN_ENGINE_ROOT环境变量设为该checkout绝对路径，或.local-engine-root填写它；不随源码提交个人路径。Windows尚未执行；本候选不冒称PC验收完成。
