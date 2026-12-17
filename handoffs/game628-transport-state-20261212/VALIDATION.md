# 同主角出行候选验收（2026-12-12）

候选 `G628-TRANSPORT-R1-35c942d20accf94c`，入口 http://127.0.0.1:22022/ 。冻结21446 `G628-TOWN-LIGHT-CUFF-175e83452d6c1f3b`未改。仅本线隔离交接，没有提交、推送、合并、发布或修改镜头/动画资源。

## 原版核证

普通标题→确认角色→小屋出门→车店E，实际出现检修记录/临时轮轴示意架和短程试车；没有街道骑行。旧20869是独立骑行候选，不能当21446已接通。原版同一player实际在东站上公交、河边公园下车，钱包40→38→38，确认modelKey不变。见[evidence/baseline/report.json](evidence/baseline/report.json)。

## 本候选实测

普通入口同路线：触摸上车→W实际移动超过4GU→S停车/Q在道中安全掉头→转弯/刹车→打开背包仍按W不位移→E安全下车→844×390横屏原生Enter重上车/Space下车→步行东站候车→开门按“前往河边公园”上公交→公园下车。事件序列：walking → cycling → walking → cycling → walking → boarding → bus → alighting → walking。所有阶段同一player与modelKey。公交只扣原车费一次，余额仍40→38→38。触摸上车尝试次数1；完整输入事件和原始状态见[evidence/candidate/report.json](evidence/candidate/report.json)。无QA参数或业务状态setter；沿实际游戏按钮/键盘走路，长横向路段使用原Shift跑步，读状态只用于测量。

16项原生引擎测试、5项定点撤修红灯、源级TS检查0 issue；当前0110模型/原袖口层顺序48样本恢复误差0，正确顺序手部误差≤.003537GU，错误顺序负控.055835GU。独立检查不替代浏览器，见[evidence/independent/REVIEW.json](evidence/independent/REVIEW.json)。

从本次实际页面读出的LayoutNode全树校验0 issue；原DOM审计保留原报告，town-stage画布与HUD覆盖为明确预期，其余控件重叠、低对比、破损边框为0。新按钮实际尺寸/边界和844×390下互不相叠由浏览器断言核实。见[evidence/candidate/layout-validation.json](evidence/candidate/layout-validation.json)。

## 已知未做与失败记录

原检修面板Esc未关闭，实际“返回场景”可关闭；未越权改冻结包。旧d49在自动保存中按Q掉头被丢弃，保留evidence/attempt-save-busy-q；本版分离saving软门，动作留到保存后只消费一次，模态等硬门仍清队列并停车，独立补测覆盖。第一次触摸上车未改变状态的原因未证实，原记录在evidence/attempt-touch-no-mode；后续有完整真实touch/click上车事件。一次冷启动卡在角色入口并显示加载失败，在evidence/attempt-face-timeout，不能冒称启动稳定性或性能通过。靠路缘掉头返回turn-blocked是净空拒绝，保留attempt-turn-near-curb；改在道中停车后同一Q操作通过。一次长路段仍在移动却到120秒脚本上限，保留attempt-route-wall-deadline，后续用原Shift跑步与300秒上限；未改移动能力。入口已经恢复却还等不存在重试按钮的脚本竞态，保留attempt-entry-recovered-before-retry并修正当前状态检查。候车后不再按上车按钮的错误脚本在attempt-wait-without-boarding保留；另一轮实际完整乘车却因等上车提示采样过迟超时，保留attempt-trip-completed-before-affordance-wait。本轮在门开时按真实按钮，并从权威mode收集整个乘车状态。调试阶段审计误把画布/HUD层叠当控件冲突，保留evidence/debug原报告，检查范围修正为明确预期层叠，未删原问题记录。

骑行与停车位置不入档；无当前街区ORCA避人，无公交专用坐姿；保留原2D碰撞/净空探测，无新载具物理。只测本Mac Chrome，未测Windows、Safari、实体触摸设备或性能帧率。原镜头中公交处在前景会遮挡骑行/步行主角（原始forward、u-turn、dismounted、横屏图可见），镜头视觉未签收；本席不越界修改镜头。新按钮矩形/审计与PNG并非同一模拟帧，保存期间原提示会隐藏，横屏PNG不等于按钮持续可见。

## 交接

状态/权威所有者/镜头坐标注意项见[SCENE-INTERFACE.md](SCENE-INTERFACE.md)。精确7文件约2.03MB增量位于`increment/G628-TRANSPORT-R1-35c942d20accf94c/`，MANIFEST列字节/哈希/来源；仅叠加到冻结父包的独立副本，绝不覆盖21446。原美术包另需现有父版本，未新增分发许可。源码接线由build.py唯一锚演示，长期接入应使用source/transport.ts接口，不依赖minified变量名。
