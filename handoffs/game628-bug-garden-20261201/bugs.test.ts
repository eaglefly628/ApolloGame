import {afterEach,describe,expect,it,vi} from 'vitest';
import {Engine} from '@runtime/engine.js';
import {QueuedInputSource} from '@net/host/queued-input.js';
import {applyCommands} from '@net/commands.js';
import {MemorySavePort,sealEnvelope,type SaveEnvelope} from '@services/save/index.js';
import {animationDriverCapability} from '@skills/tier2/animation-driver.js';
import {ANIMATION_SUBTICKS,type AnimationDriverPlayback3D} from '@engine/protocol/components/animation-driver.js';
import {invAdd,invCount} from '@skills/tier2/inventory.js';
import {createLifeRuntime,LIFE_SLOT,LIFE_CODEC,type LifeRuntime} from './life-runtime.js';
import {initialState,applyCommand,validateState} from './cart/logic.js';
import {createBugs,bugsCapability,BUG_CONFIG,BUG_SLOT,BUG_CODEC,readBugsState,netMouth,initialBugsState,validateBugsState,type Bugs} from './bugs.js';
import {createLifeBagPort} from './bugs-life.js';
import {BUG_NET_DRIVER} from './net-motion.js';
import type {BugFrame,BugPose,CaptureReceipt} from './bugs-contract.js';
import gardenAnchors from './art/anchors.json';
import gardenCollision from './art/collision.json';
import dataBaseline from './evidence/rules-data/baseline.json';

const live:LifeRuntime[]=[],controllers:Bugs[]=[];
let ordinal=0;
const now=()=>1000;
const unlocked=<T>(task:()=>Promise<T>)=>task();
async function fixture(options:{port?:MemorySavePort;lifePort?:MemorySavePort;full?:boolean}={}){
 const lifePort=options.lifePort??new MemorySavePort(),port=options.port??new MemorySavePort();
 if(options.full){const s=initialState('2026-12-01','bug-rework-full',31);s.config.bagSlots=s.bag.slots=4;invAdd(s.bag,'wholemeal',1);s.hostTime=now();validateState(s);await lifePort.write(LIFE_SLOT,sealEnvelope(s,LIFE_CODEC,now()));}
 const life=await createLifeRuntime({port:lifePort,now,realDate:'2026-12-01',birthday:31,lock:unlocked});live.push(life);
 const queue=new QueuedInputSource('p1'),engine=new Engine();
 engine.load({capabilities:[bugsCapability,animationDriverCapability],entities:{player:{Model3D:{modelKey:'bug/traveler-net-v2'},AnimationDriver3D:{...structuredClone(BUG_NET_DRIVER)}}}});
 const bugs=await createBugs({world:engine.world,life,port,now,sessionId:'test-'+(++ordinal),enqueue:(name,arg)=>queue.enqueueAction(name,{arg})});controllers.push(bugs);
 const frame:BugFrame={day:life.read().townDay,minute:600,owner:'bugcatch',stance:'walk',pose:{...BUG_CONFIG.spawn,speed:0}};
 const tick=(count=1)=>{for(let i=0;i<count;i++){bugs.step(frame);applyCommands(engine.world,queue.commandsForTick(engine.world.getVersion()+1));engine.world.tick();}};
 // The flower is inside a real continuous brick bed: stand east, face west.
 // The sampled bark faces outward; approach from that real side, not the R2 side.
 const target=(id='trunk-beetle',facing?:{fx:number;fz:number})=>{const d=BUG_CONFIG.species.find(d=>d.id===id)!,{fx,fz}=facing??(id==='flower-butterfly'?{fx:-1,fz:0}:{fx:-gardenAnchors.beetleNormal.x,fz:-gardenAnchors.beetleNormal.z});frame.pose={x:d.x-fz*BUG_CONFIG.net.mouthOffsetX-fx*BUG_CONFIG.net.mouthOffsetZ,z:d.z+fx*BUG_CONFIG.net.mouthOffsetX-fz*BUG_CONFIG.net.mouthOffsetZ,y:0,fx,fz,speed:0};};
 const equip=()=>{bugs.action('equip');tick();expect(bugs.read().equipped).toBe(true);};
 const swing=()=>{bugs.action('swing');tick(BUG_CONFIG.net.impactTick);};
 const settle=async()=>{await bugs.flush();tick();await bugs.flush();};
 return {bugs,engine,queue,frame,tick,target,equip,swing,settle,life,port,lifePort};
}
afterEach(async()=>{for(const b of controllers.splice(0)){await b.flush().catch(()=>{});b.dispose();}live.splice(0).forEach(l=>l.dispose());vi.restoreAllMocks();});

