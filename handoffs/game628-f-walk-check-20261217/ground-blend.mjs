const movement = new Set(['walk', 'idle']);

export function retargetGroundBlend(state, actor, clip, action, loopRepeat) {
  const old = state.action;
  if (!(actor === 'player' || actor.startsWith('resident-')) ||
      !movement.has(clip) || !movement.has(state.clip) || !old || old === action) {
    cancelGroundBlend(state);
    return false;
  }
  const interrupted = state.groundBlend;
  const outgoingWeight = old.getEffectiveWeight();
  const incomingWeight = interrupted?.old === action || action.isRunning() ? action.getEffectiveWeight() : 0;
  if (actor==='player' && clip==='idle') state.tapStride={action:old,time:old.time,age:0};
  if (incomingWeight <= 0) {
    action.reset();
    if (actor==='player' && clip==='walk' && state.tapStride?.action===action && state.tapStride.age<.45) action.time=state.tapStride.time;
  }
  if (clip==='walk') delete state.tapStride;
  action.setLoop(loopRepeat, Infinity).setEffectiveWeight(incomingWeight).play();
  old.setEffectiveWeight(outgoingWeight);
  action.paused = false;
  // At a stop, fade out the last walking pose without stepping a stationary root.
  old.paused = clip === 'idle';
  state.groundBlend = { action, old, outgoingWeight, incomingWeight, age: 0 };
  // On interruption both actions are already retained and still owned by the mixer.
  if (interrupted && interrupted.old !== action && interrupted.old !== old) interrupted.old.stop();
  return true;
}

export function tickGroundBlend(state, dt) {
  if(state.tapStride) state.tapStride.age+=dt;
  const blend = state.groundBlend;
  if (!blend) return;
  const { action, old, incomingWeight, outgoingWeight } = blend;
  const fraction = Math.min(1, (blend.age += dt) / .25);
  action.setEffectiveWeight(incomingWeight + (1 - incomingWeight) * fraction);
  old.setEffectiveWeight(outgoingWeight * (1 - fraction));
  if (fraction === 1) cancelGroundBlend(state);
}

function cancelGroundBlend(state) {
  const blend = state.groundBlend;
  if (!blend) return;
  blend.old.stop();
  delete state.groundBlend;
}

