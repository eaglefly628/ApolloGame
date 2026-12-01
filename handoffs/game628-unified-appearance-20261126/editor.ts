import './workbench.css';
import backdrop from './ui-art/workshop-backdrop.svg?url';
import { Engine } from '@runtime/engine.js';
import { parseManifest } from '@assembly/manifest.js';
import { ThreeRenderer } from '@renderer/three-renderer.js';
import { AssetManager, ModelAssetLoader, ImageAssetLoader, type AssetDescriptor } from '@assets/index.js';
import { QueuedInputSource } from '@net/host/queued-input.js';
import type { Camera3D, Visibility } from '@engine/protocol/components.js';
import { mountUI, validateLayoutNode, apolloOnyx, type LayoutNode } from '@ui/components/index.js';
import { avatarLayout } from './avatar-layout.js';
import { readUiFlags } from './editor-scene-ui.js';
import { appearanceTheme } from './editor-appearance-theme.js';
import { AppearancePresentation, restoreAppliedAppearance } from './editor-appearance-presentation.js';
import { editorPaint } from './editor-paint.js';

type Framing = { minHalfHeight: number; minHalfWidth: number; pivotY: number };
type EditorConfig = {
  assets: AssetDescriptor[];
  manifest: { entities: Parameters<typeof restoreAppliedAppearance>[0] };
  uiConditions: Parameters<typeof readUiFlags>[1];
  layout: LayoutNode;
  framing: Framing;
  headFraming: Framing;
};

const root = document.getElementById('root')!;
async function main() {
  const response = await fetch('/appearance-preview/scenes/avatar-studio.json');
  if (!response.ok) throw Error(`Avatar scene load failed (${response.status})`);
  const config: EditorConfig = await response.json();
  const models = new ModelAssetLoader();
  const images = new ImageAssetLoader();
  const assets = new AssetManager({ load: descriptor => descriptor.kind === 'model' ? models.load(descriptor) : images.load(descriptor) });
  for (const asset of config.assets) assets.register({ ...asset, src: new URL(asset.src.replace(/^\//, ''), location.href).href });
  await Promise.all(config.assets.map(asset => assets.load(asset.key)));
  const avatars = config.assets.map(asset => asset.key).filter(key => /^avatar-[0-9]{4}$/.test(key));
  const input = new QueuedInputSource('p1');
  const engine = new Engine({ tickRate: 60, input });
  restoreAppliedAppearance(config.manifest.entities);
  engine.load(parseManifest(config.manifest));

  const appearance = new AppearancePresentation();
  const embedded = parent !== window;
  let full = true;
  let shownAvatar: string | undefined;
  let ready = false;
  let lastFlags = new Map<string, boolean>();
  const stageTree = (flags: ReadonlyMap<string, boolean>) => avatarLayout(config.layout, flags, full, embedded);
  const ui = mountUI(root, stageTree(lastFlags), {}, appearanceTheme, { enqueueAction(action, value) {
    if (action === 'avatar-ui.framing') {
      full = !full;
      fit();
      updateUi(true);
    } else if (action === 'avatar-ui.back' || action === 'avatar-ui.confirm') {
      if (embedded && (action === 'avatar-ui.back' || ready)) {
        parent.postMessage({ kind: 'game628-avatar-ui', action }, location.origin);
      } else if (!embedded && action === 'avatar-ui.back') {
        location.assign('/');
      }
    } else {
      input.enqueueAction(action, value);
    }
  } });

  const stage = document.getElementById('scene-stage')!;
  const surface = document.getElementById('scene-surface-0')!;
  const renderer = new ThreeRenderer({
    width: surface.clientWidth, height: surface.clientHeight, background: 0xece4d5,
    assets, dprCap: 2, shadowMapSize: 4096,
  });
  renderer.setBackgroundTexture(backdrop);
  const camera = engine.world.getComponent<Camera3D>('camera', 'Camera3D')!;

  function fit() {
    const framing = full ? config.framing : config.headFraming;
    camera.orthoSize = Math.max(framing.minHalfHeight, framing.minHalfWidth * stage.clientHeight / Math.max(1, stage.clientWidth));
    camera.pivotY = framing.pivotY;
    renderer.invalidate();
  }

  function updateUi(force = false) {
    const flags = new Map(readUiFlags(engine.world.readView(), config.uiConditions));
    flags.set('avatar.status.draft', ready && !flags.get('avatar.view.applied'));
    flags.set('avatar.status.applied', ready && flags.get('avatar.view.applied') === true);
    flags.set('avatar.model.loading', !ready);
    if (!force && flags.size === lastFlags.size && [...flags].every(([key, value]) => lastFlags.get(key) === value)) return;
    lastFlags = flags;
    const focused = document.activeElement;
    const focusedAction = focused instanceof HTMLButtonElement && root.contains(focused) ? focused.dataset.action : undefined;
    const tree = stageTree(flags);
    const issues = validateLayoutNode(tree);
    if (issues.length) throw Error(JSON.stringify(issues));
    ui.update(tree);
    for (const control of root.querySelectorAll<HTMLButtonElement>(
      '#appearance-tabs button,#face-picker-tabs button,#extras-picker-tabs button,button[id$="-selected"],button[id$="-available"]'
    )) {
      control.setAttribute('aria-pressed', String(Boolean(control.closest('[id$="-selected"]'))));
    }
    if (focusedAction && !focused?.isConnected) {
      root.querySelector<HTMLButtonElement>(`button[data-action="${CSS.escape(focusedAction)}"]`)?.focus({ preventScroll: true });
    }
  }

  let renderedAvatar: string | undefined;
  editorPaint.visit = (id, model) => {
    if (!id.startsWith('avatar-')) return;
    appearance.paint(id, model);
    renderedAvatar = id;
  };
  engine.attachRenderer({
    init: host => { if (host instanceof HTMLElement) renderer.init(host); },
    sync: world => {
      const selected = avatars.find(id => world.getComponent<Visibility>(id, 'Visibility')?.visible);
      renderedAvatar = undefined;
      appearance.update(world, ready);
      renderer.invalidate();
      renderer.sync(world);
      shownAvatar = renderedAvatar;
      ready = selected !== undefined && shownAvatar === selected;
    },
    destroy: () => renderer.destroy(),
  }, surface);
  const off = engine.subscribe(() => updateUi());
  const observer = new ResizeObserver(fit);
  observer.observe(stage);
  fit();
  engine.start();
  Object.defineProperty(window, 'apolloPrototype', { value: {
    snapshot: () => engine.world.snapshot(),
    shownAvatar: () => ready ? shownAvatar : undefined,
    stats: () => renderer.readStats(),
  } });
  addEventListener('pagehide', () => {
    off();
    observer.disconnect();
    editorPaint.visit = undefined;
    engine.stop();
    renderer.destroy();
    ui();
    assets.clear();
  }, { once: true });
}

void main().catch(error => {
  console.error('[avatar-editor:load]', error);
  mountUI(root, { id: 'failure', type: 'Screen', props: {}, children: [
    { id: 'message', type: 'Label', props: { text: '角色预览加载失败。请按 Esc 返回标题。', color: 'danger' } },
  ] }, {}, apolloOnyx);
});