describe('park bug rules and existing town life integration',()=>{
 it('binds the garden to measured surface anchors and preserves every frozen net parameter',()=>{
  expect(BUG_CONFIG.spawn).toEqual(gardenAnchors.spawn);
  for(const [id,key] of [['flower-butterfly','butterfly'],['trunk-beetle','beetle']] as const){const d=BUG_CONFIG.species.find(d=>d.id===id)!;expect({x:d.x,y:d.y,z:d.z}).toEqual(gardenAnchors[key]);}
  expect(BUG_CONFIG.obstacles).toEqual(gardenCollision.netOccluders);
  expect(BUG_CONFIG.net).toEqual(dataBaseline.preservedNet);
 });
 it('rejects a second held instance when the checkpoint only contains one receipt',()=>{
  const frame:BugFrame={day:1,minute:600,owner:'bugcatch',pose:{...BUG_CONFIG.spawn,speed:0}};
  const s=initialBugsState('two-held',frame);s.tick=24;s.delivery='pending';
  s.bugs.forEach(b=>{b.phase='held';});
  const spawnId='bug-rework:two-held:1:trunk-beetle:1';
  s.held={protocol:'game628.bug-rework.capture.v1',id:spawnId+':net',spawnId,speciesId:'trunk-beetle',itemKind:'insect-treebug',siteId:'park-tree-307',capturedTick:24,day:1};
  expect(()=>validateBugsState(s)).toThrow('网中虫');
 });
 it('takes off and lands continuously while flight remains uncapturable',async()=>{
  const f=await fixture(),d=BUG_CONFIG.species[0];let previous=f.bugs.read().bugs[0];
  expect(previous.y).toBe(d.y);
  for(let tick=1;tick<=d.flyTicks;tick++){
   f.tick();const current=f.bugs.read().bugs[0];
   expect(Math.abs(current.y-previous.y)).toBeLessThanOrEqual(.025);
   expect(Math.hypot(current.x-previous.x,current.z-previous.z)).toBeLessThanOrEqual(.025);
   if(tick===40)expect(current.y).toBe(d.flyHeight);
   if(tick<d.flyTicks){expect(current.phase).toBe('fly');expect(current.catchable).toBe(false);}
   previous=current;
  }
  // Authoring anchors preserve source precision; the unchanged sim stores millimeters.
  expect(previous).toMatchObject({phase:'perch',x:Math.round(d.x*1000)/1000,z:Math.round(d.z*1000)/1000,y:Math.round(d.y*1000)/1000});
 });
 it('keeps the per-swing result through storage ack and selects different native recovery clips',async()=>{
  const f=await fixture();f.target();f.equip();f.swing();await f.settle();
  expect(f.bugs.read().swing).toMatchObject({outcome:'caught',speciesId:'trunk-beetle'});
  for(let i=0;i<60&&f.bugs.read().swing.tick<43;i++)f.tick();
  expect(f.bugs.read().swing.tick).toBe(43);
  expect(f.engine.world.getComponent<AnimationDriverPlayback3D>('player','AnimationDriverPlayback3D')!.state).toBe('net-caught');
  f.tick(18);expect(f.bugs.read().swing.tick).toBe(0);f.frame.pose={...BUG_CONFIG.spawn,speed:0};f.bugs.action('swing');f.tick(43);
  expect(f.bugs.read().swing).toMatchObject({outcome:'empty'});
  expect(f.engine.world.getComponent<AnimationDriverPlayback3D>('player','AnimationDriverPlayback3D')!.state).toBe('net-empty');
 });
 it('rejects inconsistent persistent swing conclusions and migrates the old local checkpoint explicitly',async()=>{
  const f=await fixture();f.equip();f.tick(3);await f.bugs.flush();
  const state=readBugsState(f.engine.world);state.swingOutcome='caught';state.swingSpecies=null;
  expect(()=>validateBugsState(state)).toThrow('挥网结论');
  const saved=(await f.port.read(BUG_SLOT))!,old=structuredClone(saved.data) as {state:Record<string,unknown>};
  delete old.state.swingOutcome;delete old.state.swingSpecies;
  await f.port.write(BUG_SLOT,sealEnvelope(old,{gameId:BUG_CODEC.gameId,schema:1},now()));f.bugs.dispose();
  const restored=await fixture({port:f.port,lifePort:f.lifePort});expect(restored.bugs.read().swing.outcome).toBe('pending');
  expect(restored.bugs.read().equipped).toBe(true);expect(restored.bugs.read().swing.speciesId).toBeUndefined();
 });
 it('only advances through the shared world cart, not from host step/read calls',async()=>{
  const f=await fixture();f.bugs.step(f.frame);expect(f.bugs.read().tick).toBe(0);f.bugs.read();expect(f.bugs.read().tick).toBe(0);
  applyCommands(f.engine.world,f.queue.commandsForTick(1));f.engine.world.tick();expect(f.bugs.read().tick).toBe(1);
 });
 it('requires a genuine butterfly perch window instead of netting its high flight',async()=>{
  const f=await fixture();f.target('flower-butterfly');f.equip();f.swing();
  expect(f.bugs.read().bugs[0]).toMatchObject({phase:'fly',catchable:false});expect(f.bugs.read().held).toBeNull();
  expect(f.bugs.read().lastEvent.kind).toBe('empty');
  for(let i=0;i<BUG_CONFIG.species[0].flyTicks&&f.bugs.read().bugs[0].phase!=='perch';i++)f.tick();
  expect(f.bugs.read().bugs[0]).toMatchObject({y:BUG_CONFIG.species[0].y,catchable:true});f.swing();await f.settle();
  expect(invCount(f.life.read().bag,'insect-butterfly')).toBe(1);
 });
 it('aligns rule impact, visible swing frame and native driver sample at exactly tick 24',async()=>{
  const f=await fixture();f.target();f.equip();f.bugs.action('swing');f.tick(23);
  expect(f.bugs.read().swing.tick).toBe(23);expect(f.bugs.read().held).toBeNull();f.tick();
  const view=f.bugs.read();expect(view.swing.tick).toBe(24);expect(view.held?.capturedTick).toBe(view.tick);
  const playback=f.engine.world.getComponent<AnimationDriverPlayback3D>('player','AnimationDriverPlayback3D')!;
  expect(playback).toMatchObject({state:'net-swing',paused:true});expect(playback.clips['net-swing'].cursorSubticks).toBe(24*ANIMATION_SUBTICKS);
  const mouth=netMouth(f.frame.pose);expect(mouth.x).toBeCloseTo(BUG_CONFIG.species[1].x);expect(mouth.z).toBeCloseTo(BUG_CONFIG.species[1].z);
 });
 it('rejects a target in the old broad front cone when the actual net mouth misses',async()=>{
  const f=await fixture();f.target();f.frame.pose.x+=f.frame.pose.fx*.6;f.frame.pose.z+=f.frame.pose.fz*.6;
  const target=BUG_CONFIG.species.find(d=>d.id==='trunk-beetle')!;
  expect(Math.hypot(target.x-f.frame.pose.x,target.z-f.frame.pose.z)).toBeLessThan(BUG_CONFIG.net.radius);
  f.equip();f.swing();
  expect(f.bugs.read()).toMatchObject({held:null,lastEvent:{kind:'empty'}});expect(f.life.read().catchReceipts).toEqual({});
  expect(f.bugs.read().notice).toContain('网口');
 });
 it('respects backside facing, vertical reach and real trunk occlusion',async()=>{
  const f=await fixture();f.target();f.frame.pose.fx*=-1;f.frame.pose.fz*=-1;f.equip();f.swing();expect(f.bugs.read().held).toBeNull();
  f.tick(60);f.target();f.frame.pose.y=1;f.swing();expect(f.bugs.read().held).toBeNull();
  f.tick(60);f.target('trunk-beetle',{fx:gardenAnchors.beetleNormal.x,fz:gardenAnchors.beetleNormal.z});f.swing();expect(f.bugs.read().held).toBeNull();
  expect(f.bugs.read().notice).toContain('树干');expect(f.life.read().catchReceipts).toEqual({});
 });
 it('exposes a readable beetle warning interval and lets stopping recover it',async()=>{
  const f=await fixture();f.target();f.frame.pose.speed=.020;f.tick(12);
  expect(f.bugs.read().bugs[1]).toMatchObject({phase:'alert',stress:24});
  expect((BUG_CONFIG.species[1].fleeAt-BUG_CONFIG.species[1].warnAt)/BUG_CONFIG.species[1].stressPerTick).toBeGreaterThanOrEqual(48);
  f.frame.pose.speed=0;f.tick(30);expect(f.bugs.read().bugs[1]).toMatchObject({phase:'still',stress:0});
 });
 it('uses actual speed rather than the run/sneak stance label for alarm',async()=>{
  const f=await fixture();f.target();f.frame.stance='run';f.frame.pose.speed=0;f.tick(80);expect(f.bugs.read().bugs[1].stress).toBe(0);
  f.frame.stance='sneak';f.frame.crouching=true;f.frame.pose.speed=.00867;f.tick(80);expect(f.bugs.read().bugs[1].stress).toBe(0);
  f.frame.pose.speed=.060;f.tick(61);expect(['flee','hidden']).toContain(f.bugs.read().bugs[1].phase);
 });
 it('makes the beetle climb the actual trunk on escape instead of flying sideways',async()=>{
  const f=await fixture();f.target();f.frame.pose.speed=.060;f.tick(60);expect(f.bugs.read().bugs[1].phase).toBe('flee');
  const start=f.bugs.read().bugs[1];f.frame.pose.speed=0;f.tick(50);const climbing=f.bugs.read().bugs[1];
  expect(climbing.x).toBe(start.x);expect(climbing.z).toBe(start.z);expect(climbing.y).toBeGreaterThan(start.y);
  expect(climbing.progress).toBeGreaterThan(0);f.equip();f.swing();expect(f.bugs.read().held).toBeNull();
 });
 it('finishes a 60-frame swing before accepting another request',async()=>{
  const f=await fixture();f.equip();for(let i=1;i<=60;i++){f.bugs.action('swing');f.tick();expect(f.bugs.read().swing).toMatchObject({tick:i,number:1});}
  f.bugs.action('swing');f.tick();expect(f.bugs.read().swing).toMatchObject({tick:1,number:2});
 });
 it('applies the current menu owner before a previously queued swing',async()=>{
  const f=await fixture();f.target();f.equip();f.bugs.action('swing');f.frame.owner='menu';f.tick();
  expect(f.bugs.read().swing).toMatchObject({tick:0,number:0});expect(f.bugs.read().held).toBeNull();
  f.frame.owner='bugcatch';f.tick();expect(f.bugs.read().held).toBeNull();
 });
 it('keeps full catches in the net, consumes real packed food, and stores the same receipt once',async()=>{
  const f=await fixture({full:true});f.target();f.equip();f.swing();await f.settle();
  expect(f.bugs.read().delivery).toBe('full');const receipt=f.bugs.read().held!;expect(receipt).not.toBeNull();
  expect(await f.life.dispatch('use',{item:'wholemeal'})).toMatchObject({ok:true});f.bugs.action('retry');f.tick();await f.settle();
  expect(f.bugs.read()).toMatchObject({delivery:'stored',held:null});expect(f.life.read().catchReceipts[receipt.id]).toEqual(receipt);
  expect(invCount(f.life.read().bag,'insect-treebug')).toBe(1);expect(invCount(f.life.read().bag,'wholemeal')).toBe(0);
 });
 it('only permits explicit release for a confirmed full bag',async()=>{
  const f=await fixture({full:true});f.target();f.equip();f.swing();f.bugs.action('release');f.tick();expect(f.bugs.read().held).not.toBeNull();
  await f.settle();expect(f.bugs.read().delivery).toBe('full');f.bugs.action('release');f.tick();
  expect(f.bugs.read()).toMatchObject({delivery:'none',held:null});expect(f.life.read().catchReceipts).toEqual({});
 });
 it('stores the actual town minute on the capture event without resetting either clock or economic fields',async()=>{
  const f=await fixture(),before=f.life.read();f.frame.minute=650;f.target();f.equip();f.swing();await f.settle();
  const after=f.life.read();expect(after.events.find(e=>e.kind==='bug-rework.caught')).toMatchObject({townDay:1,minute:650});
  for(const key of ['wallet','bank','ledger','relations','preferences','attributes','fulfillment','sales','shifts','skills','clockCarry','realStartDate','realDate'] as const)expect(after[key]).toEqual(before[key]);
 });
 it('flushes the latest sub-period pose and equipment and restores them without another life bag',async()=>{
  const f=await fixture();f.equip();f.frame.pose={...f.frame.pose,x:BUG_CONFIG.spawn.x+.4,z:BUG_CONFIG.spawn.z-.7,fx:-1,fz:0};f.tick(3);await f.bugs.flush();
  const savedPose={...f.frame.pose};f.bugs.dispose();const again=await fixture({port:f.port,lifePort:f.lifePort});
  expect(again.bugs.restorePose()).toEqual(savedPose);expect(again.bugs.read().equipped).toBe(true);expect(again.bugs.read().tick).toBe(4);
 });
 it('replays durable pending after life commit without duplicating the insect',async()=>{
  const f=await fixture();f.target();f.equip();f.swing();await f.bugs.flush(); // Receipt committed, ack intentionally not ticked.
  expect(f.bugs.read().delivery).toBe('pending');const receipts=f.life.read().catchReceipts;expect(Object.keys(receipts)).toHaveLength(1);
  f.bugs.dispose();const again=await fixture({port:f.port,lifePort:f.lifePort});await again.bugs.flush();again.tick();await again.bugs.flush();
  expect(again.bugs.read().delivery).toBe('stored');expect(again.life.read().catchReceipts).toEqual(receipts);expect(invCount(again.life.read().bag,'insect-treebug')).toBe(1);
 });
 it('never submits to life before a durable held checkpoint exists',async()=>{
  class FailedCheckpoint extends MemorySavePort {fail=false;override async write(slot:string,env:SaveEnvelope){if(this.fail)throw Error('checkpoint full');return super.write(slot,env);}}
  const port=new FailedCheckpoint(),f=await fixture({port});f.target();f.equip();f.swing();port.fail=true;
  await expect(f.bugs.flush()).rejects.toThrow('checkpoint full');f.tick();expect(f.bugs.read().delivery).toBe('failed');expect(f.life.read().catchReceipts).toEqual({});
  port.fail=false;f.bugs.action('retry');f.tick();await f.settle();expect(f.bugs.read().delivery).toBe('stored');
 });
 it('upgrades the current town version without replacing the town state or legacy transaction fingerprints',async()=>{
  let initial=initialState('2026-12-01','town-upgrade',17);initial.hostTime=now();initial=applyCommand(initial,{id:'bank:old',kind:'deposit',amount:10,hostNow:now()});
  const old:Record<string,unknown>={...initial,version:2};delete old.catchReceipts;const port=new MemorySavePort();await port.write(LIFE_SLOT,sealEnvelope(old,{gameId:LIFE_CODEC.gameId,schema:1},now()));
  const life=await createLifeRuntime({port,now,realDate:'2026-12-01',birthday:17,lock:unlocked});live.push(life);
  expect(life.read()).toEqual({...old,version:3,catchReceipts:{}});expect(await life.dispatch('deposit',{id:'bank:old',amount:10})).toMatchObject({ok:true,replay:true});
  expect(life.read().wallet).toEqual(initial.wallet);expect(life.read().bank).toEqual(initial.bank);
 });
 it('binds all receipt fields, preserves full IDs for retry and retains the town transaction lock on refresh',async()=>{
  const f=await fixture({full:true}),r:CaptureReceipt={protocol:'game628.bug-rework.capture.v1',id:'bug-rework:test:1:trunk-beetle:1:net',spawnId:'bug-rework:test:1:trunk-beetle:1',speciesId:'trunk-beetle',itemKind:'insect-treebug',siteId:'park-tree-307',capturedTick:24,day:1};
  const bag=createLifeBagPort(f.life);expect(await bag.acceptCapture(r)).toMatchObject({status:'full'});expect(f.life.read().processed[r.id]).toBeUndefined();
  const second=await createLifeRuntime({port:f.lifePort,now,realDate:'2026-12-01',birthday:31,lock:unlocked});live.push(second);await second.dispatch('use',{item:'wholemeal'});
  expect(await bag.acceptCapture(r)).toMatchObject({status:'stored'});expect(await bag.acceptCapture(r)).toMatchObject({status:'duplicate'});
  expect(await bag.acceptCapture({...r,capturedTick:25})).toMatchObject({status:'rejected'});
  expect(await bag.acceptCapture({...r,itemKind:'insect-butterfly'})).toMatchObject({status:'rejected'});expect(invCount(f.life.read().bag,'insect-treebug')).toBe(1);
 });
});
