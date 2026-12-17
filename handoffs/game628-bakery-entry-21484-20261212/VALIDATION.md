# 面包房状态核证验收（2026-12-13）

冻结21484 `G628-AWNING-BOARD-e3ba2ffc00b978f9`保持原样。候选 `G628-BAKERY-ENTRY-2af4b61a480757b8`，[普通标题入口](http://127.0.0.1:22024/)。本轮只加只读`bakeryInteraction()`，没有改营业、范围、业务、钱物、存档、门面、UI、镜头或动画，没有提交/推送/合并/发布。

## 实测结论

原版与候选均从普通标题确认角色、小屋出门，经原路到面包房，进门、原实体货架打开价签、买一份、出店并继续行走通过。没有QA参数、改钟或位置setter；读状态定位、移动仍走原按键/碰撞。来源现实日期和镇内日次均保留各原存档值，本次两次记录为2026-12-12、第1日。

原版06:54在(60,1.83)范围外不进门；(60,1.07)范围内按E显示07:00开门并留街。07:01同门单次E进店。候选07:09单次E进店；到门已过07:00，候选未重复开店前负例，使用同规则的原版实测负对照，不另造时钟。

两次购买都为钱包40→37、背包全麦0→1、当次库存5→4、银行不变；账本各只有一条本次buy，原processed实际nonce成功，出店后仍一条。原版购买ID `buy:9b2688b7-1a25-47e7-b926-0a03f5e49a75`；候选 `buy:ed4518bb-9db6-4493-bab3-80b9d9a544b6`。首个有效购买点击会按原Bt刷新nonce，不能用打开面板时的旧nonce当最终交易号。候选出店08:08后实际走到x61.00。同一player/modelKey贯穿，各次0页面错误/资源请求错误/控制台警告。

[原版完整记录](evidence/baseline/report.json) · [候选完整记录](evidence/candidate/report.json) · [机器签收](ACCEPTANCE.json)。原生控件操作：E开价签，等待真正可用的购买按钮后鼠标点击，并等待原confirmed-buy/面板关闭；不把钱包内存先变或按键送出当保存提交完成。

## 历史问题与修正边界

UI旧失败只有06:53关门状态。后来点击的时间、busy和提交没录，不能唯一归因。其旧脚本描述07:05 QA与实拍06:53不符，以原镇钟为准；等保存状态minute到420不等于保存已空闲。UI较新normal-guilan-close已自己正常进门，本轮21484也单次E通过。没有证据要求扩大门圈或取消营业门，本轮不做这种修改。

静态复查确认1.18旧分支不可达；有效E提示与实际动作严格同一.74门圈，无朝向条件。busy拒收且不排队是原规则，诊断口使调用方可读当前门。原act/confirm返回true只代表处理过尝试，闭店通知不能算enter成功，须用place/room/location与事件确认。

第一次候选复验把Enter发到禁用的买键，原始记录留在[evidence/attempt-enter-on-disabled-buy](evidence/attempt-enter-on-disabled-buy/report.json)：saving=true、last为时钟保存、无buy click，钱包40。随后脚本使用等待原按钮enabled的鼠标点击和提交事件通过；不是修改业务来迎合测试。beforeBuy读取的通用saving会使原UI显示“购买中”，该文案不等于已下单，交UI区分。

## 独立复查与可消费差分

35项准确源码标记核对（另7组坐标算术是静态，不冒充实机）；7项实际发出的getter VM测试、1个唯一锚撤去structuredClone后钱包引用泄漏的真实AssertionError红灯。逐文件校验与精确重放证明原资产、world、业务、相机、动画不变，仅加getter及配套模块文件名。[独立审查](evidence/independent/READ-PORT-REVIEW.md)。复查人没有运行浏览器，普通入口由本席实测；没有做本轮无改动UI的组件/DOM审计，不说视觉过审。

[UI/DM接线合同](UI-DM-CONTRACT.md)给原输入、锚、状态、事件、交易回执及失败判断。最小4文件（含build-info）共1430134字节，见[increment/G628-BAKERY-ENTRY-2af4b61a480757b8/MANIFEST.json](increment/G628-BAKERY-ENTRY-2af4b61a480757b8/MANIFEST.json)。只叠到冻结父包的独立副本；不包含大美术包、不覆盖21484。

## 视觉阻塞与未验证项

**室内相机被建筑几何大面积挡住，人物/商品不可读，视觉购物验收不通过。** 见[原货架实拍](evidence/baseline/at-actual-shelf.png)、[价签实拍](evidence/baseline/actual-product-quote.png)。逻辑上到达原货架并买到商品，不能包装成肉眼选品已经可玩。该机位与站位已交接，本席未动门面/对话外观/镜头。

13:30边界仅核原代码，未等到该时段实演；没有新增已在店内客人的购买时间门。只测本Mac Chrome，没有实体触摸、Windows、启动稳定性或帧率验收。诊断口含交易历史，按需读取，不每帧轮询。
