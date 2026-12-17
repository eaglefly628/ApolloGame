/** Test surface: production renderer, closed scene data, existing player for scale. No game/host mutation. */
import{World}from'../../../src/engine/core/world.js';
import{ThreeRenderer}from'../../../src/renderer/three-renderer.js';
import{AssetManager}from'../../../src/assets/asset-manager.js';
import{parseAssetIndex,registerAssetIndex}from'../../../src/assets/asset-index.js';
import{createAnimationDriver,stepAnimationDriver}from'../../../src/engine/animation/driver.js';
import{BUG_NET_DRIVER}from'../net-motion.js';
import scene from'./scene.json';import camera from'./camera.json';import light from'./light.json';import anchors from'./anchors.json';
const assets=new AssetManager({load:async d=>({handle:await(await fetch(d.src)).arrayBuffer(),width:0,height:0})});
registerAssetIndex(assets,parseAssetIndex(await(await fetch('/art/garden/index.json')).json()));
registerAssetIndex(assets,parseAssetIndex(await(await fetch('/art/bug-net-index-v2.json')).json()));
await Promise.all([assets.load('garden/static-v5r3'),assets.load('bug/traveler-net-v2')]);
const world=new World();
function add(id:string,components:Record<string,unknown>){world.createEntity(id);for(const[type,value]of Object.entries(components))world.addComponent(id,{...(value as object),type});}
for(const[id,components]of Object.entries({...scene.entities,...light.entities,camera}))add(id==='Camera3D'?'camera':id,id==='Camera3D'?{Camera3D:components}:components);
add('player',{Transform3D:{x:anchors.spawn.x,y:0,z:anchors.spawn.z},Model3D:{modelKey:'bug/traveler-net-v2'},AnimationDriver3D:BUG_NET_DRIVER});
world.addComponent('player',stepAnimationDriver(BUG_NET_DRIVER,createAnimationDriver(BUG_NET_DRIVER),{commands:[{seq:1,op:'play',state:'net-ready'},{seq:2,op:'pause'}]}).playback);
const renderer=new ThreeRenderer({width:1600,height:900,assets,dprCap:1,shadowMapSize:2048,background:0xc8d1b0});renderer.init(document.getElementById('stage')!);
let lastRendered:ReturnType<ThreeRenderer['readStats']>|undefined;
Object.assign(window,{gardenAudit:{camera:(value:object)=>world.addComponent('camera',{type:'Camera3D',...camera.Camera3D,...value}),ready:()=>!!(renderer as any).models.instance('garden-static'),stats:()=>lastRendered??renderer.readStats()}});
function frame(){renderer.sync(world);const stats=renderer.readStats();if(stats.rendered)lastRendered=stats;requestAnimationFrame(frame)}requestAnimationFrame(frame);
