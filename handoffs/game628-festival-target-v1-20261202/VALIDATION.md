# G628-FESTIVAL-TARGET-V1 · 终态实测

2026-12-02，本地独立构建。正常入口 http://127.0.0.1:21966/ ，不需要QA参数。底座 `3e6569c260eada56d3ec4ae9f3b96390c2503301`；运行来源指纹 `2fc2c6111ea3b37bd1dbf5917582cce9684a526e3d8529395466586be6f1394d`。源/服务入口、JS bundle、10个模型响应字节均已核对。见BUILD-INFO.json与evidence/runtime-identity.json。

## 已实测

| 范围 | 结果与证据 |
|---|---|
| 卡带规则 | 当前配置23/23，真实Engine运行；含231组角度/拉力飞行上界、盘/屏/地/板/梁、台下穿过、防重复、5发、重开、存取快照、trace与无排序告警。evidence/core-tests.log |
| 资产 | K五件成品原字节SHA全部匹配；十个模型共1,819,348B。实际GLB节点/三角面6项及art类型检查通过。art/FINGERPRINTS.json |
| 构建与类型 | 当前host/core/TA tsc exit0、canonical cart gate exit0、Vite build exit0。保留大chunk提示，未调阈值隐藏。evidence/host-tsc.log、cart-gate.log、build.log |
| UI | 共享组件485/485（62文件）；320/390/844/1200/1440宽×HUD/结算10/10。实际LayoutNode校验0issue；原工具浏览器算法量重叠/低对比/borderImage/重复id/横溢/小于44px按钮均0。evidence/ui/report.json |
| 普通入口 | 原鼠标事件五发：近30→屏0→远50→落地0→近30，总110；正常结算、重开0分5发，再用键盘蓄力命中第二局远靶50。evidence/browser/normal-full-video/report.json |
| 触控 | Chromium CDP原生touch，844×600取消/轻点不扣发、屏0/近30；390×844远50。不是直接调core action或设置分数，不冒称物理手机实测。evidence/browser/touch-*/report.json |
| 特效 | off/low/full正常输入均远靶50、位置相等，到期line/trail/burst归0；draw/release/targetHit/miss来自真正输入与结果。原始TA源码复制字节相同，独立表现World不回写sim。evidence/browser/fx-*/report.json |
| 独立复查 | 另一位复查人原生引擎/真实GLB测量、守卫精确撤修真红；新色带24组边界测量。普通入口实际具名按钮投一次近靶30/剩4，关特效保留，console[]。证据evidence/independent。其未手工玩完整5发或代签Jun美术。 |

六个普通/触控/档位浏览器case errors=[]、warnings=[]；完整重录normal同样为0。测试只读evidence API，输入是Playwright鼠标/键盘或CDP原生touch，未调用玩法action捷径。普通按钮路径另有独立真实UI复验。

## 连续视频

`festival-target-v1.mp4`，24.76秒，1600×900，SHA256 `f74f6ec820b3f52c09eaa3a04256d9f60af3c663f88d0d1b30aa730e21916a35`。源为同一普通入口完整viewport录制，从加载到5发结算、重开与第二局键盘命中，不剪切、不加速、不裁图。全量MP4解码exit0，无音轨，附WebVTT与动作文本说明。

首次录制工具底部裁切，扩大原生窗口后又出现右侧信箱区，均保留为过程而未当交付视频。最终在1600×900逻辑视口外补偿Chrome窗口高度后重录，实际UI完整入画；抽帧同时检查底边和右边没有此前灰条，再实看完整按钮/文字。字幕的时间由测试上下文墙钟与录制时长估算对齐，不称帧级精确。输入时间、真实落点和片段帧指纹见evidence/browser/normal-full-video和evidence/media。

## 接点与边界

K的grip/emit/tip/target-center是实际命名节点；固定握柄支架(-4.2,1,0)，仰角与emit偏移同源求发射点，箭显示原点从真实tip减回。模型scale1，低/高台顶.24/.48，评分按真实色带.07/.19/.32与保守盘缘.379186，露草归相邻外档。物理是固定竖直平面原生240Hz离散积分/接触；.02GU箭尖方盒，非整箭/全部装饰网格/CCD。中心面和台面终点约.01GU代理半宽间隙，外圈前表面深浅有额外小间隙，未称完全贴面。

首版使用固定支架，没有人物握持、拉放动作或真正弦变形；K静态装饰直带与TA拉线提示并存。弓/箭/草靶/高低台均为成品而非TA代理；背景少量原小屋/K资源，未复制旧花园。当前单局内存分数，未接正式城镇往返、物品经济或存档。这些是本候选范围，不能转写为正式游戏已上线。

没有触碰共享src、统一版本、正式资产库、原花园/钓鱼/小屋服务或存档。未提交、推送、合并或发布。源码包提供本玩法与运行GLB，K可编辑母件仍在其源目录；没有第二台机器/新安装依赖或实物设备验收声明。
