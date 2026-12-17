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
const REVERSAL_REARM_TICKS = 7;
const unit = ({dx=0,dy=0}) => {
  const length = Math.hypot(dx,dy);
  return length ? {dx:dx/length,dy:dy/length} : undefined;
};
const same = (a,b) => a && b && a.dx*b.dx + a.dy*b.dy > .97;
const phaseAt = progress => ((progress / STRIDE) % 1 + 1) % 1;

export function createStepDriver(trace) {
  let state = 'idle', step, last, request, turnTarget, turnFrom, independentTurn, facing, motionDirection, phase = LANDINGS[0];
  let waitUntil = 0, turnDeadline = 0, strike = -1, blockedFrames = 0;
  let desired, accepted = 0, tick = 0, heldDirection, heldFrom = 0, quietFrom;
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
        phase = phaseAt(step.start*STRIDE + step.progress);
        if (request.speed > 0) blockedFrames = accepted < POSITION_EPSILON ? blockedFrames+1 : 0;
        if (trace) emit('motion',{delta:[dx,dy],speed:Math.hypot(dx,dy)*60,
          requestedSpeed:request.speed*60,direction:[request.dx,request.dy]});
      }
      request = undefined;
    }
    last = {x:pose.x,y:pose.y};
  }
  function reset(reason) {
    if (state !== 'idle') emit('reset',{reason});
    state = 'idle'; step = request = desired = turnTarget = motionDirection = undefined;
    independentTurn = false; heldDirection = quietFrom = undefined;
    blockedFrames = 0; phase = LANDINGS[0]; waitUntil = 0; accepted = 0; strike = -1;
  }
  function start(direction, pose, carry=0, origin='held') {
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
    emit('commit',{origin,direction:[direction.dx,direction.dy]});
  }
  function startTurn(direction, independent) {
    turnTarget = direction;
    independentTurn = independent;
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
    const intent = direction ?? pressed;
    if (!same(direction,heldDirection)) heldFrom = at;
    heldDirection = direction;
    quietFrom = intent ? undefined : quietFrom ?? at;
    const stable = direction && at-heldFrom >= REVERSAL_REARM_TICKS;
    if (step && intent && !same(step,intent)) step.conflicted = true;


    // The first tap from rest reserves one step. A turn between steps only
    // offers a heading change. It needs live input at the next commitment.
    if (state === 'turn' && intent && !same(turnTarget,intent)) independentTurn = false;

    if (step && blockedFrames >= 3) {
      emit('collision');
      step = desired = undefined;
      transition('blocked');
      waitUntil = at+5;
    }
    if (step && step.progress >= step.distance-.001) {
      const previous = step;
      strike = step.start === LANDINGS[0] ? 0 : 1;
      step = undefined;
      emit('land',{phase,support:strike===0?'left':'right'});
      if (previous.conflicted && !stable) {
        quietFrom = undefined;
        desired = undefined;
        transition('recover');
      } else if (direction && !same(previous,direction)) {
        startTurn(direction,false);
      } else if (direction) {
        start(direction,pose,Math.max(0,previous.progress-previous.distance),'held at landing');
      } else if (pressed && same(previous,pressed)) {
        start(pressed,pose,Math.max(0,previous.progress-previous.distance),'fresh edge at landing');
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
        if ((stable && same(turnTarget,direction)) || independentTurn) {
          start(turnTarget,pose,0,independentTurn?'independent tap after turn':'held after turn');
          turnTarget = undefined;
          independentTurn = false;
        } else {
          emit('turn complete without a step',{heading:[turnTarget.dx,turnTarget.dy]});
          turnTarget = undefined;
          desired = undefined;
          transition('landing');
          waitUntil = at+SETTLE_TICKS;
        }
      } else if (at < turnDeadline) {
        return {...STILL,speed:0,facing:turnTarget};
      } else {
        reset('turn timed out');
        return {...STILL,speed:0};
      }
    }
    if (state === 'recover') {
      if (stable) {
        if (aligned(direction)) start(direction,pose,0,'held after conflicting input');
        else {
          startTurn(direction,false);
          return {...STILL,speed:0,facing:turnTarget};
        }
      } else if (quietFrom !== undefined && at-quietFrom >= REVERSAL_REARM_TICKS) {
        transition('settle');
        waitUntil = at+10;
      } else {
        return {...STILL,speed:0};
      }
    }
    if (!step && state !== 'blocked' && (at >= waitUntil || (pressed && state === 'landing'))) {
      if (intent) {
        if (aligned(intent)) start(intent,pose,0,pressed?'fresh edge from rest':'held from rest');
        else {
          startTurn(intent,!!pressed || state === 'idle');
          return {...STILL,speed:0,facing:turnTarget};
        }
      } else if (state === 'landing') {
        transition('settle');
        waitUntil = at+10;
      } else if (state === 'settle') {
        reset('settled');
      }
    }
    if (step) {
      // Preserve the original walk speed while held. A released single step
      // slows toward its selected contact and ends at the accepted endpoint.
      const remaining = Math.max(0,step.distance-step.progress);
      const continueHeld = same(step,direction) && (!step.conflicted || stable);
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
      active: !!(step?.progress > POSITION_EPSILON || state==='landing' || state==='recover' || state==='turn'&&strike>=0),
      owns:state!=='idle' && state!=='blocked',
    };
  }
  return {advance,observe,pose,reset};
}
