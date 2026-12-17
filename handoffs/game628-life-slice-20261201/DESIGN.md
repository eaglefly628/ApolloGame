# Game628 生活纵切界面

2026-12-01。只读LifeView，输出LayoutNode；规则、存档、交易、工资、时代切换由生活卡带与宿主负责。

## 分区与风格

顶部生活短栏展示现实日期、镇内日次/时刻、时代、随身零钱、保存状态；五个原生入口打开工作、背包、记事、钱包、测试。五入口必须有44px命中尺寸，窄屏允许信息自然换行，不能把整栏压缩缩放。短栏最大宽380px，交宿主放在场景顶部，避开既有左下E交互提示。

生活面板是普通Panel，不是Screen或第二层自造模态；由宿主独立life-dialog原生dialog挂载，不能与world-modal同时开。工作只投影speaker/dialogue/context/stage/notice/actions；背包逐件显示note与原始动作；记事区分人格慢变量与此刻精力心情；钱包区分随身零钱与银行，并展示原账本；测试页明确尚未正式时代互通。

沿主项目Game628暖纸、木色、砖红、橄榄方向（主树wiki/ui-design/game628.md与已实际查看的concept-board.png）。主题继承apolloBrocade，资源直接消费本候选既有ui-art/workshop-frame.svg与button-brick.svg；workshop-paper.svg也保留统一槽。均为此前shop/face候选本地SVG，不新增奶茶美术，不读街景3D源。原生矢量原型仍待人工美术评审。主题对Vite内联SVG的裸引号等做百分编码，避免既有safeUrl删除XML属性引用。

## 数据与动作

buildLifeHud(view)、buildLifePanel(view,tab)为纯投影。固定chrome仅life.open(tab)、life.close；其余来自view.actions或item.actions，不推导钱包存取、工作结算、居民知情或时代可用性。拒绝原因/存档状态照DTO显示。五页使用具名Button组合，未使用现有高度不足44的Tabs按钮。纯布局组bare，内容有不透明底，所有文字走语义令牌。

## 验收边界

已完成UI投影与独立fixture验证。UI fixture只审投影、布局与输入路由，不运行生活卡带、实际货架和保存；宿主负责真实生活流程、弹层互斥、背景阻塞、Esc和返焦点。

5/5 UI测试、局部TypeScript检查通过；36/36真实浏览器fixture通过：HUD/工作/背包/记事/钱包/测试 × 纸面/深色审计替身 × 320/390/1060。逐项报告均0重叠、0对比条目（含软警告）、0皮肤前提错误、0浏览器告警、0小于44px的控件、0图片/CSS贴皮解码失败。固定chrome按钮点击各准确产生一次life.open(work)或life.close。源三文件在矩阵构建前后SHA256一致。

最终证据：`evidence/ui-final/summary.json`，同目录有36组JSON和PNG。临时`audit.mjs`逐字采用本worktree官方tools/ui-audit.mjs浏览器内审计函数，另加页宽、触控尺寸、CSS解码与路由检查；官方命令也独立跑过work纸面320×568和wallet深底390×844，输出保留在临时目录canonical-*.log。最早evidence为修复前失败证据，v2为过程轮，最终只采用v3。

实际目击六张320纸面图、1060 HUD以及390暗底钱包图。320测试根留20px边距，实际UI宽300px、HUD高102px；工作面板583px、背包623px，长内容需由宿主原生dialog纵滚显示。窄屏标题与返回键改为上下排列，避免把「工作」拆成单字。所有列表正常流，不靠overflow-x:hidden裁掉页面。

首轮实测抓到普通Panel的maxWidth生成width:100%，再加木框两侧19px，产生38px横溢。最终bare限宽外壳与正常流内框组合消除溢出；对应同源撤修在内存将maxWidth加回木框，锚点必须命中一次，320工作例恢复338px页面宽并退出1。撤修不写源文件；证据在evidence/ui-layout-negative。

共享Button的focus-visible缺口需在真实宿主里核实（现有world-modal/prompt有外壳样式，新增life-dialog不自动继承）；不在本席自由CSS补共享控件。未签完整键盘/读屏验收。

## Modern Web Guidance

已检索compact status dashboard，完整读content-first-noise-reduction、form-factor-adaptation、html。全文位于临时mwg-guide-33436-1796095937216.md。

- 我将长记事和账本放进按需打开的面板，对应“show secondary content only when asked”。五入口与双时钟强制字段决定窄屏短栏102px，占568px高约18%，超过指南12%的建议；这是本合同展示字段和44px命中尺寸的取舍，不宣称完整符合其紧凑栏建议。
- 我按触控要求保留原生按钮“at least 44×44 on touch screens”，不缩放整屏。
- 我保留带可见名称的原生按钮并交宿主管理关闭与焦点，对应“use `<button>` for triggered actions”。

宿主最终已为life-dialog/HUD添加可见焦点样式并实测Esc/背景阻塞；完整读屏与真实触屏设备验收仍未签。真实业务入口验收另见VALIDATION.md，不能由fixture推导。
