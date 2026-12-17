import { defineCapability } from '@engine/core/define-capability.js';
import { SystemPhase, type IWorld } from '@engine/core/types.js';
import type { InputQueue, StringVar, Transform, Velocity, Acceleration, Shape, Overlap } from '@engine/protocol/components.js';
import { normalize, dist } from '@engine/math/vec2.js';
import { findDebugTrace, appendTrace } from '@skills/debug-trace.js';
import { accelApplyCapability } from '@skills/tier1/accel-apply.js';
import { motionApplyCapability } from '@skills/tier1/motion-apply.js';
import { overlapDetectCapability } from '@atom-skills/overlap-detect/index.js';
import { collisionResolveCapability } from '@skills/tier2/collision-resolve.js';
import { Engine } from '@runtime/engine.js';
import { QueuedInputSource } from '@net/host/queued-input.js';
import { applyCommands } from '@net/commands.js';
import sourceConfig from './game-config.json';

export type TargetConfig = typeof sourceConfig;
export const TARGET_CONFIG: TargetConfig = structuredClone(sourceConfig);
export type Point = { x:number; y:number };
export type TargetPhase = 'ready'|'flying'|'cooldown'|'result';
export type TargetAction = 'aim'|'release'|'restart';
export type Aim = { power:number; angle:number };
export interface TargetEvent { seq:number; tick:number; round:number; kind:'release'|'targetHit'|'miss'|'ready'|'result'|'restart'; shotId?:string; position?:Point; targetId?:string; score?:number; reason?:string }
export interface ShotResult { shotId:string; kind:'targetHit'|'miss'; targetId?:string; reason:string; score:number; position:Point; direction:Point; tick:number }
interface State { version:1; tick:number; round:number; phase:TargetPhase; shotsUsed:number; score:number; power:number; angle:number; arrowId:string|null; launchedAt:number; readyAt:number; direction:Point; previousTip:Point|null; maxObservedStep:number; shots:ShotResult[]; events:TargetEvent[]; seq:number }
export interface TargetView extends Omit<State,'arrowId'|'previousTip'|'direction'> { aimDirection:Point; launchPoint:Point; activeArrow:{shotId:string;tip:Point;direction:Point}|null; lastShot:ShotResult|null }
const STATE='festival-target-state';
const PLAYER='festival-player';
const xf=(x:number,y:number)=>({type:'Transform' as const,x,y,rotation:0,scaleX:1,scaleY:1});
function aimDirection(c:TargetConfig,angle:number):Point { const d=c.directions.reduce((best,d)=>Math.abs(d.angle-angle)<Math.abs(best.angle-angle)?d:best);return {x:d.x,y:d.y}; }
function launchPoint(c:TargetConfig,d:Point):Point { return {x:c.grip.x+c.emit.forward*d.x-c.emit.up*d.y,y:c.grip.y+c.emit.forward*d.y+c.emit.up*d.x}; }
function initial(c:TargetConfig):State { return {version:1,tick:0,round:1,phase:'ready',shotsUsed:0,score:0,...c.defaultAim,arrowId:null,launchedAt:0,readyAt:0,direction:aimDirection(c,c.defaultAim.angle),previousTip:null,maxObservedStep:0,shots:[],events:[],seq:0}; }
function state(world:IWorld):State|undefined { const v=world.getComponent<StringVar>(STATE,'StringVar');return v?JSON.parse(v.value) as State:undefined; }
function save(world:IWorld,s:State){world.getComponent<StringVar>(STATE,'StringVar')!.value=JSON.stringify(s);}
function emit(s:State,event:Omit<TargetEvent,'seq'|'tick'|'round'>){s.events.push({...event,seq:++s.seq,tick:s.tick,round:s.round});if(s.events.length>128)s.events.shift();}
function removeArrows(world:IWorld){for(const [id]of world.query('Transform'))if(id.startsWith('festival-arrow-'))world.destroyEntity(id);}
function validateConfig(c:TargetConfig){
 const finite=(x:number)=>Number.isFinite(x);
 if(c.tickRate!==240||c.shotsPerRound!==5||c.cooldownTicks!==144||c.gravity>=0||c.tipRadius<=0||c.speed.min<=0||c.speed.max<c.speed.min||!c.directions.length)throw Error('Invalid festival timing/physics configuration');
 const thickness=Math.min(...c.targets.map(t=>t.thickness),...c.obstacles.flatMap(o=>[o.width,o.height]));
 const worstStep=Math.sqrt(c.speed.max*c.speed.max+2*(-c.gravity)*(c.grip.y+c.emit.forward+c.emit.up-c.bounds.minY))+(-c.gravity);
 if(!finite(worstStep)||worstStep>=c.maxStep||c.maxStep>=thickness/2+c.tipRadius)throw Error('Discrete step bound must retain the entering side of the thinnest collider');
 if(c.directions.some(d=>!finite(d.x)||!finite(d.y)||Math.abs(d.x*d.x+d.y*d.y-1)>1e-10||d.x<=0))throw Error('Invalid authored aim direction');
 if(new Set(c.targets.map(t=>t.entityId)).size!==c.targets.length||c.targets.some(t=>t.bands.some(b=>b.radius>t.outerRadius)))throw Error('Invalid target surface/bands');
}
export function createFestivalTargetCapability(config:TargetConfig=TARGET_CONFIG){
 const c=structuredClone(config);validateConfig(c);
 return defineCapability({id:'cart-game628-festival-target-v1',version:'1.0.0',describe:{name:'festival-target',summary:'Five-shot fixed-plane target rules consuming native motion and contact.',semantic:['cart','festival'],whenToUse:'Festival target challenge',examples:['aim → release → native contact → result']},components:{provides:{},reads:['StringVar','InputQueue','Transform','Velocity','Overlap','DebugTrace'],writes:['StringVar','Transform','Velocity','Acceleration','Shape','DebugTrace'],consumes:[]},config:{},systems:[{
  id:'festival-target-input',phase:SystemPhase.Intent,reads:['StringVar','InputQueue','Transform','DebugTrace'],writes:['StringVar','Transform','Velocity','Acceleration','Shape','DebugTrace'],consumes:[],execute(world){
   let s=state(world);if(!s)return;s.tick++;
   const trace=findDebugTrace(world);let rejected=0,changed=false;
   if(s.phase==='cooldown'&&s.tick>=s.readyAt){s.phase='ready';emit(s,{kind:'ready'});changed=true;}
   const q=world.singleton('InputQueue');const actions=q?world.getComponent<InputQueue>(q,'InputQueue')!.actions:[];
   for(const a of actions){
    if(!a.key?.startsWith('festival.'))continue;
    if(a.source!==PLAYER||a.phase!=='action'){rejected++;continue;}
    const kind=a.key.slice('festival.'.length);
    if(kind==='restart'){
     if(s.phase!=='result'){rejected++;continue;}
     removeArrows(world);const old:State=s;s={...initial(c),tick:old.tick,round:old.round+1,events:old.events,seq:old.seq};emit(s,{kind:'restart'});changed=true;continue;
    }
    if(s.phase!=='ready'||(kind!=='aim'&&kind!=='release')){rejected++;continue;}
    if(a.arg!==undefined){
     let p:Partial<Aim>;try{p=JSON.parse(a.arg);}catch{rejected++;continue;}
     if(!p||typeof p!=='object'||typeof p.power!=='number'||typeof p.angle!=='number'||!Number.isFinite(p.power)||!Number.isFinite(p.angle)||p.power<0||p.power>1||p.angle<c.directions[0].angle||p.angle>c.directions[c.directions.length-1].angle){rejected++;continue;}
     s.power=p.power;s.angle=c.directions.reduce((b,d)=>Math.abs(d.angle-p.angle!)<Math.abs(b.angle-p.angle!)?d:b).angle;changed=true;
    }
    if(kind==='aim')continue;
    const d=aimDirection(c,s.angle),p=launchPoint(c,d),speed=c.speed.min+(c.speed.max-c.speed.min)*s.power;
    const id=`festival-arrow-${s.round}-${s.shotsUsed+1}`;world.createEntity(id);world.addComponent(id,xf(p.x,p.y));
    world.addComponent<Velocity>(id,{type:'Velocity',vx:d.x*speed,vy:d.y*speed,angular:0});
    world.addComponent<Acceleration>(id,{type:'Acceleration',ax:0,ay:c.gravity});
    // A 0.02-GU axis-aligned tip proxy uses the engine's existing box/box resolver.
    // Its center is the measured rendered tip; it never represents the full shaft.
    world.addComponent<Shape>(id,{type:'Shape',kind:'box',width:c.tipRadius*2,height:c.tipRadius*2,category:4,mask:8});
    s.phase='flying';s.shotsUsed++;s.arrowId=id;s.launchedAt=s.tick;s.direction=d;s.previousTip=p;emit(s,{kind:'release',shotId:id,position:p});changed=true;
   }
   if(changed)appendTrace(trace,s.tick,'festival-target-input','decision',s.phase,`angle:${s.angle};power:${s.power};round:${s.round};shot:${s.shotsUsed}`);
   if(rejected)appendTrace(trace,s.tick,'festival-target-input','reject','input ignored',`count:${rejected};phase:${s.phase}`);
   save(world,s);
  }
 },{
  id:'festival-target-observe',phase:5,reads:['StringVar','Transform','Velocity'],writes:['StringVar'],consumes:[],execute(world){
   const s=state(world);if(!s||s.phase!=='flying'||!s.arrowId)return;
   const t=world.getComponent<Transform>(s.arrowId,'Transform')!,v=world.getComponent<Velocity>(s.arrowId,'Velocity')!;
   // Observe the original integrator; no game-side p/v integration or collision query.
   if(s.previousTip){const step=dist(t.x,t.y,s.previousTip.x,s.previousTip.y);if(step>c.maxStep+1e-9)throw Error('Festival native discrete-step bound exceeded');s.maxObservedStep=Math.max(s.maxObservedStep,step);}
   s.direction=normalize(v.vx,v.vy);s.previousTip={x:t.x,y:t.y};save(world,s);
  }
 },{
  id:'festival-target-settle',phase:SystemPhase.Commit,reads:['StringVar','Transform','Overlap','DebugTrace'],writes:['StringVar','Velocity','Acceleration','Shape','DebugTrace'],consumes:[],execute(world){
   const s=state(world);if(!s||s.phase!=='flying'||!s.arrowId)return;
   const t=world.getComponent<Transform>(s.arrowId,'Transform')!;
   const contacts:string[]=[];for(const [id]of world.query('Overlap')){const o=world.getComponent<Overlap>(id,'Overlap')!;if(o.entityA===s.arrowId)contacts.push(o.entityB);else if(o.entityB===s.arrowId)contacts.push(o.entityA);}
   contacts.sort();
   const blocker=c.obstacles.find(o=>contacts.includes(o.id));
   const target=blocker?undefined:c.targets.find(o=>contacts.includes(o.entityId));
   const out=t.x<c.bounds.minX||t.x>c.bounds.maxX||t.y<c.bounds.minY||t.y>c.bounds.maxY;
   const timeout=s.tick-s.launchedAt>=c.maxFlightTicks;
   if(!blocker&&!target&&!out&&!timeout)return;
   let points=0;let reason=blocker?.kind??(out?'bounds':timeout?'timeout':'rim');
   if(target&&t.x<=target.center.x+c.tipRadius+1e-7){const offset=Math.abs(t.y-target.center.y);const band=target.bands.find(b=>offset<=b.radius);if(band){points=band.points;reason='target';}}
   const shot:ShotResult={shotId:s.arrowId,kind:points?'targetHit':'miss',reason,score:points,position:{x:t.x,y:t.y},direction:s.direction,tick:s.tick,...(points&&target?{targetId:target.id}:{})};
   s.score+=points;s.shots.push(shot);emit(s,{kind:shot.kind,shotId:shot.shotId,position:shot.position,score:points,reason,...(shot.targetId?{targetId:shot.targetId}:{})});
   world.removeComponent(s.arrowId,'Velocity');world.removeComponent(s.arrowId,'Acceleration');world.removeComponent(s.arrowId,'Shape');s.arrowId=null;s.previousTip=null;
   s.phase=s.shotsUsed===c.shotsPerRound?'result':'cooldown';s.readyAt=s.tick+c.cooldownTicks;
   if(s.phase==='result')emit(s,{kind:'result',score:s.score});
   const trace=findDebugTrace(world);appendTrace(trace,s.tick,'festival-target-settle','decision',shot.reason,shot.targetId??'no target');appendTrace(trace,s.tick,'festival-target-settle','commit','shot settled',`${shot.shotId};points:${points};total:${s.score}`);appendTrace(trace,s.tick,'festival-target-settle','transition',s.phase);
   save(world,s);
  }
 }]});
}
export const festivalTargetCapability=createFestivalTargetCapability();
export function targetBlueprint(config:TargetConfig=TARGET_CONFIG){
 const c=structuredClone(config);validateConfig(c);
 const entities:Record<string,Record<string,unknown>>={[STATE]:{StringVar:{id:'festival-target.state',value:JSON.stringify(initial(c))}}};
 for(const o of c.obstacles)entities[o.id]={Transform:xf(o.x,o.y),Shape:{kind:'box',width:o.width,height:o.height,category:8,mask:4}};
 for(const t of c.targets)entities[t.entityId]={Transform:xf(t.center.x+t.thickness/2,t.center.y),Shape:{kind:'box',width:t.thickness,height:t.outerRadius*2,category:8,mask:4}};
 return {meta:{tickRate:c.tickRate},capabilities:[createFestivalTargetCapability(c),accelApplyCapability,motionApplyCapability,overlapDetectCapability,collisionResolveCapability],entities};
}
export function readTargetGame(world:IWorld,config:TargetConfig=TARGET_CONFIG):TargetView {
 const s=state(world);if(!s)throw Error('Festival state missing');const {arrowId,previousTip,direction,...data}=s;
 const aim=aimDirection(config,s.angle),launch=launchPoint(config,aim),t=arrowId?world.getComponent<Transform>(arrowId,'Transform'):undefined;
 return {...data,aimDirection:aim,launchPoint:launch,activeArrow:arrowId&&t?{shotId:arrowId,tip:{x:t.x,y:t.y},direction}:null,lastShot:s.shots.at(-1)??null};
}
export function createTargetGame(options:{config?:TargetConfig}={}){
 const config=structuredClone(options.config??TARGET_CONFIG),input=new QueuedInputSource(PLAYER),engine=new Engine({tickRate:config.tickRate,input});engine.load(targetBlueprint(config));let disposed=false;
 return {engine,input,action(kind:TargetAction,payload?:Aim){if(disposed)return;input.enqueueAction('festival.'+kind,payload?{arg:JSON.stringify(payload)}:undefined);},step(ticks=1){if(disposed)throw Error('Festival game disposed');if(!Number.isInteger(ticks)||ticks<0||ticks>10000)throw Error('Invalid tick count');for(let i=0;i<ticks;i++){applyCommands(engine.world,input.commandsForTick(engine.world.getVersion()+1));engine.world.tick();}},read:()=>readTargetGame(engine.world,config),dispose(){disposed=true;engine.stop();}};
}
export type TargetGame=ReturnType<typeof createTargetGame>;
