import type { AnimationDriver3D } from '../../src/engine/protocol/components/animation-driver.js';
import type { BugView } from './bugs-contract.js';

/** Embedded clips on the derived rigid-group GLB. D1 owns the clock; no retarget/asset binding. */
export const BUG_NET_CLIP_TICKS = {
  idle: 596, walk: 84, run: 50,
  'net-ready': 60, 'net-walk': 84, 'net-swing': 60, 'net-recover': 18, 'net-caught':18, 'net-empty':18,
  crouch: 60, 'crouch-walk': 84, 'crouch-unarmed': 60, 'crouch-walk-unarmed': 84,
} as const;
export type BugMotionClip = keyof typeof BUG_NET_CLIP_TICKS;
export const BUG_NET_DRIVER: AnimationDriver3D = {
  type: 'AnimationDriver3D', version: 1, tickRate: 60, initialState: 'idle',
  graph: {
    type: 'AnimGraph3D',
    clips: Object.fromEntries(Object.keys(BUG_NET_CLIP_TICKS).map(clip => [clip, { clip, loop: !['net-swing','net-recover','net-caught','net-empty'].includes(clip) }])),
    states: Object.fromEntries(Object.keys(BUG_NET_CLIP_TICKS).map(clip => [clip, { clip }])),
    params: {speed:'speed'}, transitions: [],
  },
  clips: Object.fromEntries(Object.entries(BUG_NET_CLIP_TICKS).map(([clip, durationTicks]) => [clip,
    { durationTicks, ...(clip === 'net-swing' ? { notifies: [{ id: 'net-impact-visual', atTick: 24 }] } : {}) }])),
};
export interface BugMotionOptions {playerId:string;sneak:boolean;moving:boolean;run:boolean}
/** Pure visual clip/tick selection. Commit commands remain in the authoritative cart, not this module. */
export function bugMotionSample(view: Pick<BugView,'tick'|'swing'|'equipped'>, options: BugMotionOptions): {clip:BugMotionClip;tick:number} {
  if (view.swing.tick >= 42 && view.swing.outcome !== 'pending') return {
    clip: view.swing.outcome === 'caught' ? 'net-caught' : 'net-empty', tick: Math.min(18,view.swing.tick-42),
  };
  if (view.swing.tick > 0) return { clip: 'net-swing', tick: Math.min(60, view.swing.tick) };
  const clip: BugMotionClip = options.sneak
    ? options.moving ? view.equipped ? 'crouch-walk' : 'crouch-walk-unarmed' : view.equipped ? 'crouch' : 'crouch-unarmed'
    : view.equipped ? options.moving ? 'net-walk' : 'net-ready' : options.moving ? options.run ? 'run' : 'walk' : 'idle';
  return { clip, tick: view.tick % BUG_NET_CLIP_TICKS[clip] };
}
