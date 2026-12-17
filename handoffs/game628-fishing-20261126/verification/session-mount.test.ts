// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountFishingSession, type FishingExitReceipt, type FishingSession } from '../session.js';
import { AssetManager, ModelAssetLoader } from '../../../src/assets/index.js';

const rendererState = vi.hoisted(() => ({ instances: [] as any[], fail: false }));
vi.mock('../../../src/renderer/three-renderer.js', () => ({
  ThreeRenderer: class {
    canvas?: HTMLCanvasElement; destroyed = 0;
    constructor() { rendererState.instances.push(this); }
    init(stage: HTMLElement) {
      if (rendererState.fail) throw Error('injected renderer failure');
      this.canvas = stage.ownerDocument.createElement('canvas'); stage.appendChild(this.canvas);
    }
    sync() {} readStats() { return { models: 0 }; }
    destroy() { this.destroyed++; this.canvas?.remove(); }
  },
}));

const unitPresentation = () => ({
  // Unit fixture for lifecycle/cleanup only: this is never served as a verified pond.
  renderSource: { kind: 'pond' as const, verified: true as const, source: 'unit-fixture-only', sha256: '0'.repeat(64), evidence: 'unit-fixture-only' },
  manifest: { entities: {} }, assetIndex: { version: 1, assets: [] },
});
let clock = 0, nextFrame = 0;
let frames = new Map<number, FrameRequestCallback>();
const mounted: FishingSession[] = [];
function advance(count = 1) {
  for (let i = 0; i < count; i++) {
    clock += 1000 / 60 + .00001;
    const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(clock));
  }
}
function surface() { const host = document.createElement('main'); document.body.appendChild(host); return host; }
async function mount(onExit = vi.fn()) {
  const container = surface();
  const session = await mountFishingSession({ container, presentation: unitPresentation(), sessionId: 'park-stall-1', onExit });
  mounted.push(session); return { container, session, onExit };
}
beforeEach(() => {
  clock = 0; nextFrame = 0; frames = new Map(); rendererState.instances = []; rendererState.fail = false;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { const id = ++nextFrame; frames.set(id, callback); return id; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});
afterEach(() => { mounted.splice(0).forEach(session => session.dispose()); document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('same-page fishing mount lifecycle (renderer mocked, not water acceptance)', () => {
  it('queues native UI exit, removes keyboard capture, resumes without replay, and releases resources once', async () => {
    const f = await mount(); f.session.enter(); advance(8);
    expect(f.session.read().phase).toBe('idle');
    expect(document.activeElement?.id).toBe('fishing-action');
    f.container.querySelector<HTMLButtonElement>('#fishing-action')!.click(); advance(60);
    expect(f.session.read().phase).toBe('waiting');
    f.container.querySelector<HTMLButtonElement>('#fishing-exit')!.click(); advance(8);
    expect(f.onExit).toHaveBeenCalledTimes(1);
    expect(f.onExit.mock.calls[0][0].view.lastExit.reason).toBe('cancelled');
    const outside = new KeyboardEvent('keydown', { code: 'KeyF', cancelable: true }); window.dispatchEvent(outside);
    expect(outside.defaultPrevented).toBe(false);
    f.session.enter(); advance(8);
    expect(f.session.read().phase).toBe('idle');
    const escape = new KeyboardEvent('keydown', { code: 'Escape', cancelable: true }); window.dispatchEvent(escape); advance(8);
    expect(escape.defaultPrevented).toBe(true);
    expect(f.onExit).toHaveBeenCalledTimes(2);
    expect(f.session.read().ledger).toMatchObject({ cancelled: 1, exits: 2, caught: 0, escaped: 0 });
    f.session.dispose(); f.session.dispose();
    expect(f.container.children).toHaveLength(0);
    expect(rendererState.instances[0].destroyed).toBe(1);
    expect(frames.size).toBe(0);
  });
  it('accepts a closed checkpoint in a new mount without repeating its exit callback', async () => {
    const first = await mount(); first.session.enter(); advance(8); first.session.exit(); advance(8);
    const receipt = first.onExit.mock.calls[0][0] as FishingExitReceipt; first.session.dispose();
    const onExit = vi.fn();
    const resumed = await mountFishingSession({ container: surface(), presentation: unitPresentation(), sessionId: 'park-stall-1', initialCheckpoint: receipt, onExit }); mounted.push(resumed);
    resumed.enter(); advance(8);
    expect(resumed.read().ledger.exits).toBe(1); expect(onExit).not.toHaveBeenCalled();
    resumed.exit(); advance(8); expect(onExit).toHaveBeenCalledTimes(1); expect(onExit.mock.calls[0][0].sequence).toBe(2);
  });
  it('rejects an unverified source and cleans partial mounts and aborts', async () => {
    const host = surface(); const bad = unitPresentation(); bad.renderSource.verified = false as true;
    await expect(mountFishingSession({ container: host, presentation: bad, sessionId: 'park-stall-1', onExit() {} })).rejects.toThrow('指定池塘');
    expect(rendererState.instances).toHaveLength(0);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    rendererState.fail = true;
    await expect(mountFishingSession({ container: host, presentation: unitPresentation(), sessionId: 'park-stall-1', onExit() {} })).rejects.toThrow('injected');
    expect(host.children).toHaveLength(0); expect(rendererState.instances[0].destroyed).toBe(1);
    expect(frames.size).toBe(0); expect(log).toHaveBeenCalledTimes(1);
    rendererState.fail = false;
    const controller = new AbortController(); controller.abort();
    await expect(mountFishingSession({ container: host, presentation: unitPresentation(), sessionId: 'park-stall-1', signal: controller.signal, onExit() {} })).rejects.toThrow('cancelled');
    expect(host.children).toHaveLength(0);
  });
  it('cleans an abort during model warm-up and a throwing scene return callback', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const controller = new AbortController();
    const presentation = { ...unitPresentation(), manifest: { entities: { actor: { Model3D: { modelKey: 'unit-only' } } } } };
    const pending = mountFishingSession({ container: surface(), presentation, sessionId: 'park-stall-1', signal: controller.signal, onExit() {} });
    await Promise.resolve(); await Promise.resolve();
    expect(frames.size).toBe(1); controller.abort();
    await expect(pending).rejects.toThrow('cancelled');
    expect(frames.size).toBe(0); expect(rendererState.instances[0].destroyed).toBe(1);
    const host = surface();
    const session = await mountFishingSession({ container: host, presentation: unitPresentation(), sessionId: 'park-stall-1', onExit() { throw Error('scene return failed'); } }); mounted.push(session);
    session.enter(); advance(8); session.exit();
    expect(() => advance(8)).toThrow('scene return failed');
    expect(host.children).toHaveLength(0); expect(frames.size).toBe(0);
    expect(rendererState.instances[1].destroyed).toBe(1); expect(log).toHaveBeenCalledTimes(2);
  });
  it('rejects immediately when asset loading hangs, then discards late completion', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let release!: (value: any) => void;
    vi.spyOn(ModelAssetLoader.prototype, 'load').mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const originalClear = AssetManager.prototype.clear;
    let lateClear!: () => void;
    const cleanedLateResult = new Promise<void>(resolve => { lateClear = resolve; });
    const clear = vi.spyOn(AssetManager.prototype, 'clear').mockImplementation(function (this: AssetManager) {
      originalClear.call(this);
      if (clear.mock.calls.length >= 2) lateClear();
    });
    const controller = new AbortController();
    const presentation = { ...unitPresentation(), assetIndex: { version: 1, assets: [{ id: 'unit-model', type: 'mesh', status: 'filled', description: 'unit fixture', path: '/never-served.glb' }] } };
    const pending = mountFishingSession({ container: surface(), presentation, sessionId: 'park-stall-1', signal: controller.signal, onExit() {} });
    let rejected = false; const settled = pending.catch(error => { rejected = /cancelled/.test(String(error)); });
    controller.abort(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(rejected).toBe(true); expect(rendererState.instances).toHaveLength(0); expect(clear).toHaveBeenCalledTimes(1);
    release({ handle: new ArrayBuffer(0), width: 0, height: 0 });
    await settled; await cleanedLateResult;
    expect(clear.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
