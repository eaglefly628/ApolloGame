# Game628 面包房入口与购买核证

冻结21484：`G628-AWNING-BOARD-e3ba2ffc00b978f9`，已从普通标题完成闭店负对照、营业单次E进门、原货架买一份、出店并恢复移动。诊断候选：[22024](http://127.0.0.1:22024/)，`G628-BAKERY-ENTRY-2af4b61a480757b8`，仅增加只读`window.bakeryInteraction()`。

[最终验收（2026-12-13）](VALIDATION.md) · [UI/DM可消费契约](UI-DM-CONTRACT.md) · [原版实机](evidence/baseline/report.json) · [独立源码核证](evidence/independent/AUDIT.md) · [只读接口复查](evidence/independent/READ-PORT-REVIEW.md) · [精确增量](increment.json)。候选同入口复验以VALIDATION.md为最终记录。

```sh
python3 handoffs/game628-bakery-entry-21484-20261212/serve.py
```

已有构建直接启动；源码重建需固定父版本、项目依赖及新的隔离输出，build.py拒绝覆盖既有stage或同构建目录。复验：`BAKERY_URL=http://127.0.0.1:22024/ BAKERY_CASE=candidate node handoffs/game628-bakery-entry-21484-20261212/verify.mjs`；使用新的隔离浏览器上下文，不清理或迁移用户档。

到店路线：标题确认角色→小屋出门→沿后街至中巷→前街面包房木立牌旁→走近门，在07:00后按E。进门后原货架(63.38,-39.76)按E查看全麦价签，买一份；原出口(60,-38.4)按E回前街。

当前室内相机被建筑遮挡，人物与商品不可读；这是视觉阻塞，不能把账本通过当成商店体验通过。本轮没有改门面、对话UI、相机、营业/范围、购买、钱包/背包或存档，也没有提交、推送、合并或发布。历史失败仅确认06:53闭店，后续点击原因不能唯一归因，详见契约。
