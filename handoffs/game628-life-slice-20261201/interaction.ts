import {defineCapability} from '@engine/core/define-capability.js';
import {SystemPhase, type Component, type IWorld} from '@engine/core/types.js';
import type {Transform, FaceDir, Velocity, InputQueue, State, Visibility} from '@engine/protocol/components.js';
import type {DialogueScript, DialogueAdvance, DialogueChoose} from '@skills/tier3/dialogue.js';
import {findDebugTrace, appendTrace} from '@skills/debug-trace.js';

export interface InteractionAgent extends Component {
  readonly type: 'InteractionAgent';
  playerId: string;
  radius: number;
  minDot: number;
  candidate: string;
  target: string;
  held: boolean;
  sequence: number;
  event: string;
  receiver?: string;
  inactive?: string;
}

export interface InteractionTarget extends Component {
  readonly type: 'InteractionTarget';
  enabled: boolean;
  priority: number;
  dialogueEntity: string;
  entry: string;
  inactive: string;
  radius?: number;
  exitRadius?: number;
  minDot?: number;
  walls?: readonly [number, number, number, number][];
}

function receiver(world: IWorld, id: string) {
  const config = world.getComponent<InteractionTarget>(id, 'InteractionTarget');
  const position = world.getComponent<Transform>(id, 'Transform');
  const visible = world.getComponent<Visibility>(id, 'Visibility');
  if (!config?.enabled || !position || visible?.visible === false ||
      !Number.isFinite(config.priority) || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return;
  const script = world.getComponent<DialogueScript>(config.dialogueEntity, 'DialogueScript');
  const state = world.getComponent<State>(config.dialogueEntity, 'State');
  if (!script || !state || script.fsmId !== state.fsmId || !Object.hasOwn(script.nodes, config.entry) ||
      !config.inactive || config.inactive in script.nodes) return;
  return {config, position, script, state};
}

function crossesWall(x: number, y: number, dx: number, dy: number, wall: readonly number[]) {
  let near = 0, far = 1;
  for (const [origin, delta, low, high] of [[x, dx, wall[0], wall[2]], [y, dy, wall[1], wall[3]]]) {
    if (!delta) {
      if (origin < low || origin > high) return false;
      continue;
    }
    const a = (low - origin) / delta, b = (high - origin) / delta;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return false;
  }
  return near < 1 && far > 0;
}

function eligible(agent: InteractionAgent, origin: Transform, face: FaceDir, target: NonNullable<ReturnType<typeof receiver>>, retained: boolean, facing = true) {
  const {config, position} = target;
  const dx = position.x - origin.x, dy = position.y - origin.y;
  const distance = dx * dx + dy * dy;
  const radius = retained ? config.exitRadius ?? config.radius ?? agent.radius : config.radius ?? agent.radius;
  const faceLength = face.x * face.x + face.y * face.y;
  const dot = face.x * dx + face.y * dy;
  if (distance < 1e-10 || distance > radius ** 2 ||
      (facing && (!Number.isFinite(faceLength) || faceLength < 1e-10 ||
        dot < (config.minDot ?? agent.minDot) * Math.sqrt(faceLength * distance))) ||
      config.walls?.some(wall => crossesWall(origin.x, origin.y, dx, dy, wall))) return;
  return distance;
}

function pick(world: IWorld, agent: InteractionAgent, origin: Transform, face: FaceDir) {
  const candidates = [];
  for (const [id] of world.query('InteractionTarget')) {
    const target = receiver(world, id);
    if (!target) continue;
    const distance = eligible(agent, origin, face, target, id === agent.candidate);
    if (distance === undefined) continue;
    candidates.push({id, distance, priority: target.config.priority});
  }
  candidates.sort((a, b) => b.priority - a.priority || a.distance - b.distance ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return candidates[0]?.id ?? '';
}

export const interactionCapability = defineCapability({
  id: 't2-interaction',
  version: '0.1.0',
  describe: {
    name: 'interaction',
    semantic: ['tier2', 'interaction', 'input', 'dialogue'],
    summary: '按实际距离、FaceDir 和优先级确定单一交互目标，以实体定向请求驱动已有对话机。',
    whenToUse: '单玩家明确确认后与附近目标交谈。物理 down/up 保持按住锁，UI action 每 tick 合并一次。',
    examples: ['InteractionTarget{enabled:true,priority:0,dialogueEntity:"bakery-dialogue",entry:"hello",inactive:"inactive"}'],
  },
  components: {
    provides: {
      InteractionAgent: {category: 'config', describe: '操作者配置与可快照会话状态', fields: {
        playerId: {type: 'string', describe: '输入动作 source 所属玩家'},
        radius: {type: 'number', describe: '交互半径，世界坐标单位，有限正数'},
        minDot: {type: 'number', describe: '面向目标余弦下限，0..1'},
        candidate: {type: 'string', describe: '运行态，唯一候选实体 ID'},
        target: {type: 'string', describe: '运行态，会话持有目标 ID，空串表示未交谈'},
        held: {type: 'boolean', describe: '确认键按住锁，up 后复位'},
        sequence: {type: 'number', describe: '会话开关次数，焦点桥据此更新'},
        event: {type: 'string', describe: '最近会话事件，仅在开关时更新'},
        receiver: {type: 'string', describe: '会话保留的接收者，目标销毁时仍可释放'},
        inactive: {type: 'string', describe: '会话保留的非活动游标'},
      }},
      InteractionTarget: {category: 'config', describe: '固定目标与既有对话实体的闭集绑定', fields: {
        enabled: {type: 'boolean', describe: '是否接受交互'},
        priority: {type: 'number', describe: '有限数，较大优先，然后距离和 ID 排序'},
        dialogueEntity: {type: 'string', describe: 'DialogueScript 与 State 同挂的接收实体 ID'},
        entry: {type: 'string', describe: '脚本自有起始节点名'},
        inactive: {type: 'string', describe: '脚本之外的待机游标'},
      }},
    },
    reads: ['InteractionAgent', 'InteractionTarget', 'Transform', 'FaceDir', 'Visibility', 'InputQueue', 'State', 'DialogueScript', 'Velocity', 'DebugTrace'],
    writes: ['InteractionAgent', 'State', 'DialogueAdvance', 'DialogueChoose', 'Velocity', 'DebugTrace'],
    consumes: [],
  },
  config: {},
  systems: [{
    id: 'interaction',
    phase: SystemPhase.Intent,
    reads: ['InteractionAgent', 'InteractionTarget', 'Transform', 'FaceDir', 'Visibility', 'InputQueue', 'State', 'DialogueScript', 'Velocity', 'DebugTrace'],
    writes: ['InteractionAgent', 'State', 'DialogueAdvance', 'DialogueChoose', 'Velocity', 'DebugTrace'],
    consumes: [],
    execute(world) {
      const inputId = world.singleton('InputQueue');
      const actions = inputId ? world.getComponent<InputQueue>(inputId, 'InputQueue')!.actions : [];
      const trace = findDebugTrace(world);
      let traceCount = 0;
      const log = (kind: 'reject' | 'transition' | 'commit', what: string) => {
        if (trace && traceCount++ < 3) appendTrace(trace, world.getVersion(), 'interaction', kind, what);
      };
      for (const [id] of [...world.query('InteractionAgent')].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
        const agent = world.getComponent<InteractionAgent>(id, 'InteractionAgent')!;
        const origin = world.getComponent<Transform>(id, 'Transform');
        const face = world.getComponent<FaceDir>(id, 'FaceDir');
        const velocity = world.getComponent<Velocity>(id, 'Velocity');
        const wasActive = Boolean(agent.target);
        const close = (reason: string) => {
          const target = world.getComponent<InteractionTarget>(agent.target, 'InteractionTarget');
          const receiverId = agent.receiver || target?.dialogueEntity;
          const state = receiverId && world.getComponent<State>(receiverId, 'State');
          if (state) state.current = agent.inactive || target!.inactive;
          agent.target = '';
          agent.receiver = '';
          agent.inactive = '';
          agent.event = reason;
          agent.sequence++;
          log('transition', id + ':' + reason);
        };
        const validAgent = origin && face && Number.isFinite(origin.x) && Number.isFinite(origin.y) &&
          Number.isFinite(agent.radius) && agent.radius > 0 && Number.isFinite(agent.minDot) &&
          agent.minDot >= 0 && agent.minDot <= 1;
        let confirm = false;
        let expected: string | undefined;
        let cancel = false;
        let choice: number | undefined;
        for (const action of actions) {
          if (action.source !== agent.playerId) continue;
          if (action.key === 'interaction.confirm') {
            if (action.phase === 'up') agent.held = false;
            else if (action.phase === 'down') {
              if (!agent.held) confirm = true;
              agent.held = true;
            } else if (action.phase === 'action') { confirm = true; expected = action.arg; }
          } else if (action.key === 'interaction.cancel' && (action.phase === 'down' || action.phase === 'action')) cancel = true;
          else if (action.key === 'interaction.choose' && (action.phase === 'down' || action.phase === 'action')) {
            const value = action.x ?? Number(action.arg);
            if (Number.isInteger(value) && value >= 0 && (action.x !== undefined || Boolean(action.arg?.trim()))) choice = value;
          }
        }
        if (!validAgent) {
          if (wasActive) close('invalid-agent');
          agent.candidate = '';
          if (confirm) log('reject', id + ':invalid-agent');
        } else {
          const active = agent.target && receiver(world, agent.target);
          if (agent.target && (!active || eligible(agent, origin, face, active, true, false) === undefined ||
              !Object.hasOwn(active.script.nodes, active.state.current))) {
            close('target-invalid');
          } else if (cancel) {
            if (agent.target) close('cancelled');
          } else if (active) {
            const node = active.script.nodes[active.state.current];
            if (choice !== undefined && node.kind === 'choice') {
              world.addComponent(active.config.dialogueEntity, {type: 'DialogueChoose', index: choice} as DialogueChoose);
              log('commit', active.config.dialogueEntity + ':choose:' + choice);
            } else if (confirm && node.kind === 'line' && node.next === null) close('ended');
            else if (confirm && node.kind !== 'choice') {
              world.addComponent(active.config.dialogueEntity, {type: 'DialogueAdvance'} as DialogueAdvance);
              log('commit', active.config.dialogueEntity + ':advance');
            }
          } else if (!wasActive && confirm) {
            const selected = pick(world, agent, origin, face);
            const target = selected && (!expected || selected === expected) && receiver(world, selected);
            const inUse = target && world.query('InteractionAgent').some(([other]) => {
              if (other === id) return false;
              const session = world.getComponent<InteractionAgent>(other, 'InteractionAgent')!;
              return session.target && world.getComponent<InteractionTarget>(session.target, 'InteractionTarget')?.dialogueEntity === target.config.dialogueEntity;
            });
            if (target && !inUse) {
              target.state.current = target.config.entry;
              agent.target = selected;
              agent.receiver = target.config.dialogueEntity;
              agent.inactive = target.config.inactive;
              agent.event = 'opened';
              agent.sequence++;
              log('transition', id + ':opened:' + selected);
            } else log('reject', id + ':no-available-target');
          }
          agent.candidate = agent.target || pick(world, agent, origin, face);
        }
        // applyMovement has run at the tick boundary. Intent clears its result
        // before motion-apply, including the closing tick, without changing speed.
        if ((wasActive || agent.target) && velocity) { velocity.vx = 0; velocity.vy = 0; }
      }
    },
  }],
});
