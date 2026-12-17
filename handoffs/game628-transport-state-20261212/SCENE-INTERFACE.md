# 给镜头线的最小出行接线

冻结祖先21446：G628-TOWN-LIGHT-CUFF-175e83452d6c1f3b。统一版原公交已接，车店维修面板里的bike-road是短班判定，不能据此拉高为骑车镜头。旧20869是独立可骑小样，角色与街区尺度属于旧入口，也不能当统一宿主已骑行。

## 权威状态与入口

| 状态 | 唯一所有者 | 玩家入口与结束 |
|---|---|---|
| 步行／跑步 | 同一player的Transform、Velocity、Controllable与现有输入、sprint | 普通标题确认角色→小屋原门→街道WASD，Shift仍原功能 |
| 公交上车／在车／下车 | 统一host闭包crossing(kind board/alight)、aboard(目的Stop)；Morning.board负责一次车费 | 东站约x115,z3.32靠站牌，E／等下一班；门开时前往河边公园；到目标站原门开后自动走出。公园站约x295,z19.13可回程 |
| 骑行（新隔离接线） | 旧Bicycle实例mounted/heading/speed/distance；同player由原生t2-steering写Velocity | 店外x100.6,z2.2的独立可骑车；距≤1.2GU按E／骑上自行车；W踩踏、A/D转向、S刹车、Q低速掉头；E刹停后两侧找安全点下车 |

不新增或替换玩家实体，不更换已确认modelKey。公交依旧对原player挂/摘Transform3D贴附车辆；自行车对原player挂/摘Steering与Relation(target)，相同2D Transform继续运动。旧native碰撞/边界有效；当前统一街道没有CrowdAvoidance能力，不能声称新增骑行已经有人群避让。

## 镜头消费

隔离包提供只读 `window.transportState()`：

```ts
{
  owner: 'game628-unified-host', entityId: 'player', modelKey,
  mode: 'walking' | 'cycling' | 'boarding' | 'bus' | 'alighting',
  blocked, bicycle: { mounted, x, y, heading, speed, distance, result, poseErrors },
  bus: { aboard, crossing, trip },
  events: [{ id, tick, from, to, entityId, modelKey }]
}
```

优先级crossing→aboard→Bicycle.mounted→walking。公交三个变量直接来自原闭包；不从速度猜乘车、不用修车UI推骑行。walking涵盖原步行与Shift跑步，速度仍可从原townSlice读。事件是当前页面生命周期内的状态边沿，不是存档事实或经济凭据；镜头可在原渲染更新阶段读mode并按tick/id去重。真实上下车的原busEvents(board-start/board/alight-start/alight)仍在townSlice.events。

最小源码接入见source/transport.ts：注册本地AssetIndex、加载原车；start前装原生steering系统并bindBicycle；既有每tick输入交给commands；原CharacterPresentation更新后afterFrame；世界原有提示槽增bicycle/bicycle-turn；原KeyE handler首段交key；页面退出dispose。UI仍原LayoutNode工厂，没有新面板或canvas布局。

姿态顺序：原动画/足底处理→原袖口profile→旧ride-pose→原post/gl→restoreRide→restoreArm。数学负控已证明反序会破坏握把。仅用原资源与既有solver，不改动画文件、角色skin或相机参数。build.py对被冻结bundle的14个唯一锚做演示接线并保留paired physics依赖；PM合入源码应消费这些接口，不拿minified变量名当长期API。

## 互斥与边界

- 骑行时世界提示只给刹停下车／低速掉头，原公交board函数也有mounted守卫；不能一人同时骑车和坐车。
- 模态、背包、地图、对话、保存中、真实公交过渡／在车、隐藏页面拒绝上车；已骑行的Steering和Velocity清零，不受菜单期间W驱动。
- 原车保留静态几何探测、转弯净空与两侧安全下车；空间不足返回turn-blocked/exit-blocked，不强挪角色。
- 本增量不加车价／租金／所有权、工资／经验或存档结构；车辆位置和mounted不持久化，车辆每次载入按静态车店初始位置生成；player原宿主位置保存规则沿用。不能冒称正式载具存档完成。
- E在车旁优先当前骑行操作；若把车停在站牌旁，可走离车1.2GU后按E或直接点击站牌的前往按钮乘车。

注意车上跟随坐标：原townSlice.x/z仍是停在站台的2D地面Transform；原host渲染回调已有attachedPosition??player坐标选择。镜头接入时保留这个选择，乘车读同player的Transform3D，不能用仍在站台的2D坐标替代。near只表示靠站牌，不代表已经乘车；源码中原车门取景也看near，后续取景策略由PM按这里的实际mode裁决。

自动保存门禁：saving单独作为软门，已接受的骑行操作在保存完成后消费一次；等待期间仍停车。弹窗、背包、真实公交、候车、室内或隐藏页面是硬门，会取消待执行操作。原公交/修车/经济动作的保存门禁不改。Wt仅对闭集transport-bicycle显式动作提前交adapter，随后仍走固定tick，不在UI回调直接上车。

生命周期输入：visibilitychange切到隐藏、window blur与dispose都立即取消待执行队列，不依赖隐藏时仍有RAF/tick；dispose移除同一函数引用的监听。

## 本构建普通镜头已观察的阻塞

35c942d20accf94c的ride-mounted.png里主角与车清楚可见；公交处在前景时，ride-forward、ride-u-turn、ride-turn-brake与ride-dismounted有主角被车体遮挡，844×390图也出现。此时权威mode仍为cycling/walking，不能因画面里有公交便判定在车上。本席遵守不改镜头/动画资源，视觉镜头未签收，交镜头线消费真实mode及attached坐标再处理遮挡。DOM边界量取与PNG不是同一模拟帧；保存忙时原提示会隐藏，横屏PNG不代表按钮一直可见。完整原始图/树/实测矩形保留在evidence/candidate。
