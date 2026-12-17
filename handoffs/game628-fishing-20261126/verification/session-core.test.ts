import { describe, expect, it } from 'vitest';
import { applyCommands } from '../../../src/net/commands.js';
import type { GameFlow, KeyBinding } from '../../../src/engine/protocol/components.js';
import { composeFishingManifest, createFishingSessionCore } from '../session-core.js';

function fixture(checkpoint?: ReturnType<ReturnType<typeof createFishingSessionCore>['checkpoint']>) {
  const core = createFishingSessionCore({ sessionId: 'park-stall-1', initialCheckpoint: checkpoint });
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { applyCommands(core.engine.world, core.input.commandsForTick(core.engine.world.getVersion() + 1)); core.engine.world.tick(); } };
  const until = (phase: string) => {
    for (let i = 0; i < 2000; i++) {
      const flow = core.engine.world.getComponent<GameFlow>('fishing-flow', 'GameFlow')!;
      if (flow.current === phase && flow.entered && core.read().phase === phase) return;
      tick();
    }
    throw Error(`Failed to reach ${phase}: ${JSON.stringify(core.read())}`);
  };
  const press = () => { core.action(); tick(2); };
  const win = () => {
    core.enter(); until('idle'); press(); until('bite'); press();
    for (let i = 0; i < 4; i++) { until('fight-ready'); press(); if (i < 3) until('fight-struggle'); }
    until('catch');
  };
  tick();
  return { core, tick, until, press, win };
}

describe('scene-facing fishing session core', () => {
  it('delivers an exit once and resumes the same ledger in a new scene mount', () => {
    const a = fixture(); a.win(); a.core.exit(); a.until('closed');
    const receipt = a.core.takeExit()!;
    expect(receipt.sequence).toBe(1);
    expect(receipt.view.ledger).toMatchObject({ caught: 1, escaped: 0, cancelled: 0 });
    expect(receipt.view.lastExit).toMatchObject({ phase: 'catch', caught: 1, progress: 4 });
    expect(a.core.takeExit()).toBeUndefined();
    a.core.exit(); a.tick(20); expect(a.core.takeExit()).toBeUndefined();
    a.core.dispose(); a.core.dispose();
    const b = fixture(receipt);
    expect(b.core.takeExit()).toBeUndefined();
    b.win(); expect(b.core.read().ledger.caught).toBe(2);
    b.core.exit(); b.until('closed'); expect(b.core.takeExit()?.sequence).toBe(2);
  });
  it('cancels from a waiting round, clears state, and does not award a failure', () => {
    const f = fixture(); f.core.enter(); f.until('idle'); f.press(); f.until('waiting');
    f.core.exit(); f.core.action(); f.until('closed');
    const result = f.core.takeExit()!;
    expect(result.view.lastExit).toMatchObject({ phase: 'waiting', reason: 'cancelled' });
    expect(result.view.ledger).toMatchObject({ caught: 0, escaped: 0, cancelled: 1, rounds: 1 });
    f.core.enter(); f.until('idle'); expect(f.core.read().round).toMatchObject({ progress: 0, tension: 0, reason: null });
  });
  it('returns the failure reason and leaves failure accounting unchanged on exit', () => {
    const f = fixture(); f.core.enter(); f.until('idle'); f.press(); f.until('waiting'); f.press(); f.until('escape');
    f.core.exit(); f.until('closed');
    expect(f.core.takeExit()?.view).toMatchObject({ ledger: { caught: 0, escaped: 1, cancelled: 0 }, lastExit: { phase: 'escape', reason: 'early' } });
  });
  it('rejects active or foreign checkpoints and protects the reserved namespace', () => {
    const f = fixture(); f.core.enter(); f.until('idle');
    expect(() => f.core.checkpoint()).toThrow('not finished');
    f.core.exit(); f.until('closed'); const saved = f.core.checkpoint();
    expect(() => createFishingSessionCore({ sessionId: 'other', initialCheckpoint: saved })).toThrow('another session');
    const active = structuredClone(saved); (active.snapshot['fishing-flow'].GameFlow as GameFlow).current = 'catch';
    expect(() => fixture(active)).toThrow('completed closed');
    expect(() => composeFishingManifest({ entities: { 'fishing-progress': {} } })).toThrow('Reserved');
    expect(() => composeFishingManifest({ entities: { accidental: { Resource: { id: 'fishing.caught', current: 100 } } } })).toThrow('Reserved');
  });
  it('removing the two actual exit bindings breaks the expected return path', () => {
    const f = fixture(); f.core.enter(); f.until('idle');
    const bindings = [...f.core.engine.world.query('KeyBinding')].filter(([id]) => f.core.engine.world.getComponent<KeyBinding>(id, 'KeyBinding')?.key === 'fishing.exit');
    expect(bindings).toHaveLength(2);
    for (const [id] of bindings) f.core.engine.world.removeComponent(id, 'KeyBinding');
    f.core.exit(); f.tick(50);
    expect(f.core.read().phase).toBe('idle');
    expect(f.core.takeExit()).toBeUndefined();
  });
});
