import { Engine } from '../../src/runtime/engine.js';
import { parseManifest, type Manifest } from '../../src/assembly/manifest.js';
import { QueuedInputSource } from '../../src/net/host/queued-input.js';
import { MultiInputSource, type InputSource } from '../../src/net/commands.js';
import type { WorldSnapshot } from '../../src/engine/core/types.js';
import type { GameFlow } from '../../src/engine/protocol/components.js';
import lifecycle from './integration-data/fishing-session.json';
import { readFishingLifecycle } from './integration-data/read-lifecycle.js';

export const FISHING_SESSION_PROTOCOL = 'g628-fishing-session-v1' as const;
export type FishingSessionView = ReturnType<typeof readFishingLifecycle>;
export interface FishingCheckpoint {
  protocol: typeof FISHING_SESSION_PROTOCOL;
  sessionId: string;
  snapshot: WorldSnapshot;
  order: string[];
}
export interface FishingExitReceipt extends FishingCheckpoint {
  sequence: number;
  view: FishingSessionView;
}

/** Composition only. The existing engine capabilities interpret all rules. */
export function composeFishingManifest(presentation?: Manifest): Manifest {
  const scene = presentation ? structuredClone(presentation) : { entities: {}, capabilities: [] };
  for (const id of Object.keys(scene.entities)) {
    if (id.startsWith('fishing-')) throw Error(`Reserved fishing entity ID: ${id}`);
    for (const component of Object.values(scene.entities[id])) {
      const data = component as { id?: unknown };
      if (typeof data?.id === 'string' && data.id.startsWith('fishing.')) throw Error(`Reserved fishing semantic ID: ${data.id}`);
    }
  }
  return {
    ...scene, ...structuredClone(lifecycle),
    capabilities: [...new Set([...(scene.capabilities ?? []), ...lifecycle.capabilities])],
    entities: { ...scene.entities, ...structuredClone(lifecycle.entities) },
  };
}

export function createFishingSessionCore(options: {
  sessionId: string;
  presentation?: Manifest;
  input?: InputSource;
  initialCheckpoint?: FishingCheckpoint;
}) {
  if (!options.sessionId.trim()) throw Error('A stable fishing session ID is required');
  const queue = new QueuedInputSource('p1');
  const input = options.input ? new MultiInputSource([options.input, queue]) : queue;
  const engine = new Engine({ input });
  engine.load(parseManifest(composeFishingManifest(options.presentation)));
  const saved = options.initialCheckpoint;
  if (saved) {
    if (saved.protocol !== FISHING_SESSION_PROTOCOL || saved.sessionId !== options.sessionId) throw Error('Fishing checkpoint belongs to another session or protocol');
    const flow = saved.snapshot['fishing-flow']?.GameFlow as GameFlow | undefined;
    const expected = lifecycle.entities['fishing-flow'].GameFlow;
    if (flow?.current !== 'closed' || !flow.entered || JSON.stringify(flow.states) !== JSON.stringify(expected.states)) throw Error('Only a completed closed fishing checkpoint can be resumed');
    // Preserve entity order and the complete deterministic state, including ledger and exit sequence.
    engine.world.restore(saved.snapshot, saved.order);
  }
  let disposed = false;
  let delivered = readFishingLifecycle(engine.world.readView()).ledger.exits;
  const read = () => readFishingLifecycle(engine.world.readView());
  const checkpoint = (): FishingCheckpoint => {
    const view = read();
    const flow = engine.world.getComponent<GameFlow>('fishing-flow', 'GameFlow');
    if (view.phase !== 'closed' || !view.exitReady || !flow?.entered) throw Error('Fishing exit has not finished yet');
    return { protocol: FISHING_SESSION_PROTOCOL, sessionId: options.sessionId, snapshot: engine.world.snapshot(), order: engine.world.snapshotOrder() };
  };
  const dispatch = (action: 'fishing.enter' | 'fishing.action' | 'fishing.exit') => {
    if (!disposed) queue.enqueueAction(action);
  };
  return {
    engine, input, read, checkpoint,
    enter: () => dispatch('fishing.enter'),
    action: () => dispatch('fishing.action'),
    exit: () => dispatch('fishing.exit'),
    /** Delivery idempotency only: this never settles a fish or writes a resource. */
    takeExit(): FishingExitReceipt | undefined {
      if (disposed) return;
      const view = read();
      if (!view.exitReady || view.phase !== 'closed' || view.ledger.exits <= delivered) return;
      const saved = checkpoint();
      delivered = view.ledger.exits;
      return { ...saved, sequence: delivered, view };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      engine.stop();
      queue.commandsForTick(engine.world.getVersion() + 1); // Drop pending UI input on teardown.
    },
  };
}
