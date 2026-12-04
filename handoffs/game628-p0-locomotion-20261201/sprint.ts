import type { IWorld } from '../../src/engine/core/types.js';
import type { Controllable, CrowdAvoidance, Model3D } from '../../src/engine/protocol/components.js';

export const runSpeedPerTick = .04;

export function supportsSprint(modelKey: string | undefined) {
  return /^street-player-performances-martial\.v2\.[0-2][0-2][01][01](?:\.[0-9a-z]{1,2})+$/.test(modelKey ?? "");
}

export function bindSprint(world: IWorld, target: Window) {
  const control = world.getComponent<Controllable>('player', 'Controllable');
  const avoidance = world.getComponent<CrowdAvoidance>('player', 'CrowdAvoidance');
  const model = world.getComponent<Model3D>('player', 'Model3D');
  if (!control || !supportsSprint(model?.modelKey)) return;
  const walkSpeed = control.speed;
  const walkLimit = avoidance?.maxSpeed;
  const pressed = new Set<string>();
  const shift = (event: KeyboardEvent) => event.code === 'ShiftLeft' || event.code === 'ShiftRight';
  const down = (event: KeyboardEvent) => { if (shift(event)) pressed.add(event.code); };
  const up = (event: KeyboardEvent) => { if (shift(event)) pressed.delete(event.code); };
  function update(moving: boolean) {
    const running = moving && pressed.size > 0;
    control!.speed = running ? runSpeedPerTick : walkSpeed;
    if (avoidance && walkLimit !== undefined) avoidance.maxSpeed = running ? runSpeedPerTick : walkLimit;
  }
  function blur() {
    pressed.clear();
    update(false);
  }
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur);
  return {
    update,
    dispose() {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
      target.removeEventListener('blur', blur);
      blur();
    },
  };
}
