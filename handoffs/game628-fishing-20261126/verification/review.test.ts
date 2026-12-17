import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Engine } from '../../../src/runtime/engine.js';
import { parseManifest } from '../../../src/assembly/manifest.js';
import { QueuedInputSource } from '../../../src/net/host/queued-input.js';
import { applyCommands } from '../../../src/net/commands.js';
import type { Flag, GameFlow, Resource } from '../../../src/engine/protocol/components.js';

const original = JSON.parse(readFileSync(new URL('../logic/fishing.json', import.meta.url), 'utf8'));
function play(data: typeof original) {
  const queue = new QueuedInputSource('p1'), engine = new Engine();
  engine.load(parseManifest(data));
  for (let i = 0; i < 1200; i++) {
    const flag = (id: string) => [...engine.world.query('Flag')].some(([e]) => {
      const f = engine.world.getComponent<Flag>(e, 'Flag')!;
      return f.id === id && f.active;
    });
    if (flag('fishing.phase.idle') || flag('fishing.phase.bite') || flag('fishing.phase.fight-ready')) queue.enqueueAction('fishing.action');
    applyCommands(engine.world, queue.commandsForTick(engine.world.getVersion() + 1));
    engine.world.tick();
  }
  return {
    phase: engine.world.getComponent<GameFlow>('fishing-flow', 'GameFlow')!.current,
    caught: engine.world.getComponent<Resource>('fishing-caught', 'Resource')!.current,
    progress: engine.world.getComponent<Resource>('fishing-progress', 'Resource')!.current,
  };
}

it('independent queued-input run catches exactly one fish after four pulls', () => {
  expect(play(structuredClone(original))).toEqual({ phase: 'catch', caught: 1, progress: 4 });
});

it('removing the actual two input bindings breaks the success scenario', () => {
  const data = structuredClone(original);
  const entries = Object.entries(data.entities).filter(([, e]: any) => e.KeyBinding?.key === 'fishing.action');
  expect(entries).toHaveLength(2); // Mutation anchor: both real UI/keyboard bindings must be found.
  for (const [id] of entries) delete data.entities[id];
  const result = play(data);
  expect(result).toEqual({ phase: 'idle', caught: 0, progress: 0 });
  expect(result).not.toEqual({ phase: 'catch', caught: 1, progress: 4 });
});
