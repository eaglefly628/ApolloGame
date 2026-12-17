import {LIFE_THEME} from './theme.js';
import policy from './runtime-policy.json';
import {createLifeRuntime} from './life-runtime.js';
import {mountLifeHost} from './life-host.js';
import {doorSpawn} from './display.js';
import {GamepadInputSource} from '../../src/net/host/gamepad-input.js';
import {TouchInputSource} from '../../src/net/host/touch-input.js';
import {install, interactionUi, roomConfig, roomNames, entrancePose} from './world-interaction.js';
import {SnowFootprints} from './snow-footprints.js';
import {bindSprint} from './sprint.js';
import {BlockCamera} from './block-camera.js';
// Apollo manifest host: rules remain JSON; loading, input and render-only transitions live here.
import './face-studio.css';
import {dressFaceStudio,faceSkins} from './face-style.js';
import {Engine} from '../../src/runtime/engine.js';
import {parseManifest} from '../../src/assembly/manifest.js';
import {ThreeRenderer} from '../../src/renderer/three-renderer.js';
import {AssetManager,ModelAssetLoader,ImageAssetLoader} from '../../src/assets/index.js';
import {KeyboardInputSource} from '../../src/net/host/local-input.js';
import {QueuedInputSource} from '../../src/net/host/queued-input.js';
import {applyRawActions,MultiInputSource} from '../../src/net/commands.js';
import {mountUI,validateLayoutNode,apolloOnyx} from '../../src/ui/components/index.js';
import type {Camera3D,Transform,Transform3D} from '../../src/engine/protocol/components.js';
import {sceneLayout,SceneCompositor} from './transition-layout.js';
import {RenderEnvironment,type EnvironmentSpec} from './environment.js';
import {CharacterPresentation} from './character-presentation.js';
import {readConfirmedFace} from './face-handoff.js';
import {decodeAvatar} from './avatar-handoff.js';
import {addStreetClips} from './avatar-motion.js';
import {selectStreetFace} from './street-face.js';
import streetFace from './street-face-assets.json';

