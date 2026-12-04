import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { AssetDescriptor, AssetManager } from '@assets/index.js';
import { createAnimationDriver } from '@engine/animation/driver.js';
import { createAnimationPerformance, stepAnimationPerformance } from '@engine/animation/performance-driver.js';
import { World } from '@engine/core/world.js';
import type { AnimationDriver3D } from '@engine/protocol/components/animation-driver.js';
import type { AnimationPerformance3D } from '@engine/protocol/components/animation-performance.js';
import { readIKPerformanceWeights } from '@renderer/three/ik-params.js';
import { InverseKinematics } from '@renderer/three/inverse-kinematics.js';
import { ModelPool } from '@renderer/three/models.js';
import { makeMockCharacterGlb } from '../../scripts/fixtures/character-pipeline/mock-character.mjs';

const animation: AnimationDriver3D = {
  type: 'AnimationDriver3D',
  version: 1,
  tickRate: 30,
  initialState: 'walk',
  graph: {
    type: 'AnimGraph3D',
    clips: { walk: { asset: 'motion', clip: 'walk', loop: true } },
    states: { walk: { clip: 'walk' } },
    transitions: [],
    params: { speed: "speed" },
  },
  clips: { walk: { durationTicks: 30 } },
};

const performanceConfig: AnimationPerformance3D = {
  type: 'AnimationPerformance3D',
  version: 1,
  tickRate: 30,
  clips: { gesture: {
    asset: 'gesture',
    clipName: 'walk',
    sourceSha256: '0'.repeat(64),
    durationTicks: 30,
    retarget: 'humanoid',
  } },
  slots: { upper: { order: 0, mode: 'override', bones: ['Hips'], weightQ: 500000 } },
  montages: { wave: {
    slot: 'upper',
    priority: 1,
    blendInTicks: 0,
    blendOutTicks: 0,
    sections: [{ id: 'body', clip: 'gesture', startTick: 0, endTick: 30, mode: 'hold' }],
  } },
};

async function waitFor<T>(callback: () => T | undefined | null): Promise<T> {
  for (let i = 0; i < 300; i++) {
    const result = callback();
    if (result) return result;
    await new Promise<void>(resolve => setTimeout(resolve, 1));
  }
  throw Error('Synthetic animation readiness timed out');
}

it('measures slot IK while the performance source is pending or fails SHA validation', async () => {
  const bytes = Uint8Array.from(makeMockCharacterGlb({ clipName: 'walk' })).buffer;
  const assets = new Map<string, { descriptor: AssetDescriptor; handle: ArrayBuffer }>();
  const addMotion = (key: string) => assets.set(key, {
    descriptor: { kind: 'skeletal-animation', key, src: '/synthetic.glb', skeleton: 'apollo-humanoid-v1', fps: 30, frames: 31, loop: true },
    handle: bytes,
  });
  assets.set('model', { descriptor: { kind: 'model', key: 'model', src: '/synthetic.glb' }, handle: bytes });
  addMotion('motion');
  const manager = { get: (key: string) => assets.get(key), load: vi.fn(), onEvict: () => () => {} };
  const pool = new ModelPool(manager as unknown as AssetManager);
  const scene = new THREE.Scene();
  const ik = new InverseKinematics();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const model = await waitFor(() => pool.ensure(scene, 'actor', { type: 'Model3D', modelKey: 'model' }));
    const playbackBase = createAnimationDriver(animation);
    const internals = pool as unknown as {
      drivers: Map<string, { sampler?: object }>;
      performances: Map<string, { sampler?: object; failed?: boolean }>;
    };
    await waitFor(() => {
      pool.applyDriver('actor', animation, playbackBase);
      return internals.drivers.get('actor')?.sampler;
    });
    pool.update(0);
    const afterPlay = stepAnimationPerformance(performanceConfig, createAnimationPerformance(performanceConfig, 'actor'), {
      commands: [{ seq: 1, op: 'play', montage: 'wave' }],
    });
    const playback = stepAnimationPerformance(performanceConfig, afterPlay, {
      commands: [{ seq: 2, op: 'preview-seek', slot: 'upper', section: 'body', tick: 15 }],
    });
    const world = new World();
    world.createEntity('actor');
    world.addComponent('actor', performanceConfig);
    world.addComponent('actor', playback);
    const root = model.getObjectByName('LeftUpperArm')!;
    const end = model.getObjectByName('LeftHand')!;
    const position = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3());
    const goal = position(root).lerp(position(end), .75).add(new THREE.Vector3(0, 0, .035));
    const config = { chains: [{
      kind: 'two-bone', root: 'LeftUpperArm', mid: 'LeftLowerArm', end: 'LeftHand',
      target: { entity: 'goal', offset: [0, 0, 0] },
      weight: { source: 'performance-slot', slot: 'upper' },
    }] };
    const measure = () => {
      const weights = readIKPerformanceWeights(world, 'actor');
      const entry = internals.performances.get('actor')!;
      const before = root.quaternion.clone();
      const { signature } = ik.sync([{ id: 'actor', model, config, params: {}, performanceWeights: weights }], {
        refreshAttachments() {},
        resolveTarget: () => ({ position: goal, dependencies: [] }),
      }, 1 / 60);
      const degrees = THREE.MathUtils.radToDeg(before.angleTo(root.quaternion));
      ik.beginFrame();
      expect(weights.upper).toBe(.5);
      expect(signature).toContain('"active"');
      expect(degrees).toBeGreaterThan(2);
      return { slot: weights.upper, degrees, sampler: !!entry.sampler, failed: !!entry.failed };
    };
    pool.applyAnimationPerformance('actor', performanceConfig, playback);
    pool.update(1);
    const pending = measure();
    expect(pending.sampler || pending.failed).toBe(false);

    addMotion('gesture');
    await waitFor(() => {
      pool.applyAnimationPerformance('actor', performanceConfig, playback);
      return internals.performances.get('actor')?.failed;
    });
    pool.update(2);
    const rejected = measure();
    expect(rejected.failed).toBe(true);
    expect(rejected.sampler).toBe(false);
    expect(warn.mock.calls.flat().some(value => String(value).includes('source SHA mismatch'))).toBe(true);
    console.log('APOLLO_PROBE performance-readiness', JSON.stringify({ pending, rejected }));
  } finally {
    ik.clear();
    pool.dispose(scene);
    warn.mockRestore();
  }
});
