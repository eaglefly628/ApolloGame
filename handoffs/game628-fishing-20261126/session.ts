import { ThreeRenderer } from '../../src/renderer/three-renderer.js';
import { AssetManager, ImageAssetLoader, ModelAssetLoader } from '../../src/assets/index.js';
import { parseAssetIndex, registerAssetIndex, buildMaterialCatalog } from '../../src/assets/asset-index.js';
import { KeyboardInputSource } from '../../src/net/host/local-input.js';
import { createWorldDataSource } from '../../src/engine/host/ui-data-source.js';
import { apolloBrocade, mountUI, resolveBindings, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';
import type { Manifest } from '../../src/assembly/manifest.js';
import { createFishingSessionCore, type FishingCheckpoint, type FishingExitReceipt } from './session-core.js';
import layoutData from './ui/layout.json';
import themeData from './ui/theme.json';

export { FISHING_SESSION_PROTOCOL } from './session-core.js';
export type { FishingCheckpoint, FishingExitReceipt, FishingSessionView } from './session-core.js';
export interface FishingPresentation {
  renderSource: { kind: 'pond'; verified: true; source: string; sha256: string; evidence: string };
  manifest: Manifest;
  assetIndex: unknown;
  background?: number;
}
export interface FishingMountOptions {
  container: HTMLElement;
  presentation: FishingPresentation;
  sessionId: string;
  initialCheckpoint?: FishingCheckpoint;
  onExit: (receipt: FishingExitReceipt) => void;
  signal?: AbortSignal;
}

/** Mount into a scene-owned surface. No navigation or street mutations occur here. */
export async function mountFishingSession(options: FishingMountOptions) {
  const provenance = options.presentation?.renderSource;
  if (provenance?.kind !== 'pond' || provenance.verified !== true || !provenance.source || !provenance.evidence || !/^[a-f0-9]{64}$/i.test(provenance.sha256)) {
    throw Error('需要场景线提供指定池塘的真实来源、SHA256和核验记录。');
  }
  const layout = layoutData as LayoutNode;
  const issues = validateLayoutNode(layout);
  if (issues.length) throw Error(JSON.stringify(issues));
  const models = new ModelAssetLoader(), images = new ImageAssetLoader();
  const assets = new AssetManager({ load: descriptor => descriptor.kind === 'model' ? models.load(descriptor) : images.load(descriptor) });
  const index = parseAssetIndex(options.presentation.assetIndex);
  registerAssetIndex(assets, index);
  let keys: KeyboardInputSource | undefined;
  const core = createFishingSessionCore({
    sessionId: options.sessionId, presentation: options.presentation.manifest, initialCheckpoint: options.initialCheckpoint,
    input: { commandsForTick: tick => keys?.commandsForTick(tick) ?? [] },
  });
  let renderer: ThreeRenderer | undefined;
  let ui: ReturnType<typeof mountUI> | undefined;
  let off: (() => void) | undefined;
  let disposed = false, focused = false;
  const checkAbort = () => { if (disposed || options.signal?.aborted) throw Error('Fishing mount cancelled'); };
  const abortable = <T>(task: Promise<T>) => new Promise<T>((resolve, reject) => {
    const aborted = () => { options.signal?.removeEventListener('abort', aborted); reject(Error('Fishing mount cancelled')); };
    options.signal?.addEventListener('abort', aborted, { once: true });
    task.then(value => { options.signal?.removeEventListener('abort', aborted); resolve(value); }, error => { options.signal?.removeEventListener('abort', aborted); reject(error); });
    if (options.signal?.aborted) aborted();
  });
  const frame = () => new Promise<void>((resolve, reject) => {
    const aborted = () => { cancelAnimationFrame(id); options.signal?.removeEventListener('abort', aborted); reject(Error('Fishing mount cancelled')); };
    const id = requestAnimationFrame(() => { options.signal?.removeEventListener('abort', aborted); resolve(); });
    options.signal?.addEventListener('abort', aborted, { once: true });
  });
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    options.signal?.removeEventListener('abort', dispose);
    off?.(); keys?.dispose(); keys = undefined; core.dispose();
    renderer?.destroy(); ui?.(); assets.clear();
  };
  options.signal?.addEventListener('abort', dispose, { once: true });
  try {
    checkAbort();
    const loading = Promise.all(index.assets.filter(asset => asset.status === 'filled' && assets.has(asset.id)).map(async asset => {
      try { await assets.load(asset.id); }
      finally { if (disposed) assets.clear(); } // Discard late completions; this does not cancel network requests.
    }));
    await abortable(loading);
    checkAbort();
    const source = createWorldDataSource(core.engine.world.readView());
    ui = mountUI(options.container, resolveBindings(layout, source), {}, { ...apolloBrocade, ...themeData }, {
      enqueueAction(name) {
        if (disposed) return;
        if (name === 'fishing.action') core.action();
        if (name === 'fishing.exit') core.exit();
      },
    });
    const stage = options.container.querySelector<HTMLElement>('#fishing-stage');
    if (!stage) throw Error('Missing LayoutNode fishing-stage surface');
    renderer = new ThreeRenderer({ width: stage.clientWidth, height: stage.clientHeight, assets, materials: buildMaterialCatalog(index), background: options.presentation.background ?? 0xd9e5dc, dprCap: 1.5, shadowMapSize: 1024 });
    core.engine.attachRenderer(renderer, stage);
    // Prewarm models while the scene retains its own surface and the simulation is stopped.
    const expectedModels = Object.values(options.presentation.manifest.entities).filter(entity => entity.Model3D && (entity.Visibility as { visible?: boolean } | undefined)?.visible !== false).length;
    const deadline = performance.now() + 10000;
    while (renderer.readStats().models < expectedModels) {
      checkAbort();
      if (performance.now() > deadline) throw Error('Fishing model warm-up timed out');
      await frame();
      checkAbort();
      renderer.sync(core.engine.world.readView());
    }
    off = core.engine.subscribe(() => {
      ui?.update(resolveBindings(layout, source));
      const view = core.read();
      if (view.active && !focused) {
        focused = true;
        options.container.querySelector<HTMLButtonElement>('#fishing-action')?.focus({ preventScroll: true });
      }
      const receipt = core.takeExit();
      if (receipt) {
        core.engine.stop();
        keys?.dispose(); keys = undefined; focused = false;
        // The scene saves this closed checkpoint and restores its own stall surface.
        try { options.onExit(receipt); }
        catch (error) { dispose(); console.error('[fishing:exit-handler-reject]', String(error)); throw error; }
      }
    });
    return {
      enter() {
        if (disposed) return;
        keys ??= new KeyboardInputSource('p1', options.container.ownerDocument.defaultView ?? window, { KeyF: { action: 'fishing.action' }, Escape: { action: 'fishing.exit' } });
        core.enter(); core.engine.start();
      },
      action: core.action, exit: core.exit, read: core.read, checkpoint: core.checkpoint, dispose,
    };
  } catch (error) {
    dispose();
    console.error('[fishing:mount-reject]', String(error));
    throw error;
  }
}
export type FishingSession = Awaited<ReturnType<typeof mountFishingSession>>;
