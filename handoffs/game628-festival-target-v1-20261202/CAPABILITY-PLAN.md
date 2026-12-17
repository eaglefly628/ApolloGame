# G628-FESTIVAL-TARGET-V1 · 能力接入判断

接受：这是横向固定竖直投掷平面的节庆草靶挑战，非人物战斗。使用既有 t1-accel-apply、t1-motion-apply、d1-overlap-detect、碰撞解算能力组合，物理位置只存在sim的Transform/Velocity/Acceleration与Shape中；3D模型是同一位置的映射。不会让render-only cannon、TA事件或预设录像决定命中。引擎无竖直3D sim碰撞自由度，因此本版明确为固定平面玩法，不宣称自由三维投射。

已查 CLAUDE、playbooks/3d、movement-pathfinding、base-lib、registry、geom2与实际能力源码。3D表现刚体仅用于表现，collision-resolve-3d锁baseY；本任务不需要新增3D物理。2D组合可表达本版，未判引擎缺口，不走新system扩共享面。以离散位移上界和最薄碰撞体宽度约束配置，并原生实测遮挡/命中/地面，不自写积分器或另做菜单判定。

局数、分数、当前拉力/朝向、单次结果和重开是卡带规则，使用默认开启features.tsCarts与meta.allowTs的canonical cartCapability契约，记录TS卡带债务；由cart-logic-check检查。输入只入队，世界写入在规则能力中；宿主只映射显示、资产、指针数据与TA事件。所有UI使用LayoutNode与house主题，结算从starter result组合。

K五件最终GLB经本地AssetIndex按原字节复制并核验SHA及grip/emit/tip/target-center。TA模块原始源码复制，draw/release/targetHit/miss仅消费实际玩法事件，off/low/full不影响规则快照。静态弓模型没有角色动画；首版使用节庆支架固定grip，不冒称已完成人物握持/弦变形。本轮以实际原型验证边界，并披露成品弓自带装饰直弦与TA拉弦的视觉关系。

隔离worktree底座3e6569c260eada56d3ec4ae9f3b96390c2503301。本候选不改共享src、统一版本、正式资源库，不提交/推送/发布。新入口与新存档命名，不读取原钓鱼/捕虫/生活存档；节庆分数为单局原型，无经济或伤害系统。

## 实际接入收口

采用240Hz，原生小box箭尖.02GU；盘厚.11、板厚.05，6个z0支撑梁截面，.03GU位移上界严格小于.05/2+.01。其他处不读取渲染骨骼/刚体反写物理。量化方向与grip/emit同时用于卡带发射点与渲染姿态。评分半径按最终三角面色带.07/.19/.32与保守草缘.379186，露草归外档。

UI使用house Brocade派生纸木色、现有ProgressBar/具名Button/Segmented和StarterResult。按源码实查，旧基座Slider的label仅视觉span，无法从闭集数据给range绑定名称；本版改用已有具名按钮组合，避免本轮改PUI共享层或手工修补生成DOM。投掷场指针捕获仅作用场地，取消/丢捕获不发射；标准原生dialog承载结算和焦点，非QA入口包含同一规则。当前是有明确TS卡带债务的规则组合，不宣称新增通用弹道/连续碰撞能力。
