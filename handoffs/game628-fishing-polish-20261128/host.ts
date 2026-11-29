// Local data host: input is queued; rules and presentation entities come from manifests.
import { Engine } from '../../src/runtime/engine.js';
import { parseManifest } from '../../src/assembly/manifest.js';
import { ThreeRenderer } from '../../src/renderer/three-renderer.js';
import { AssetManager, ImageAssetLoader, ModelAssetLoader } from '../../src/assets/index.js';
import { parseAssetIndex, registerAssetIndex, buildMaterialCatalog } from '../../src/assets/asset-index.js';
import { KeyboardInputSource } from '../../src/net/host/local-input.js';
import { QueuedInputSource } from '../../src/net/host/queued-input.js';
import { MultiInputSource } from '../../src/net/commands.js';
import { createWorldDataSource } from '../../src/engine/host/ui-data-source.js';
import { apolloBrocade, mountUI, resolveBindings, validateLayoutNode, type LayoutNode } from '../../src/ui/components/index.js';

import type { AnimState3D, GameFlow, Resource } from '../../src/engine/protocol/components.js';
import { readFishingView } from './fishing-view.mjs';

const animations: Record<string,{clip:string; speed:number; loop:boolean}> = {
  casting:{clip:'fish-cast',speed:1,loop:false},
  hooked:{clip:'fish-set',speed:1.6,loop:false},
  pull:{clip:'fish-reel',speed:2,loop:false},
  strain:{clip:'fish-reel',speed:2,loop:false},
  catch:{clip:'fish-land',speed:1,loop:false},
};
const holding = {clip:'fish-hold',speed:1,loop:true};

async function main() {
  const response = await fetch('/prototype.json');
  if (!response.ok) throw Error('河口试钓数据未载入。');
  const config = await response.json();
  if (new URLSearchParams(location.search).get('view') === 'front') {
    config.manifest.entities.camera.Camera3D.yaw = 1.62;
  }
  const layout = config.layout as LayoutNode;
  const issues = validateLayoutNode(layout);
  if (issues.length) throw Error(JSON.stringify(issues));
  if (!config.renderSource?.verified || config.renderSource.kind !== 'estuary') {
    throw Error('河口测试场景来源校验失败。');
  }
  const models = new ModelAssetLoader(), images = new ImageAssetLoader();
  const assets = new AssetManager({ load: descriptor => descriptor.kind === 'model' ? models.load(descriptor) : images.load(descriptor) });
  const index = parseAssetIndex(config.assetIndex);
  registerAssetIndex(assets, index);
  await Promise.all(index.assets.filter(a => a.status === 'filled' && a.type !== 'material').map(a => assets.load(a.id)));
  const queue = new QueuedInputSource('p1');
  // F is a global shortcut. Enter/Space remain the native button activation keys.
  const keys = new KeyboardInputSource('p1', window, { KeyF: { action: 'fishing.action' } });
  const engine = new Engine({ input: new MultiInputSource([keys, queue]) });
  engine.load(parseManifest(config.manifest));
  const source = createWorldDataSource(engine.world.readView());
  const theme = { ...apolloBrocade, ...config.theme };
  const ui = mountUI(document.getElementById('root')!, resolveBindings(layout, source), {}, theme, queue);
  const stage = document.getElementById('fishing-stage');
  if (!stage) throw Error('Missing LayoutNode render surface');
  const renderer = new ThreeRenderer({ width: stage.clientWidth, height: stage.clientHeight, assets, materials: buildMaterialCatalog(index), background: 0xd9e5dc, dprCap: 1.5, shadowMapSize: 1024 });
  engine.attachRenderer(renderer, stage);
  const off = engine.subscribe(() => {
    const phase=engine.world.getComponent<GameFlow>('fishing-flow','GameFlow')!.current;
    Object.assign(engine.world.getComponent<AnimState3D>('player','AnimState3D')!,animations[phase] ?? holding);
    ui.update(resolveBindings(layout,source));
  });
  Object.defineProperty(window,'fishingPreview',{value:()=>({
    flow:engine.world.getComponent<GameFlow>('fishing-flow','GameFlow'),
    caught:engine.world.getComponent<Resource>('fishing-caught','Resource')?.current,
    player:engine.world.getComponent<AnimState3D>('player','AnimState3D'),
    view:readFishingView(engine.world),
  })});
  engine.start();
  window.addEventListener('pagehide', () => { off(); engine.stop(); keys.dispose(); renderer.destroy(true); ui(); assets.clear(); }, { once: true });
}

void main().catch(error => {
  console.error('[fishing:load-reject]', error);
  mountUI(document.getElementById('root')!, {
    id: 'fishing-load-state', type: 'Screen', props: { center: true }, layout: { padding: 24 }, children: [
      { id: 'fishing-load-title', type: 'Label', props: { text: '钓鱼原型 · 场景待接入', size: 'xl', color: 'text' } },
      { id: 'fishing-load-message', type: 'Label', props: { text: String(error), color: 'text' } },
    ],
  }, {}, apolloBrocade);
});
