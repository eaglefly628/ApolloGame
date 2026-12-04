import { Engine } from '@runtime/engine.js';
import { parseManifest } from '@assembly/manifest.js';
import { AssetManager, ModelAssetLoader, ImageAssetLoader } from '@assets/index.js';
import type { AssetDescriptor } from '@assets/asset-types.js';
import { ThreeRenderer } from '@renderer/three-renderer.js';
import { appearanceFromFace, appearanceModelBytes } from './appearance-bridge.js';

type Entity = Record<string, unknown>;
type Home = {assets:AssetDescriptor[]; manifest:{entities:Record<string,Entity>}};

async function loadHome() {
  const selected = appearanceFromFace(new URLSearchParams(location.search));
  if (!selected) throw Error('Test fixture requires a confirmed title selection');
  const home: Home = await (await fetch('/__p0-r4-scene')).json();
  const townPlayer: Entity = await (await fetch('/__p0-town-player')).json();
  home.manifest.entities.player = {
    ...townPlayer,
    Transform:{x:.83,y:.38,rotation:0,scaleX:1,scaleY:1},
    Model3D:{modelKey:selected.modelKey,scale:1},
    AnimState3D:{clip:'idle',speed:1,loop:true},
  };
  delete home.manifest.entities.player.Bounds;
  delete home.manifest.entities.player.WorldUI3D;
  const model = new ModelAssetLoader();
  const image = new ImageAssetLoader();
  const assets = new AssetManager({async load(descriptor) {
    if (descriptor.kind !== 'model') return image.load(descriptor);
    const result = await model.load(descriptor);
    if (descriptor.key !== selected.modelKey) return result;
    return {...result, handle: appearanceModelBytes(selected, result.handle)};
  }});
  for (const item of home.assets) {
    if (typeof item.src === 'string' && item.src.startsWith('/art/')) assets.register({...item,src:'/__p0-r4'+item.src});
    else assets.register(item);
  }
  assets.register(selected.asset);
  await Promise.all([...home.assets.map(asset=>asset.key),selected.modelKey].map(key=>assets.load(key)));
  const engine = new Engine();
  engine.load(parseManifest(home.manifest));
  const renderer = new ThreeRenderer({width:960,height:640,assets,background:0xece4d5,dprCap:1});
  const owner=document.getElementById('stage')!;
  engine.attachRenderer(renderer,owner);
  engine.start();
  Object.assign(window,{p0Home:{
    stats:()=>renderer.readStats(),
    player:()=>engine.world.snapshot().player.Model3D,
  }});
}

void loadHome().catch(error=>Object.assign(window,{p0HomeError:String(error?.stack??error)}));
