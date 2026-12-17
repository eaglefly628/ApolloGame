import {defineCapability} from '@engine/core/define-capability.js';
import {SystemPhase,type IWorld} from '@engine/core/types.js';
import type {InputQueue,StringVar,Transform,Transform3D,FaceDir} from '@engine/protocol/components.js';
import {dist2,dot,len} from '@engine/math/vec2.js';
import {raycastAabb} from '@engine/math/geom2.js';
import {findDebugTrace,appendTrace} from '@skills/debug-trace.js';
import {sealEnvelope,openEnvelope,type SavePort,type SaveCodec} from '@services/save/index.js';
import type {LifeRuntime} from './life-runtime.js';
import meta from './cart/meta.json';
import config from './bugs-config.json';
import {bugMotionSample} from './net-motion.js';
import type {AnimationDriver3D,AnimationDriverPlayback3D,AnimationDriverCommand3D,AnimationDriverOperation} from '@engine/protocol/components/animation-driver.js';
import {createLifeBagPort} from './bugs-life.js';
import {validateReceipt} from './bugs-receipt.js';
import type {BugAction,BugBagReceipt,BugFrame,BugPhase,BugPose,BugView,CaptureReceipt,DeliveryStatus} from './bugs-contract.js';

export type {BugView,BugFrame,BugPose} from './bugs-contract.js';
export const BUG_CONFIG=config;
export const BUG_STATE='bug-rework-state';
export const BUG_SLOT='bug-rework-checkpoint';
export const BUG_CODEC:SaveCodec={gameId:'game628-bug-rework-checkpoint',schema:2,migrations:{1:old=>{if(!old||typeof old!=='object'||!('state' in old)||!old.state||typeof old.state!=='object')throw Error('旧捕虫检查点缺少状态。');return {...old,state:{...old.state,swingOutcome:'pending',swingSpecies:null}};}}};
type Species=typeof config.species[number];
interface Instance {id:string;phase:BugPhase;mode:'fly'|'perch'|'still';phaseTick:number;generation:number;stress:number;x:number;z:number;y:number;escaped:boolean}
export interface BugsState {version:1;sessionId:string;tick:number;day:number;minute:number;frame:BugFrame;equipped:boolean;swingTick:number;swingNumber:number;swingOutcome:'pending'|'caught'|'empty';swingSpecies:string|null;bugs:Instance[];held:CaptureReceipt|null;delivery:DeliveryStatus;request:number;notice:string;lastEvent:BugView['lastEvent']}
interface Checkpoint {protocol:'game628.bug-rework.checkpoint.v1';configVersion:number;state:BugsState;pose:BugPose}
const actions=new Set(['equip','swing','retry','release']);
const owners=['bugcatch','fishing','interaction','menu'];
export const readBugsState=(world:IWorld)=>JSON.parse(world.getComponent<StringVar>(BUG_STATE,'StringVar')!.value) as BugsState;
export const writeBugsState=(world:IWorld,state:BugsState)=>{world.getComponent<StringVar>(BUG_STATE,'StringVar')!.value=JSON.stringify(state);};
const mm=(value:number)=>Math.round(value*1000);
const hours=(minute:number,interval:number[])=>interval[0]<=interval[1]?minute>=interval[0]&&minute<interval[1]:minute>=interval[0]||minute<interval[1];
function newInstance(d:Species,generation=1):Instance{return {id:d.id,phase:d.species==='butterfly'?'fly':'still',mode:d.species==='butterfly'?'fly':'still',phaseTick:0,generation,stress:0,x:mm(d.x),z:mm(d.z),y:mm(d.y),escaped:false};}
function validFrame(frame:unknown):frame is BugFrame {
 if(!frame||typeof frame!=='object')return false;const f=frame as BugFrame;
 return Number.isSafeInteger(f.day)&&f.day>0&&Number.isSafeInteger(f.minute)&&f.minute>=0&&f.minute<1440&&owners.includes(f.owner)&&!!f.pose&&['x','z','y','fx','fz','speed'].every(k=>typeof f.pose[k as keyof BugPose]==='number'&&Number.isFinite(f.pose[k as keyof BugPose]))&&f.pose.speed>=0&&f.pose.speed<10&&Math.abs(f.pose.x)<10000&&Math.abs(f.pose.z)<10000&&Math.abs(f.pose.y)<1000&&(!f.stance||['walk','run','sneak'].includes(f.stance));
}
export function initialBugsState(sessionId:string,frame:BugFrame):BugsState {
 if(!/^[A-Za-z0-9][A-Za-z0-9:_.-]{0,79}$/.test(sessionId)||!validFrame(frame))throw Error('捕虫会话或宿主帧无效。');
 return {version:1,sessionId,tick:0,day:frame.day,minute:frame.minute,frame:structuredClone(frame),equipped:false,swingTick:0,swingNumber:0,swingOutcome:'pending',swingSpecies:null,bugs:config.species.map(d=>newInstance(d)),held:null,delivery:'none',request:0,notice:'Q 拿网。蝴蝶停在花上时再靠近；甲虫要放轻脚步。',lastEvent:{sequence:0,kind:'none'}};
}
export function validateBugsState(value:unknown):asserts value is BugsState {
 if(!value||typeof value!=='object')throw Error('捕虫检查点结构无效。');const s=value as BugsState;
 if(s.version!==1||!/^[A-Za-z0-9][A-Za-z0-9:_.-]{0,79}$/.test(s.sessionId)||!Number.isSafeInteger(s.tick)||s.tick<0||!validFrame(s.frame)||s.day!==s.frame.day||s.minute!==s.frame.minute||!Number.isSafeInteger(s.swingTick)||s.swingTick<0||s.swingTick>config.net.duration||!Number.isSafeInteger(s.swingNumber)||s.swingNumber<0||typeof s.equipped!=='boolean'||!Array.isArray(s.bugs)||s.bugs.length!==config.species.length||!['none','pending','full','failed','stored'].includes(s.delivery)||!Number.isSafeInteger(s.request)||s.request<0||!s.lastEvent||!Number.isSafeInteger(s.lastEvent.sequence))throw Error('捕虫检查点状态无效。');
 const ids=new Set<string>();
 for(const b of s.bugs){if(!config.species.some(d=>d.id===b.id)||ids.has(b.id)||!['fly','perch','still','alert','flee','held','stored','hidden'].includes(b.phase)||!['fly','perch','still'].includes(b.mode)||![b.phaseTick,b.generation,b.stress,b.x,b.z,b.y].every(Number.isSafeInteger)||b.generation<1||b.phaseTick<0||b.stress<0||typeof b.escaped!=='boolean')throw Error('捕虫实例无效。');ids.add(b.id);}
 if(!['pending','caught','empty'].includes(s.swingOutcome)||(s.swingOutcome==='caught'?!config.species.some(d=>d.id===s.swingSpecies):s.swingSpecies!==null))throw Error('挥网结论无效。');
 if(s.held){validateReceipt(s.held);const b=s.bugs.find(b=>b.id===s.held!.speciesId);if(s.bugs.filter(b=>b.phase==='held').length!==1||!b||b.phase!=='held'||s.held.spawnId!==`bug-rework:${s.sessionId}:${s.held.day}:${b.id}:${b.generation}`||!['pending','full','failed'].includes(s.delivery))throw Error('网中虫与检查点不一致。');}
 else if(s.bugs.some(b=>b.phase==='held')||['pending','full','failed'].includes(s.delivery))throw Error('检查点缺少网中回执。');
}
export function lineBlocked(p:BugPose,b:{x:number;z:number;y:number}) {
 for(const o of config.obstacles){const t=raycastAabb(p.x,p.z,b.x-p.x,b.z-p.z,o.minX,o.minZ,o.maxX,o.maxZ);if(t!==undefined&&t>=0&&t<1&&p.y+config.net.handHeight+(b.y-p.y-config.net.handHeight)*t<=o.height)return true;}return false;
}
export function netMouth(p:BugPose){const size=len(p.fx,p.fz)||1,fx=p.fx/size,fz=p.fz/size;return {x:p.x+fz*config.net.mouthOffsetX+fx*config.net.mouthOffsetZ,z:p.z-fx*config.net.mouthOffsetX+fz*config.net.mouthOffsetZ,y:p.y+config.net.mouthOffsetY};}
function reachable(p:BugPose,b:Instance):string {
 if(!['perch','still','alert'].includes(b.phase)||(b.phase==='alert'&&b.mode==='fly'))return b.phase==='fly'?'flying':b.phase==='flee'||b.escaped?'fled':'unavailable';
 const x=b.x/1000,z=b.z/1000,y=b.y/1000,dx=x-p.x,dz=z-p.z,d=len(dx,dz),face=len(p.fx,p.fz);
 if(d>config.net.radius)return 'distance';if(!d||!face||dot(p.fx,p.fz,dx,dz)<config.net.minDot*d*face)return 'facing';
 const mouth=netMouth(p),unit=len(p.fx,p.fz)||1,fx=p.fx/unit,fz=p.fz/unit;
 const [nx,ny,nz]=config.net.mouthNormal,normal={x:nx*fz+nz*fx,y:ny,z:-nx*fx+nz*fz};
 const delta={x:x-mouth.x,y:y-mouth.y,z:z-mouth.z},depth=delta.x*normal.x+delta.y*normal.y+delta.z*normal.z;
 if(Math.abs(depth)>config.net.mouthDepth)return 'height';
 if(delta.x**2+delta.y**2+delta.z**2-depth**2>config.net.mouthRadius**2)return 'mouth';
 if(lineBlocked(p,{x,z,y}))return 'occluded';return 'hit';
}
function transition(s:BugsState,kind:BugView['lastEvent']['kind'],speciesId?:string){s.lastEvent={sequence:s.lastEvent.sequence+1,kind,...(speciesId?{speciesId}:{})};}
function advance(s:BugsState,frame:BugFrame,names:string[],ack?:BugBagReceipt&{id:string}) {
 if(frame.day<s.day)return;
 if(frame.day>s.day)for(let i=0;i<s.bugs.length;i++)if(s.bugs[i].phase!=='held')s.bugs[i]=newInstance(config.species.find(d=>d.id===s.bugs[i].id)!,s.bugs[i].generation+1);
 s.frame=structuredClone(frame);s.day=frame.day;s.minute=frame.minute;s.tick++;
 // One number has one meaning for rules, DTO and native animation sampling.
 if(s.swingTick>0){s.swingTick++;if(s.swingTick>config.net.duration)s.swingTick=0;}
 if(ack&&s.held?.id===ack.id){s.notice=ack.message;if(['stored','duplicate'].includes(ack.status)){s.bugs.find(b=>b.id===s.held!.speciesId)!.phase='stored';s.held=null;s.delivery='stored';transition(s,'stored');}else{s.delivery=ack.status==='full'?'full':'failed';}}
 if(frame.owner!=='bugcatch')s.swingTick=0;
 if(frame.owner==='bugcatch'){
  if(names.includes('equip')&&!s.swingTick&&!s.held){s.equipped=!s.equipped;transition(s,'equip');}
  if(names.includes('retry')&&s.held&&['full','failed'].includes(s.delivery)){s.delivery='pending';s.request++;s.notice='虫留在网中，正在重试入包。';}
  if(names.includes('release')&&s.held&&s.delivery==='full'){const b=s.bugs.find(b=>b.id===s.held!.speciesId)!,d=config.species.find(d=>d.id===b.id)!;Object.assign(b,newInstance(d,b.generation+1));s.held=null;s.delivery='none';s.notice='已放回原处。';transition(s,'release');}
 }
 for(const b of s.bugs){const d=config.species.find(d=>d.id===b.id)!;
  if(['held','stored'].includes(b.phase)||b.escaped)continue;
  if(b.phase==='flee'){b.phaseTick++;b.y=mm(d.y)+Math.round(Math.min(1,b.phaseTick/d.fleeTicks)*(d.species==='beetle'?1800:2200));if(d.species==='butterfly'){b.x+=12;b.z+=4;}if(b.phaseTick>=d.fleeTicks){b.phase='hidden';b.escaped=true;}continue;}
  if(!hours(s.minute,d.activeMinutes)){b.phase='hidden';continue;}
  if(b.phase==='hidden'){b.mode=d.species==='butterfly'?'fly':'still';b.phase=b.mode;b.phaseTick=0;}
  b.phaseTick++;
  if(d.species==='butterfly'){
   if(b.mode==='fly'&&b.phaseTick>=d.flyTicks){b.mode='perch';b.phaseTick=0;b.phase='perch';}
   else if(b.mode==='perch'&&b.phaseTick>=d.perchTicks){b.mode='fly';b.phaseTick=0;b.phase='fly';}
   if(b.mode==='fly'){const q=b.phaseTick/d.flyTicks*4,part=Math.floor(q),t=q-part,envelope=Math.max(0,Math.min(1,b.phaseTick/30,(d.flyTicks-b.phaseTick)/45)),r=mm(d.flyRadius)*envelope;const altitude=Math.max(0,Math.min(1,b.phaseTick/40,(d.flyTicks-b.phaseTick)/60));b.x=mm(d.x)+Math.round(part===0?r*(1-t):part===1?-r*t:part===2?-r*(1-t):r*t);b.z=mm(d.z)+Math.round(part===0?r*t:part===1?r*(1-t):part===2?-r*t:-r*(1-t));b.y=mm(d.y)+Math.round(mm(d.flyHeight-d.y)*altitude);}else{b.x=mm(d.x);b.z=mm(d.z);b.y=mm(d.y);}
  }
  const distance=dist2(frame.pose.x,frame.pose.z,b.x/1000,b.z/1000),visible=!lineBlocked(frame.pose,{x:b.x/1000,z:b.z/1000,y:b.y/1000});
  const noisy=frame.owner==='bugcatch'&&visible&&distance<=d.alarmRadius**2&&frame.pose.speed>=d.fastSpeed;
  const close=frame.owner==='bugcatch'&&visible&&distance<d.closeRadius**2;
  b.stress=Math.max(0,Math.min(d.fleeAt,b.stress+(noisy?d.stressPerTick:close?d.closeStress:-d.calmPerTick)));
  if(b.stress>=d.fleeAt){b.phase='flee';b.phaseTick=0;s.notice=d.name+(d.species==='beetle'?'沿树干爬走了。':'惊飞了。');transition(s,'flee',b.id);}
  else if(b.stress>=d.warnAt){if(b.phase!=='alert')transition(s,'alert',b.id);b.phase='alert';s.notice=d.name+'警觉了，先停下。';}
  else b.phase=b.mode;
 }
 if(frame.owner!=='bugcatch')return;
 if(names.includes('swing')){if(!s.equipped)s.notice='先按 Q 拿网。';else if(s.swingTick)s.notice='正在收网。';else if(s.held)s.notice='网里还有虫，先处理它。';else{s.swingTick=1;s.swingNumber++;s.swingOutcome='pending';s.swingSpecies=null;s.notice='抬网……';transition(s,'swing');}}
 if(s.swingTick===config.net.impactTick){
  const near=[...s.bugs].sort((a,b)=>dist2(frame.pose.x,frame.pose.z,a.x/1000,a.z/1000)-dist2(frame.pose.x,frame.pose.z,b.x/1000,b.z/1000)||(a.id<b.id?-1:1));
  const hit=near.find(b=>reachable(frame.pose,b)==='hit');
  if(hit){const d=config.species.find(d=>d.id===hit.id)!,spawnId=`bug-rework:${s.sessionId}:${s.day}:${hit.id}:${hit.generation}`;s.held={protocol:'game628.bug-rework.capture.v1',id:spawnId+':net',spawnId,speciesId:hit.id as CaptureReceipt['speciesId'],itemKind:d.itemKind as CaptureReceipt['itemKind'],siteId:d.siteId as CaptureReceipt['siteId'],capturedTick:s.tick,day:s.day};hit.phase='held';s.swingOutcome='caught';s.swingSpecies=hit.id;s.delivery='pending';s.request++;s.notice='网住了'+d.name+'。';transition(s,'capture',hit.id);}
  else{s.swingOutcome='empty';s.swingSpecies=null;s.notice=({flying:'等蝴蝶停到花上。',distance:'差一点，靠近些。',mouth:'没落进网口，调整落点。',facing:'面向虫再挥网。',height:'虫飞得太高了。',occluded:'被树干挡住，换到侧面。',fled:'它已经逃走了。'} as Record<string,string>)[near[0]?reachable(frame.pose,near[0]):'distance']??'这一网落空了。';transition(s,'empty');}
 }
}
export const bugsCapability=defineCapability({id:'cart-game628-bug-garden',version:'1.0.0',describe:{name:'bug-rework',summary:'真实公园两虫差异与同世界捕网规则',semantic:['cart','bugs'],whenToUse:'Only the isolated Game628 park candidate',examples:[]},components:{provides:{},reads:['StringVar','InputQueue','DebugTrace','AnimationDriver3D','AnimationDriverPlayback3D'],writes:['StringVar','DebugTrace','AnimationDriverCommand3D'],consumes:[]},config:{},systems:[{id:'bug-rework-rules',phase:SystemPhase.Commit,runsAfter:['cart-game628-life-slice'],reads:['StringVar','InputQueue','DebugTrace','AnimationDriver3D','AnimationDriverPlayback3D'],writes:['StringVar','DebugTrace','AnimationDriverCommand3D'],consumes:[],execute(world){
 const box=world.getComponent<StringVar>(BUG_STATE,'StringVar');if(!box?.value)return;const raw=world.getComponent<InputQueue>('global-input','InputQueue')?.actions??[];
 const frames=raw.filter(a=>a.key==='bug-rework.frame'&&a.phase==='action');if(!frames.length)return;
 try{const frame=JSON.parse(frames[frames.length-1].arg??'');if(!validFrame(frame))throw Error('invalid frame');const s=JSON.parse(box.value) as BugsState;const prior=s.lastEvent.sequence;const names=raw.filter(a=>a.phase==='action'&&a.key?.startsWith('bug-rework.')).map(a=>a.key!.slice(11)).filter(name=>actions.has(name));const ackRaw=raw.find(a=>a.key==='bug-rework.ack');let ack:BugBagReceipt&{id:string}|undefined;if(ackRaw)try{ack=JSON.parse(ackRaw.arg??'');}catch{}advance(s,frame,names,ack);
const driver=world.getComponent<AnimationDriver3D>('player','AnimationDriver3D');
if(driver){
 const sample=bugMotionSample({tick:s.tick,equipped:s.equipped,swing:{tick:s.swingTick,duration:config.net.duration,impactTick:config.net.impactTick,number:s.swingNumber,outcome:s.swingOutcome,...(s.swingSpecies?{speciesId:s.swingSpecies}:{})}},{playerId:'player',sneak:s.frame.crouching??s.frame.stance==='sneak',moving:s.frame.pose.speed>.001,run:s.frame.stance==='run'});
 if(!Object.hasOwn(driver.graph.states,sample.clip))throw Error('driver clip missing');
 const previous=world.getComponent<AnimationDriverPlayback3D>('player','AnimationDriverPlayback3D'),commands:AnimationDriverOperation[]=[];
 const seq=s.tick*3;
 if(previous?.state!==sample.clip)commands.push({seq:seq+1,op:'play',state:sample.clip});
 commands.push({seq:seq+2,op:'pause'},{seq:seq+3,op:'seek',tick:sample.tick});
 world.addComponent('player',{type:'AnimationDriverCommand3D',version:1,commands} as AnimationDriverCommand3D);
}
box.value=JSON.stringify(s);const trace=findDebugTrace(world);if(trace&&s.lastEvent.sequence!==prior)appendTrace(trace,world.getVersion(),'bug-rework-rules',s.lastEvent.kind==='capture'||s.lastEvent.kind==='stored'?'commit':s.lastEvent.kind==='empty'?'reject':'transition',s.lastEvent.kind,s.notice);}catch{const trace=findDebugTrace(world);if(trace)appendTrace(trace,world.getVersion(),'bug-rework-rules','reject','invalid-frame','frame or state malformed');}
}}]});

