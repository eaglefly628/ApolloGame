// 1.289 m per walk cycle on the default heroine. Measured from accepted
// root distance and the existing distance-driven clip on a straight walk.
const STRIDE = 1.289;
const LANDINGS = [.13, .63, 1.13];
const STILL = Object.freeze({dx:0,dy:0});
const SETTLE_TICKS = 3;
const TURN_TICKS = 7;
const TURN_TIMEOUT = 44;
const FACING_THRESHOLD = Math.cos(Math.PI/18);
const POSITION_EPSILON = .002;
const unit = ({dx=0,dy=0}) => {
  const length = Math.hypot(dx,dy);
  return length ? {dx:dx/length,dy:dy/length} : undefined;
};
const same = (a,b) => a && b && a.dx*b.dx + a.dy*b.dy > .97;
const phaseAt = progress => ((progress / STRIDE) % 1 + 1) % 1;

export function createStepDriver(trace) {
  let state = 'idle', step, last, request, pending, turnTarget, turnFrom, facing, motionDirection, phase = LANDINGS[0];
  let waitUntil = 0, turnDeadline = 0, strike = -1, blockedFrames = 0;
  let desired, accepted = 0, tick = 0;
  const emit = (event, extra={}) => trace?.({event,tick,state,phase,
    actual:last&&[last.x,last.y],target:desired,accepted,...extra});
  const transition = next => {
    if (state !== next) {
      state = next;
      emit('state');
    }
  };
  function observe(pose) {
    if (!pose) return;
    if (last && request) {
      const dx = pose.x-last.x, dy = pose.y-last.y;
      accepted = Math.max(0, dx*request.dx + dy*request.dy);
      if (Math.hypot(dx,dy) > .18) {
        reset('discontinuity');
      } else if (step) {
        step.progress += accepted;
        phase = phaseAt(step.start*STRIDE + Math.min(step.distance,step.progress));
        if (request.speed > 0) blockedFrames = accepted < POSITION_EPSILON ? blockedFrames+1 : 0;
        if (trace) emit('motion',{delta:[dx,dy],speed:Math.hypot(dx,dy)*60,
          requestedSpeed:request.speed*60,direction:[request.dx,request.dy]});
      }
      request = undefined;
    }
    last = {x:pose.x,y:pose.y};
  }
  function reset(reason) {
    if (state !== 'idle' || pending) emit('reset',{reason});
    state = 'idle'; step = pending = request = desired = turnTarget = motionDirection = undefined;
    blockedFrames = 0; phase = LANDINGS[0]; waitUntil = 0; accepted = 0; strike = -1;
  }
  function start(direction, pose, carry=0) {
    const from = strike < 0 ? LANDINGS[0] : LANDINGS[(strike+1)%2];
    const target = from === LANDINGS[0] ? LANDINGS[1] : LANDINGS[2];
    const distance = (target-from)*STRIDE;
    step = {...direction,start:from,distance,progress:carry};
    motionDirection = direction;
    phase = phaseAt(from*STRIDE+carry);
    const left = distance-carry;
    desired = [pose.x + direction.dx*left,pose.y + direction.dy*left];
    blockedFrames = 0;
    transition('start');
  }
  function startTurn(direction) {
    turnTarget = direction;
    turnFrom = facing;
    transition('turn');
    waitUntil = tick+TURN_TICKS;
    turnDeadline = tick+TURN_TIMEOUT;
  }
  function aligned(direction) {
    return !Number.isFinite(facing) ||
      Math.sin(facing)*direction.dx + Math.cos(facing)*direction.dy >= FACING_THRESHOLD;
  }
  function advance({at,pose,held,edge,enabled,running,speed,yaw}) {
    tick = at;
    facing = yaw;
    observe(pose);
    if (!enabled || running) {
      reset(enabled ? 'run' : 'interrupted');
      return undefined;
    }
    const direction = unit(held);
    const pressed = edge && unit(edge);
    if (pressed) emit('input',{id:edge.id,merged:edge.merged??0,direction:[pressed.dx,pressed.dy]});
    // Only the most recent intent can survive a safe landing. There is no queue.
    const intent = direction ?? pressed;
    if (intent) {
      pending = step && same(step,intent) ? undefined : {...intent,at};
    }
    if (pending && !direction && at-pending.at > 43) pending = undefined;

    if (step && blockedFrames >= 3) {
      emit('collision');
      step = pending = desired = undefined;
      transition('blocked');
      waitUntil = at+5;
    }
    if (step && step.progress >= step.distance-.001) {
      const previous = step;
      strike = step.start === LANDINGS[0] ? 0 : 1;
      step = undefined;
      emit('land',{phase,support:strike===0?'left':'right'});
      const continuation = intent ?? pending;
      if (continuation && !same(previous,continuation)) {
        startTurn(continuation);
      } else if (direction) {
        start(direction,pose,Math.max(0,previous.progress-previous.distance));
      } else {
        transition('landing');
        waitUntil = at+SETTLE_TICKS;
      }
    }

    if (!step && state === 'blocked' && at >= waitUntil) {
      if (accepted >= POSITION_EPSILON && direction) {
        start(direction,pose);
      } else if (intent) {
        request = {...intent,speed};
        return request;
      } else {
        reset('blocked release');
      }
    }
    if (state === 'turn') {
      if (at >= waitUntil && aligned(turnTarget)) {
        start(turnTarget,pose);
        if (same(turnTarget,pending)) pending = undefined;
        turnTarget = undefined;
      } else if (at < turnDeadline) {
        return {...STILL,speed:0,facing:turnTarget};
      } else {
        reset('turn timed out');
        return {...STILL,speed:0};
      }
    }
    if (!step && state !== 'blocked' && at >= waitUntil) {
      const direction = intent ?? pending;
      if (direction) {
        if (aligned(direction)) start(direction,pose);
        else {
          startTurn(direction);
          return {...STILL,speed:0,facing:turnTarget};
        }
      } else if (state === 'landing') {
        transition('settle');
        waitUntil = at+10;
      } else if (state === 'settle') {
        reset('settled');
      }
      pending = undefined;
    }
    if (step) {
      // Preserve the original walk speed while held. A released single step
      // slows toward its selected contact and ends at the accepted endpoint.
      const remaining = Math.max(0,step.distance-step.progress);
      const continueHeld = same(step,direction);
      const next = continueHeld ? speed : Math.min(remaining,speed*Math.min(1,.38 + remaining/.13));
      if (step.progress > .045 && state === 'start') transition('transfer');
      request = {dx:step.dx,dy:step.dy,speed:next};
      return request;
    }
    return {...STILL,speed:0};
  }
  function pose() {
    return {
      state,phase,accepted,target:desired,direction:motionDirection,
      turn:state==='turn'&&turnTarget&&Number.isFinite(turnFrom)?{
        from:turnFrom,to:Math.atan2(turnTarget.dx,turnTarget.dy),support:strike===1?1:0
      }:undefined,
      active: !!(step?.progress > POSITION_EPSILON || state==='landing' || state==='turn'&&strike>=0),
      owns:state!=='idle' && state!=='blocked',
    };
  }
  return {advance,observe,pose,reset};
}
