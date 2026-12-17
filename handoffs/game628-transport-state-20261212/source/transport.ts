import {bindBicycle,bicycleId} from './bicycle.js';
import {drawBicycle,restoreRidePose} from './ride-pose.mjs';
import {steeringCapability} from '@skills/tier2/steering.js';
import {parseAssetIndex,registerAssetIndex} from '@assets/asset-index.js';
const bindings=new WeakMap<object,ReturnType<typeof installTransport>>();
export function registerRideAssets(assets:any){registerAssetIndex(assets,parseAssetIndex({version:1,assets:[{id:'baked-rideable-bicycle',type:'mesh',status:'filled',path:'/art/rideable/bicycle.glb',description:'原骑行候选单车',spec:{scale:1,genCollision:'none'},source:'handoffs/game628-bicycle-20261126/bicycle.glb',license:'ApolloGame existing internal candidate'}]}),'');}
export function installTransport(world:any,renderer:any,ports:any){
 for(const system of steeringCapability.systems)world.addSystem(system);
 const bike=bindBicycle(world)!;if(!bike)throw Error('Original bicycle entities missing');
 const events:any[]=[];let prior='',sequence=0,disposed=false;const pending:string[]=[];
 const hardBlocked=()=>ports.blocked()||ports.place()!=='street'||ports.bus().aboard||ports.bus().crossing||document.visibilityState!=='visible';
 const blocked=()=>hardBlocked()||!!ports.saving?.();
 const cancelPending=()=>{pending.length=0;};const onVisibility=()=>{if(document.visibilityState!=='visible')cancelPending();};
 document.addEventListener('visibilitychange',onVisibility);window.addEventListener('blur',cancelPending);
 function read(){const bus=ports.bus();return {owner:'game628-unified-host',entityId:'player',modelKey:world.getComponent('player','Model3D').modelKey,mode:bus.crossing?bus.crossing==='board'?'boarding':'alighting':bus.aboard?'bus':bike.mounted?'cycling':'walking',blocked:!!blocked(),bicycle:bike.snapshot(),bus,events:structuredClone(events)};}
 function record(){const state=read();if(state.mode!==prior){events.push({id:'transport:'+ ++sequence,tick:world.getVersion(),from:prior||null,to:state.mode,entityId:'player',modelKey:state.modelKey});prior=state.mode;if(events.length>100)events.shift();}}
 function action(name:string){
  if(!name.startsWith('transport-bicycle-'))return false;
  if(hardBlocked())return true;
  if(!bike.mounted&&Math.hypot(world.getComponent('player','Transform').x-world.getComponent(bicycleId,'Transform').x,world.getComponent('player','Transform').y-world.getComponent(bicycleId,'Transform').y)>1.2)return true;
  pending.push(name.endsWith('turn')?'bicycle.turn':'bicycle.toggle');ports.refresh();return true;
 }
 function prompts(){if(blocked())return[];const pos=world.getComponent(bicycleId,'Transform');const p=world.getComponent('player','Transform');if(!bike.mounted&&Math.hypot(p.x-pos.x,p.y-pos.y)>1.2)return[];return [{slot:'bicycle',action:'transport-bicycle-toggle',label:bike.mounted?'刹停并下车':'骑上自行车',at:{x:pos.x,y:1.1,z:pos.y}},...(bike.mounted?[{slot:'bicycle-turn',action:'transport-bicycle-turn',label:'低速掉头',at:{x:pos.x,y:1.1,z:pos.y}}]:[])];}
 function commands(commands:any[]){if(hardBlocked())pending.length=0;else if(!blocked()&&pending.length){const first=commands[0]??{playerId:'p1',tick:world.getVersion()+1,move:{dx:0,dy:0}};commands=[{...first,actions:[...(first.actions??[]),...pending.splice(0).map(key=>({key}))]},...commands.slice(1)];}if(!bike.mounted)return bike.commands(commands);if(blocked()){bike.commands([{playerId:'p1',tick:world.getVersion()+1,move:{dx:0,dy:1}}]);const s=world.getComponent('player','Steering');if(s)s.speed=0;const v=world.getComponent('player','Velocity');v.vx=v.vy=0;return[];}return bike.commands(commands);}
 function afterFrame(){bike.afterTick();if(bike.mounted){Object.assign(world.getComponent('player','AnimState3D'),{clip:'idle',speed:1,loop:true});}record();}
 function key(e:KeyboardEvent){if(e.isComposing||e.repeat||e.altKey||e.ctrlKey||e.metaKey||hardBlocked()||((e.target as HTMLElement)?.closest?.('button,input,textarea,select,[contenteditable="true"]')))return false;if(e.code==='KeyE'&&(bike.mounted||Math.hypot(world.getComponent('player','Transform').x-world.getComponent(bicycleId,'Transform').x,world.getComponent('player','Transform').y-world.getComponent(bicycleId,'Transform').y)<=1.2)){e.preventDefault();return action('transport-bicycle-toggle');}if(e.code==='KeyQ'&&bike.mounted){e.preventDefault();return action('transport-bicycle-turn');}return false;}
 const result={read,commands,prompts,action,key,afterFrame,get mounted(){return bike.mounted;},dispose(){disposed=true;cancelPending();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('blur',cancelPending);bindings.delete(renderer);},render(){if(disposed)return;const model=renderer.models.instance('player'),vehicle=renderer.models.instance(bicycleId);if(model&&vehicle){drawBicycle(world,vehicle,model);return()=>restoreRidePose(model);}}};bindings.set(renderer,result);record();return result;
}
export function drawTransport(renderer:object){return bindings.get(renderer)?.render();}
