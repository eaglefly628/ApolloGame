# 两个清晨 · 本地验收记录

版本 `20261201-r1`，构建 **G628-LIFE-883c7b3d15fee473**，独立基线 `9c504fb48`。入口 http://127.0.0.1:19071/ 。本机 macOS / Chrome 实测，未提交、推送、合并或发布。

| 项目 | 实测结果 | 证据 |
|---|---|---|
| 生活卡带真实装载 | cart-logic-check 退出0，合体Engine两tick | evidence/cart-check-final.log |
| 模块测试 | 3文件、43/43，通过，退出0 | evidence/tests-final.log |
| 独立业务与保存复查 | PASS，10项实证问题全部关闭，独立20项回归 | evidence/independent-review.json、life-regression.test.ts |
| 去重负控 | 精确锚点命中1，正常退出0、内存撤修退出1；源文件未变 | evidence/dedupe-negative-fixed.log及独立报告最新mutation引用 |
| TypeScript | 退出0 | evidence/tsc-final.log |
| 生产构建 | 退出0，保留大chunk警告 | evidence/build-final.log |
| 共享UI回归 | 66文件、595/595，退出0 | evidence/shared-ui-tests.log |
| 居民来源生成 | 30居民、18前史、70方向关系、35关系对、6覆盖，来源SHA校验通过 | generate-content.py --check、content.json |
| UI静态矩阵 | 36/36，0重叠/对比/皮肤解码问题；同源布局撤修转红 | evidence/ui-final、evidence/ui-layout-negative |
| 实际入口端到端 | 13项通过，浏览器异常0、资源请求失败0 | evidence/browser/report.json、verify-life.mjs |
| 真实服务字节 | 首页HTTP200、X-Game628-Build一致；所有编译输出逐文件SHA与build-info一致 | build-info.json |

实际入口通过鼠标/键盘完成进面包房、接班、首次确认老样子、去可见全麦架取货、装袋递交、领薪和重复核对；睡到下一镇内日再认出老周，第二班另发一次工资；架上购买从80扣到77并加入同一背包。刷新恢复不补发；测试古代当地价签显示4，往返不复制或丢失钱物；手表当地不可用给出原因，回现代可用；背包快捷吃掉一份。另验320px弹层与HUD不横溢、原生弹层阻止背景行走、宿主与LayoutNode全局ID无重复。

最终截图实际查看了街景/货架、第二晨记忆、购买回执与窄屏画面。UI矩阵只是确定性fixture，不替代真实玩法；独立review只签规则与保存边界，其记录的logic.ts/life-runtime.ts SHA与最终核心源码相符，真实3D宿主由本入口测试另验。

## 没有验证或没有接通的内容

- 正式街区版本、正式小屋摆放、正式古代世界、真实公交/银行场景均未合并。本次小屋杯子摆位与时代往返只签明示测试。
- 既有角色外观是临时借用，不签主策人物年龄/职业的最终美术；未用未过审奶茶美术。正式美术资产依赖仍来自既有site，源路径、字节和SHA在ASSET-DEPENDENCIES.json，未重新分发模型。
- 30居民前史与关系已装档，但首轮实际交互只做面包房两班；完整30人自主生活、修车传话/更正、庆祝/年度增龄/月租自动结算未验。
- Windows、真实移动设备、完整读屏验收、低端机性能、多窗口同时写同槽未验。主JS约2.75MB、gzip约1.15MB，构建有大chunk告警，不把功能通过当包体优化完成。
- 经济与时区是可调候选；不签最终收入/支出平衡。没有云存档、联网防作弊或真实货币。