export async function createBugs(o:{world:IWorld;life:LifeRuntime;port:SavePort;now:()=>number;sessionId:string;enqueue:(name:string,arg?:string)=>void;features?:{tsCarts:boolean}}){
 if(!(o.features??{tsCarts:true}).tsCarts||!meta.allowTs)throw Error('捕虫卡带未获 TS 授权。');
 if(o.world.hasComponent(BUG_STATE,'StringVar'))throw Error('同一个世界不能重复挂捕虫会话。');
 const bag=createLifeBagPort(o.life,()=>readBugsState(o.world).frame),life=o.life.read();
 const initialPose=o.world.getComponent<Transform>('player','Transform'),initialFace=o.world.getComponent<FaceDir>('player','FaceDir'),initial3D=o.world.getComponent<Transform3D>('player','Transform3D');
 const frame:BugFrame={day:life.townDay,minute:life.minute,owner:'bugcatch',pose:{x:initialPose?.x??config.spawn.x,z:initialPose?.y??config.spawn.z,y:initial3D?.y??config.spawn.y,fx:initialFace?.x??config.spawn.fx,fz:initialFace?.y??config.spawn.fz,speed:0},stance:'walk'};
 const envelope=await o.port.read(BUG_SLOT);let state=initialBugsState(o.sessionId,frame),restored:BugPose|undefined;
 if(envelope){const cp=openEnvelope(envelope,BUG_CODEC) as Checkpoint;if(cp.protocol!=='game628.bug-rework.checkpoint.v1'||cp.configVersion!==config.version)throw Error('捕虫检查点版本不兼容。');validateBugsState(cp.state);if(!validFrame({...cp.state.frame,pose:cp.pose}))throw Error('捕虫落点无效。');state=cp.state;restored=cp.pose;}
 else if((await o.port.list()).some(s=>s.slot===BUG_SLOT))throw Error('捕虫检查点索引存在，保留原档。');
 o.world.createEntity(BUG_STATE);o.world.addComponent(BUG_STATE,{type:'StringVar',id:'bug-rework',value:JSON.stringify(state)} as StringVar);
 let stopped=false,busy=false,key='',lastPeriodic=0,signature='',saveStatus='已保存',saveTail:Promise<void>=Promise.resolve(),deliveryTail:Promise<void>=Promise.resolve();
 const checkpoint=():Checkpoint=>{const s=readBugsState(o.world);return {protocol:'game628.bug-rework.checkpoint.v1',configVersion:config.version,state:s,pose:structuredClone(s.frame.pose)};};
 function persist(cp?:Checkpoint){if(stopped)return Promise.resolve();const frozen=structuredClone(cp??checkpoint());saveStatus='保存中';const task=saveTail.catch(()=>{}).then(()=>{if(stopped)return;return o.port.write(BUG_SLOT,sealEnvelope(frozen,BUG_CODEC,o.now()));});saveTail=task;return task.then(()=>{saveStatus='已保存';},error=>{saveStatus='尚未保存，虫留在网中';throw error;});}
 function observe(){if(stopped)return;const s=readBugsState(o.world),next=[s.day,s.equipped,s.lastEvent.sequence,s.held?.id??'',s.delivery,...s.bugs.map(b=>b.id+':'+b.phase+':'+b.generation)].join('|');
  if(s.held&&s.delivery==='pending'&&!busy&&key!==s.held.id+':'+s.request){key=s.held.id+':'+s.request;busy=true;const r=structuredClone(s.held),cp=checkpoint();deliveryTail=(async()=>{try{await persist(cp);if(stopped)return;const result=await bag.acceptCapture(r);if(!stopped)o.enqueue('bug-rework.ack',JSON.stringify({id:r.id,...result}));}catch{if(!stopped)o.enqueue('bug-rework.ack',JSON.stringify({id:r.id,status:'failed',message:'尚未确认保存，虫留在网中。请重试。'}));}finally{busy=false;}})();}
  if(next!==signature||s.tick-lastPeriodic>=config.checkpointEveryTicks){signature=next;lastPeriodic=s.tick;if(!busy)void persist().catch(()=>{});}
 }
 if(!envelope)await persist();
 return {
  step(frame:BugFrame){if(stopped)return;if(!validFrame(frame))throw Error('宿主捕虫帧无效。');observe();o.enqueue('bug-rework.frame',JSON.stringify(frame));},
  action(name:BugAction|string){const action=name.replace(/^(bug-rework\.|bug\.)/,'');if(stopped||!actions.has(action))return false;o.enqueue('bug-rework.'+action);return true;},
  read():BugView{const s=readBugsState(o.world);return {tick:s.tick,equipped:s.equipped,crouching:s.frame.crouching??s.frame.stance==='sneak',stance:s.frame.stance??'walk',owner:s.frame.owner,player:structuredClone(s.frame.pose),swing:{tick:s.swingTick,duration:config.net.duration,impactTick:config.net.impactTick,number:s.swingNumber,outcome:s.swingOutcome,...(s.swingSpecies?{speciesId:s.swingSpecies}:{})},bugs:s.bugs.map(b=>{const d=config.species.find(d=>d.id===b.id)!;return {id:b.id,species:d.species as 'butterfly'|'beetle',name:d.name,siteId:d.siteId,phase:b.phase,phaseTick:b.phaseTick,x:b.x/1000,z:b.z/1000,y:b.y/1000,stress:b.stress,progress:b.phase==='flee'?Math.min(1,b.phaseTick/d.fleeTicks):d.species==='butterfly'?Math.min(1,b.phaseTick/(b.mode==='fly'?d.flyTicks:d.perchTicks)):b.stress/d.fleeAt,catchable:s.frame.owner==='bugcatch'&&reachable(s.frame.pose,b)==='hit'};}),held:s.held,delivery:s.delivery,notice:s.notice,lastEvent:s.lastEvent,bag:bag.read(),saveStatus};},
  restorePose(){return restored&&structuredClone(restored);},
  async flush(){if(stopped)return;observe();await deliveryTail;await saveTail.catch(()=>{});if(!stopped)await persist();},
  async exit(){if(stopped)return;observe();await deliveryTail;if(!stopped)await persist();},
  dispose(){if(stopped)return;stopped=true;o.world.destroyEntity(BUG_STATE);},
 };
}
export type Bugs=Awaited<ReturnType<typeof createBugs>>;
