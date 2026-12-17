// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountFishingSession, type FishingExitReceipt, type FishingSession } from '../../session.js';

const rendererState = vi.hoisted(() => ({ instances: [] as any[], fail: false }));
vi.mock('../../../../src/renderer/three-renderer.js', () => ({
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
});

import { KeyboardInputSource } from '../../../../src/net/host/local-input.js';
it('independent check: abort during prewarm cancels outstanding RAF and rejects mount promptly', async()=>{
 const controller=new AbortController();const p=unitPresentation();p.manifest.entities={model:{Model3D:{modelKey:'unit-only'}}} as any;
 let settled=false;const promise=mountFishingSession({container:surface(),presentation:p,sessionId:'abort-prewarm',signal:controller.signal,onExit(){}});
 promise.catch(()=>{settled=true;});
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 expect(frames.size).toBe(1);controller.abort();await Promise.resolve();await Promise.resolve();
 expect(rendererState.instances[0].destroyed).toBe(1);
 expect(frames.size).toBe(0);
 await expect(promise).rejects.toThrow('cancelled');expect(settled).toBe(true);
 console.log('[independent-repro] abort promptly disposed renderer, cancelled warmup RAF and rejected mount');
});
it('independent repro: concurrent street keyboard still receives F during fishing',async()=>{
 const street=new KeyboardInputSource('street-player',window,{KeyF:{action:'street.interact'}});
 try {const f=await mount();f.session.enter();advance(8);
 const event=new KeyboardEvent('keydown',{code:'KeyF',cancelable:true});window.dispatchEvent(event);
 const commands=street.commandsForTick(1);expect(event.defaultPrevented).toBe(true);expect(commands[0]?.actions?.[0].key).toBe('street.interact');
 console.log('[independent-repro] F reaches both fishing and still-enabled street keyboard source; caller must pause/remove street input');
 }finally{street.dispose();}
});

import { AssetManager, ModelAssetLoader } from '../../../../src/assets/index.js';
it('independent final check: asset-load abort promptly rejects and clears late results',async()=>{
 let release:any;const managers:AssetManager[]=[];const originalClear=AssetManager.prototype.clear;
 vi.spyOn(AssetManager.prototype,'clear').mockImplementation(function(this:AssetManager){managers.push(this);originalClear.call(this);});
 vi.spyOn(ModelAssetLoader.prototype,'load').mockImplementation(()=>new Promise(resolve=>{release=resolve;}));
 const controller=new AbortController();const p=unitPresentation() as any;
 p.assetIndex={version:1,assets:[{id:'pending-model',type:'mesh',status:'filled',description:'unit pending load',path:'/pending.glb'}]};
 let settled=false;const promise=mountFishingSession({container:surface(),presentation:p,sessionId:'abort-assets',signal:controller.signal,onExit(){throw Error('exit must not be delivered');}});
 promise.catch(()=>{settled=true;});await Promise.resolve();expect(release).toBeTypeOf('function');controller.abort();
 for(let i=0;i<10;i++)await Promise.resolve();
 expect(settled).toBe(true);await expect(promise).rejects.toThrow('cancelled');expect(rendererState.instances).toHaveLength(0);expect(frames.size).toBe(0);
 expect(managers.length).toBeGreaterThanOrEqual(1);
 release({handle:new ArrayBuffer(0),width:0,height:0});
 for(let i=0;i<12;i++)await Promise.resolve();
 expect(managers.length).toBeGreaterThanOrEqual(2);expect(managers[0].isLoaded('pending-model')).toBe(false);expect(rendererState.instances).toHaveLength(0);
 console.log('[independent-final] aborted asset mount promptly rejected without releasing loader; late result cleared and no renderer/exit created');
});