const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
const delay=(ms:number)=>new Promise<void>(resolve=>window.setTimeout(resolve,ms));
const BLEND_MS=320;
async function main(){
 const configs=new Map<string,Promise<any>>(),errors:string[]=[];
 window.addEventListener('error',e=>errors.push(e.message));
 window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const search=new URLSearchParams(location.search);
 const life=await createLifeRuntime({features:policy.features,now:()=>Date.now(),realDate:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())});
 const faceData=search.get('faceData');
 const referrer=document.referrer?new URL(document.referrer):undefined;
 const profile=search.get('profile')??(referrer?.origin===location.origin?referrer.searchParams.get('profile'):null)??'default';
 if(!/^[a-z0-9-]+$/.test(profile))throw Error('Invalid entry profile ID');
 const weatherProfiles=fetch('/weather-cases/index.json').then(response=>{
  if(!response.ok)throw Error('Weather case index is unavailable');
  return response.json() as Promise<Record<string,Record<string,string>>>;
 });
 const selection=search.get('face');
 const avatar=selection?.startsWith('v2.')?decodeAvatar(selection):undefined;
 if(avatar&&search.getAll('face').length!==1)throw Error('Duplicate avatar selection');
 const confirmedFace=avatar?undefined:readConfirmedFace(search);
 const selectedKey=avatar?`${streetFace.modelKey}.${selection}`
   :confirmedFace&&`${streetFace.modelKey}.face-v1-${confirmedFace}`;
 const models=new ModelAssetLoader(),images=new ImageAssetLoader();
 const assets=new AssetManager({load:async descriptor=>{
  if(descriptor.kind!=='model')return images.load(descriptor);
  const asset=await models.load(descriptor);
  if(confirmedFace && descriptor.key===selectedKey){
   return {...asset,handle:selectStreetFace(asset.handle,confirmedFace)};
  }
  if(avatar&&descriptor.key===selectedKey)return {...asset,handle:addStreetClips(asset.handle)};
  return asset;
 }});
 async function configFor(name:string){
  if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid scene name');
  if(!configs.has(name))configs.set(name,(async()=>{
   const sceneData=name==='face-studio'&&faceData?faceData:name;
   if(!/^[a-z0-9-]+$/.test(sceneData))throw Error('Invalid face scene data ID');
   const overrides=(await weatherProfiles)[profile];
   const override=overrides&&Object.hasOwn(overrides,sceneData)?overrides[sceneData]:undefined;
   if(override&&!/^\/weather-cases\/[a-z0-9-]+\/scenes\/[a-z0-9-]+\.json$/.test(override))throw Error('Invalid weather scene path');
   let c;
   if(Object.hasOwn(roomNames,name)) c=roomConfig(name,await configFor('crowd-street'));
   else {
    const r=await fetch(override??`/scenes/${sceneData}.json`);if(!r.ok)throw Error(`Scene missing: ${sceneData}`);
    c=await r.json();
   }
   const issues=validateLayoutNode(c.layout);if(issues.length)throw Error(JSON.stringify(issues));
   const player=c.manifest.entities[streetFace.entity]?.Model3D;
   if(selectedKey && player?.modelKey===streetFace.modelKey){
    player.modelKey=selectedKey;
    const src=avatar
      ? `/appearance-preview/art/face-studio-20261120/avatar-${avatar.body}.gltf`
      : streetFace.faceBank;
    c.assets.push({kind:'model',key:selectedKey,src});
   }
   if(name==='crowd-street'&&c.manifest.entities['shopkeeper-1']){
    // Borrow an existing female pedestrian appearance for Guilan; stable identity is explicit in life-runtime.
    c.manifest.entities['shopkeeper-1'].Model3D={modelKey:'street-pedestrian-2',scale:1};
    c.manifest.entities['shopkeeper-1'].AnimState3D={clip:'idle',speed:1,loop:true};
   }
   for(const a of c.assets)if(!assets.has(a.key))assets.register(a);
   await Promise.all(c.assets.map((a:any)=>assets.load(a.key)));return c;
  })().catch(e=>{configs.delete(name);throw e;}));
  return configs.get(name)!;
 }
 const requestedPage = search.get('scene') ?? 'reference-walk';
 const page = requestedPage === 'reference-walk' ? 'crowd-street' : requestedPage;
 const shop=search.get('shop')??'bakery';
 const initialSpawn=page==='crowd-street'&&shop&&Object.hasOwn(doorSpawn,shop)?doorSpawn[shop]:undefined;
 const initial = await configFor(page);
 const embeddedFace = page === 'face-studio' && window.parent !== window;
 if(embeddedFace){
   document.documentElement.dataset.entryEmbedded='face';
   dressFaceStudio(initial.layout);
   // The composed paper backdrop replaces the editor sky sphere only.
   delete initial.manifest.entities.sky?.Sky3D;
 }
 const faceParts=['eyes','brows','nose','mouth'] as const;
 const pressed=new Map<string,string>();
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
 function syncFaceControls(view:View){
   if(!embeddedFace||view.page!=='face-studio')return;
   for(const part of faceParts){
     const selected=view.engine.world.getComponent<{type:'State';current:string}>(`state-${part}`,'State')?.current;
     if(!selected||pressed.get(part)===selected)continue;
     const hadSelection=pressed.has(part);
     pressed.set(part,selected);
     for(let option=0;option<3;option++){
       const button=document.getElementById(`${part}-${option}`);
       if(!button)continue;
       const active=selected===String(option);
       button.setAttribute('aria-pressed',String(active));
       button.style.borderImageSource=`url("${active?faceSkins.olive:faceSkins.cream}")`;
       if(active&&hadSelection&&!reducedMotion.matches){
         button.getAnimations().forEach(animation=>animation.cancel());
         button.animate([{transform:'scale(.96)'},{transform:'scale(1.045)',offset:.55},{transform:'scale(1)'}],
           {duration:210,easing:'ease-out'});
       }
     }
   }
 }
 type View={page:string;config:any;slot:number;engine:Engine;renderer:ThreeRenderer;keys:KeyboardInputSource;sprint?:ReturnType<typeof bindSprint>;queue:QueuedInputSource;enabled:boolean;blocked:Set<string>;environment?:RenderEnvironment;snowFootprints?:SnowFootprints;characters?:CharacterPresentation;blockCamera?:BlockCamera;frontSceneryVisible?:boolean;blockLocation?:string;off:()=>void};
 let active:View,transitioning=false,stopped=false;
 const views=new Set<View>();
 const navigation={};
 const ui=mountUI(document.getElementById('root')!,sceneLayout(initial.layout),navigation,LIFE_THEME,{enqueueAction:(name,value)=>{if(!active?.enabled)return;const target=active.config.links[name];if(target){void switchScene(target);return;}if(!active.characters?.select(name,performance.now()))active.queue.enqueueAction(name,value);}});
 const stage=document.getElementById('scene-stage')!;
 const touch=new TouchInputSource('p1',stage,{mode:'drag',deadZone:6,range:52});
 const pad=new GamepadInputSource('p1',0,{
   12:{dy:-1},13:{dy:1},14:{dx:-1},15:{dx:1},
   0:{action:'confirm'},1:{action:'cancel'},
 });
 stage.tabIndex=0;
 let returnPose: {x:number;y:number}|undefined;
 const interactionBlocked=()=>stopped||transitioning||document.querySelector<HTMLDialogElement>('#life-dialog')?.open||document.getElementById('root')!.inert||
   (parent!==window && parent.document.getElementById('entry')?.dataset.overlay==='true');
 const interaction=interactionUi(document.getElementById('world-prompt')!,document.querySelector<HTMLDialogElement>('#world-modal')!,
   ()=>active,point=>{
    if(!point.destination || !active) return;
    if(point.action==='enter') returnPose=entrancePose(active.engine.world);
    void switchScene(point.destination,undefined,point.action==='exit'?returnPose:undefined);
   },interactionBlocked,life,async()=>{await switchScene('crowd-street',undefined,doorSpawn.bakery);});
 const lifeUi=mountLifeHost(life,async()=>{await switchScene('crowd-street',undefined,doorSpawn.bakery);});
 if(search.get('qa')==='1')Object.assign(window,{game628Life:{read:()=>life.read(),flush:()=>life.flush(),dispatch:(kind:string,arg?:any)=>life.dispatch(kind,arg)}});
 const compositor=new SceneCompositor([0,1].map(slot=>document.getElementById(`scene-surface-${slot}`)!),0);
 function setPresentationComponent(v:View,item:any){
  if(item.type!=='AnimState3D'){console.error('[presentation:reject]',item.type);throw Error('Presentation accepts AnimState3D overrides only');}
  v.engine.world.addComponent(item.entity,{...item.value,type:'AnimState3D'});
 }
 function present(v:View,spec:any){
  for(const p of spec.paths??[]){
   const t=v.engine.world.getComponent<Transform>(p.entity,'Transform')!,first=p.from??[t.x,p.height??0,t.y];
   v.engine.world.addComponent(p.entity,{type:'Transform3D',x:first[0],y:first[1],z:first[2]} as Transform3D);
   v.engine.world.addComponent(p.entity,{type:'Path3D',points:[first,...p.points],duration:spec.durationMs/1000,loop:'none',mode:'smooth',faceDir:p.faceDir??false});
  }
  for(const item of spec.components??[])setPresentationComponent(v,item);
  if(spec.camera)Object.assign(v.engine.world.getComponent<Camera3D>('camera','Camera3D')!,spec.camera);
 }
 function finish(v:View,spec:any){
  for(const p of spec.paths??[]){v.engine.world.removeComponent(p.entity,'Path3D');v.engine.world.removeComponent(p.entity,'Transform3D');}
  for(const item of spec.restore??[])setPresentationComponent(v,item);
 }
 function holdArrival(v:View,previous:View){
  const spec=v.config.arrival;if(!spec)return;
  for(const p of spec.paths??[]){
   const from=p.from,previousPose=previous.engine.world.getComponent<Transform3D>(p.entity,'Transform3D');
   v.engine.world.addComponent(p.entity,{type:'Transform3D',x:from[0],y:from[1],z:from[2],rotY:previousPose?.rotY??0} as Transform3D);
  }
  // Match the doorway camera before blending; only pull out after the old view has retired.
  for(const item of spec.components??[])setPresentationComponent(v,{...item,value:{...item.value,speed:0}});
  if(spec.camera)Object.assign(v.engine.world.getComponent<Camera3D>('camera','Camera3D')!,spec.camera);
 }
 function fit(v: View,publishLocation=false) {
  const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
  const camera = v.engine.world.getComponent<Camera3D>('camera', 'Camera3D')!;
  if(v.blockCamera){
   const p=v.engine.world.getComponent<Transform>('player','Transform')!;
   const visible=v.blockCamera.showFrontScenery(p.y);
   if(visible!==v.frontSceneryVisible){
    v.frontSceneryVisible=visible;
    for(const id of v.config.streetsBlock.frontScenery){
     if(visible)v.engine.world.removeComponent(id,'Visibility');
     else v.engine.world.addComponent(id,{type:'Visibility',visible:false});
    }
   }
   const place=v.blockCamera.update(p,camera,Math.max(.5,aspect),performance.now());
   if(publishLocation && v===active && place!==v.blockLocation){
    v.blockLocation=place;
    const panel=v.config.layout.children.find((child:any)=>child.id==='performance-menu');
    const label=panel?.children.find((child:any)=>child.id==='block-location');
    if(label&&label.props.text!==place){label.props.text=place;ui.update(sceneLayout(v.config.layout));}
    stage.dataset.streetLocation=place;
   }
   return;
  }
  const framing = v.config.wideStreetFrame;
  if (framing) {
   // The scene data provides a safe side-on frame. The host converts its
   // world-space width to vertical FOV for the actual world viewport.
   Object.assign(camera, v.config.manifest.entities.camera.Camera3D);
   if (aspect >= framing.minimumAspect) {
    const halfHeight = Math.max(framing.minimumHalfHeight, framing.halfWidth / aspect);
    Object.assign(camera, {
     mode: 'orbit', yaw: 0, pitch: framing.pitch, distance: framing.distance,
     pivotX: framing.centerX, pivotY: framing.centerY, pivotZ: framing.centerZ,
     fov: 2 * Math.atan(halfHeight / framing.distance) * 180 / Math.PI,
    });
   }
  } else if (v.config.framing) {
   const f = v.config.framing;
   camera.orthoSize = Math.max(f.minHalfHeight, f.minHalfWidth / aspect);
  }
 }
 function completeFrame(renderer:ThreeRenderer,container:HTMLElement,expected:number){
  const canvas=container.querySelector('canvas');
  const stats=renderer.readStats();
  return !!canvas && canvas.width>0 && canvas.height>0 &&
    container.clientWidth>0 && container.clientHeight>0 &&
    stats.models>=expected && stats.rendered && stats.drawCalls>0 && stats.triangles>0;
 }
 async function finishFirstDraw(container:HTMLElement,deadline:number){
  const gl=container.querySelector('canvas')?.getContext('webgl2');
  const fence=gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!gl||!fence)throw Error('Street frame could not be submitted');
  gl.flush();
  try{
   while(true){
    const result=gl.clientWaitSync(fence,0,0);
    if(result===gl.ALREADY_SIGNALED||result===gl.CONDITION_SATISFIED)break;
    if(result===gl.WAIT_FAILED||gl.isContextLost()||stopped||performance.now()>deadline)throw Error('Street frame did not finish');
    await frame();
   }
  }finally{gl.deleteSync(fence);}
 }
 function dispose(v:View){v.enabled=false;v.off();v.keys.dispose();v.sprint?.dispose();v.engine.stop();v.renderer.destroy();views.delete(v);}
 async function createView(name:string,slot:number,inherited?:RenderEnvironment,spawn?:{x:number;y:number}):Promise<View>{
  const config=await configFor(name),blueprint=parseManifest(config.manifest),queue=new QueuedInputSource('p1');
  if(spawn) {
   blueprint.entities.player={...blueprint.entities.player,
    Transform:{...blueprint.entities.player.Transform,...spawn},
    FaceDir:{x:0,y:spawn===initialSpawn?-1:1}};
  } else blueprint.entities.player={...blueprint.entities.player};
  install(blueprint,name);
  let v:View;
  let input:MultiInputSource;
  const engine=new Engine({tickRate:60,input:{commandsForTick:tick=>{const commands=input.commandsForTick(tick);if(v?.enabled && !interactionBlocked()){v.sprint?.update(commands.some(command => command.playerId === "p1" && !!(command.move.dx || command.move.dy)));for(const command of commands)for(const action of command.actions??[])if(action.key)v.characters?.select(action.key,performance.now());return commands;}return [];}}});engine.load(blueprint);
  const environmentSpec:EnvironmentSpec|undefined=config.environment;
  const inheritedInput=environmentSpec&&inherited?.inheritedInput(environmentSpec);
  if(inheritedInput){
   applyRawActions(engine.world,[{playerId:'p1',tick:1,move:{dx:0,dy:0},actions:[{source:'p1',key:inheritedInput,phase:'action'}]}]);
   engine.world.tick();
   applyRawActions(engine.world,[]);
  }
  const keys=new KeyboardInputSource('p1',window,config.keys);input=new MultiInputSource([keys,queue,{
   commandsForTick(tick){
    if(active!==v || !v.enabled)return [];
    if(interactionBlocked()){touch.reset();pad.commandsForTick(tick);return [];}
    const moves=pad.commandsForTick(tick);
    for(const command of moves)for(const action of command.actions??[]){
      if(action.key)interaction.gamepad(action.key);
    }
    return [...touch.commandsForTick(tick),...moves.map(({playerId,move})=>({playerId,tick,move}))];
   },
  }]);
  const container=document.getElementById(`scene-surface-${slot}`)!;
  let renderer:ThreeRenderer;
  try{renderer=new ThreeRenderer({width:container.clientWidth,height:container.clientHeight,assets,background:embeddedFace&&name==='face-studio'?0xe8d4b6:0xece4d5,dprCap:config.quality==='reference'?2:1.5,shadowMapSize:config.quality==='reference'?4096:1024});}
  catch(error){keys.dispose();throw error;}
  if(embeddedFace&&name==='face-studio')renderer.setBackgroundTexture(faceSkins.backdrop);
  v={page:name,config,slot,engine,renderer,keys,sprint:bindSprint(engine.world,window),queue,blockCamera:config.streetsBlock?new BlockCamera(config.streetsBlock):undefined,enabled:false,blocked:new Set(),off:()=>{}};views.add(v);fit(v);
  try{
   if(environmentSpec)v.environment=new RenderEnvironment(engine.world,environmentSpec);
   if(config.snowTracks)v.snowFootprints=new SnowFootprints(engine.world,config.snowTracks);
   if(config.characters)v.characters=new CharacterPresentation(engine.world,config.characters);
   engine.attachRenderer(renderer,container);
   v.off=engine.subscribe(()=>{v.environment?.update(performance.now());v.characters?.update(performance.now());if(v.blockCamera)fit(v,true);if(v!==active||transitioning||!v.enabled)return;
    interaction.update(v);
    if(!life.busy()&&life.context().location!==v.page)void life.setLocation(v.page);
    if(v.snowFootprints&&v.environment){
     v.snowFootprints.select(v.environment.current);
     v.snowFootprints.update(performance.now());
     stage.dataset.snowFootprints=String(v.snowFootprints.count);
    }
    syncFaceControls(v);for(const route of config.routes??[]){if(!v.blocked.has(route.flagEntity)&&engine.world.getComponent<{type:'Flag';active:boolean}>(route.flagEntity,'Flag')?.active){void switchScene(route.scene,route);break;}}});
   engine.start();
   const expected=Object.values(config.manifest.entities).filter((e:any)=>e.Model3D&&e.Visibility?.visible!==false).length,deadline=performance.now()+8000;
   do{await frame();if(stopped)throw Error('Preview closed');if(performance.now()>deadline)throw Error(`Model warm-up timed out: ${name}`);}while(!completeFrame(renderer,container,expected));
   if(!active)await finishFirstDraw(container,deadline);
   await frame();await frame();
  }catch(e){dispose(v);throw e;}
  console.info('[scene:ready]',name,{models:renderer.readStats().models,slot});return v;
 }
 function prefetch(_v:View){
  // This vertical slice exposes only the street and bakery; don't fetch unrelated demo worlds.
 }
 async function arrival(v:View){
  const spec=v.config.arrival;if(!spec){v.enabled=true;return;}
  present(v,spec);await delay(80);if(stopped)return;
  Object.assign(v.engine.world.getComponent<Camera3D>('camera','Camera3D')!,spec.cameraAfter);
  await delay(spec.durationMs+30-80);if(stopped)return;
  finish(v,spec);v.enabled=true;console.info('[scene:arrival]',v.page);
 }
 async function switchScene(name:string,route?:any,spawn?:{x:number;y:number}){
  if (name === 'reference-walk') name = 'crowd-street';
  if (name === active.page && !route && name === 'crowd-street') return;
  if(transitioning||stopped)return;
  transitioning=true;const previous=active;previous.enabled=false;let next:View|undefined;
  try{
   if(route){present(previous,route.departure);console.info('[scene:departure]',previous.page,name);}
   const prepared=createView(name,1-previous.slot,previous.environment,spawn);
   [next]=await Promise.all([prepared,delay(route?.departure.durationMs??0)]);
   if(stopped){dispose(next);return;}
   previous.engine.stop();holdArrival(next,previous);await frame();await frame();
   ui.update(sceneLayout(next.config.layout));await compositor.blend(previous.slot,next.slot,BLEND_MS);
   await arrival(next);
   if(stopped)return;
   // Commit only after the incoming motion has completed; keep the previous framebuffer for rollback.
   active=next;
   stage.dataset.interactionScene=name;
   stage.focus({preventScroll:true});
   search.set('scene',name);
   history.replaceState(null,'',`?${search}`);
   dispose(previous);
   console.info('[scene:seamless]',previous.page,name,{documentRetained:true,opaqueBackgroundRetained:true});prefetch(next);
  }catch(e){
   if(next&&next!==active)dispose(next);
   if(!stopped){
    if(route){previous.blocked.add(route.flagEntity);finish(previous,route.departure);Object.assign(previous.engine.world.getComponent<Camera3D>('camera','Camera3D')!,previous.config.manifest.entities.camera.Camera3D);}
    previous.enabled=true;previous.queue.enqueueAction('interaction.cancel');previous.engine.start();compositor.show(previous.slot);
    const fallback=sceneLayout(previous.config.layout),footer=fallback.children?.find(n=>n.id==='footer'),message=footer?.children?.find(n=>n.id==='instructions');
    if(message)message.props={...message.props,text:'暂时未能换街，仍可在当前街行走；点上方「街坊行走」重新进入。'};
    ui.update(fallback);errors.push(String(e));console.error('[scene:transition-rejected]',name,e);
   }
  }finally{transitioning=false;}
 }
 if(page==='crowd-street'){
  for(const id of ['player','reference-street']){
   const entity=initial.manifest.entities[id];
   if(!entity?.Model3D||entity.Visibility?.visible===false)throw Error('Missing visible street model: '+id);
  }
 }
 active=await createView(page,0,undefined,initialSpawn);
 stage.dataset.interactionScene=page;
 let resizeFrame=0;
 const observer=new ResizeObserver(()=>{
  if(resizeFrame)return;
  resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;for(const v of views)fit(v);});
 });
 observer.observe(stage);
 await arrival(active);syncFaceControls(active);prefetch(active);
 Object.defineProperty(window,'apolloPrototype',{value:{snapshot:()=>active.engine.world.snapshot(),action:(name:string)=>{if(active.enabled)active.queue.enqueueAction(name);},stats:()=>active.renderer.readStats(),errors:()=>[...errors],config:()=>structuredClone(active.config),position:()=>structuredClone(active.engine.world.getComponent<Transform>('player','Transform')),camera:()=>structuredClone(active.engine.world.getComponent<Camera3D>('camera','Camera3D'))}});
 document.documentElement.dataset.firstSceneFrame=page;
 window.dispatchEvent(new Event('game628-entry-frame'));
 const dateTimer=window.setInterval(()=>{const realDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(!life.busy()&&life.read().realDate!==realDate)void life.dispatch('real-date',{realDate});},60000);
 window.addEventListener('pagehide',()=>{clearInterval(dateTimer);stopped=true;observer.disconnect();cancelAnimationFrame(resizeFrame);for(const v of [...views])dispose(v);interaction.dispose();lifeUi.dispose();life.dispose();touch.dispose();pad.dispose();ui();assets.clear();});
}
void main().catch(e=>{console.error('[prototype-load]',e);window.dispatchEvent(new Event('game628-entry-failed'));mountUI(document.getElementById('root')!,{id:'failure',type:'Screen',props:{},children:[{id:'message',type:'Label',props:{text:String(e),color:'danger'}}]}, {},apolloOnyx);});
