import type { IWorld } from '../../src/engine/core/types.js';
import type { Decal3D, Transform, Transform3D } from '../../src/engine/protocol/components.js';

export type TrackSurface = { minX: number; maxX: number; minZ: number; maxZ: number; y: number };
type Sample = { x: number; z: number };
type Footprint = { id: string; expires: number };

const STEP_DISTANCE = .39;
const FOOT_OFFSET = .089;
const MAX_PRINTS = 28;
const LIFETIME_MS = 52_000;

/** A local presentation draft using alternating travel-distance samples. */
export class SnowFootprints {
  private enabled = false;
  private last?: Sample;
  private remaining = STEP_DISTANCE;
  private side = -1;
  private sequence = 0;
  private readonly prints: Footprint[] = [];

  constructor(private readonly world: IWorld, private readonly surfaces: readonly TrackSurface[]) {}

  select(preset: string): void {
    const enabled = preset === 'weather.snow';
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.last = undefined;
    this.remaining = STEP_DISTANCE;
    this.side = -1;
    for (const print of this.prints) this.world.destroyEntity(print.id);
    this.prints.length = 0;
  }

  get count(): number { return this.prints.length; }

  update(now: number): void {
    if (!this.enabled) return;
    while (this.prints.length && this.prints[0].expires <= now) {
      this.world.destroyEntity(this.prints.shift()!.id);
    }
    const player = this.world.getComponent<Transform>('player', 'Transform');
    if (!player) return;
    const current = { x: player.x, z: player.y };
    const previous = this.last;
    this.last = current;
    if (!previous) return;
    const dx = current.x - previous.x, dz = current.z - previous.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 1) {
      this.remaining = STEP_DISTANCE;
      return;
    }
    for (; this.remaining <= distance; this.remaining += STEP_DISTANCE) {
      const fraction = this.remaining / distance;
      this.stamp(previous.x + dx * fraction, previous.z + dz * fraction, dx / distance, dz / distance, now);
      this.side *= -1;
    }
    this.remaining -= distance;
  }

  private stamp(x: number, z: number, dx: number, dz: number, now: number): void {
    const footX = x - dz * this.side * FOOT_OFFSET;
    const footZ = z + dx * this.side * FOOT_OFFSET;
    const surface = this.surfaces.find(p => footX >= p.minX && footX <= p.maxX && footZ >= p.minZ && footZ <= p.maxZ);
    if (!surface) return;
    if (this.prints.length === MAX_PRINTS) this.world.destroyEntity(this.prints.shift()!.id);
    const sequence = this.sequence++;
    const id = 'snow-footprint-' + sequence;
    const variation = Math.sin(sequence * 2.4);
    this.world.createEntity(id);
    this.world.addComponent(id, {type:'Transform3D',x:footX,y:surface.y,z:footZ} as Transform3D);
    this.world.addComponent(id, {
      type:'Decal3D', tex:this.side === -1 ? 'snow-print-left' : 'snow-print-right',
      width:.18 + variation * .009, height:.31, y:surface.y,
      opacity:.46 + variation * .10, rotation:Math.atan2(-dx,-dz) + this.side * .07 + variation * .05,
    } as Decal3D);
    this.prints.push({id, expires:now+LIFETIME_MS});
  }
}
