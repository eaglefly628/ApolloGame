import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {MemorySavePort,sealEnvelope,type SaveEnvelope} from '@services/save/index.js';
import {applyCommand,initialState,validateState,type Command,type LifeState} from './cart/logic.js';
import {cafe,recallCafe,cafeConfig} from './cafe.js';
import {createLifeRuntime} from './life-runtime.js';
const date='2026-12-06',slot='wutong-morning-v01',codec={gameId:'game628-town-npc-runtime-v01',schema:1};
function fixture(){
 let s=initialState(date,'cafe-spec',31),n=0;
 return {get state(){return s;},command(kind:string,args:Partial<Command>={},ok=true){s=applyCommand(s,{id:'c'+ ++n,kind,...args});validateState(s);expect(s.last?.ok,s.notice).toBe(ok);return s;},replace(v:LifeState){s=v;}};
}
function accepted(){const f=fixture();f.command('clock',{day:1,minute:1010});f.command('location',{target:'catcafe-window'});f.command('cafe-accept');return f;}
function completed(){const f=accepted();f.command('cafe-begin',{target:'n1'});f.command('clock',{day:1,minute:1013});f.command('cafe-finish',{target:'n1'});return f;}
function paid(){const f=completed();f.command('cafe-pay',{target:cafe(f.state).shiftId});return f;}

describe('actual cafe cart rules',()=>{
 it('read projections preserve an original save without optional cafe state',()=>{
  const s=initialState(date),before=structuredClone(s);delete s.causal;delete before.causal;validateState(s);
  expect(cafe(s).stage).toBe('available');expect(recallCafe(s).animal.recognizesPlayer).toBe(false);expect(s).toEqual(before);
 });
 it('requires real game location, era and Mira working window, rejects arbitrary inputs',()=>{
  const f=fixture();f.command('cafe-accept',{},false);f.command('clock',{day:1,minute:1010});f.command('cafe-accept',{},false);
  f.command('location',{target:'catcafe-window'});f.command('cafe-accept',{amount:100},false);f.command('cafe-unknown',{},false);
  f.command('era',{era:'ancient'});f.command('cafe-accept',{},false);f.command('era',{era:'modern'});f.command('cafe-accept');
  f.command('clock',{day:1,minute:1245});f.command('cafe-begin',{target:'late'},false);
 });
 it('requires full duration and original nonce, then only marks ready before pay',()=>{
  const f=accepted(),before={wallet:structuredClone(f.state.wallet),skills:structuredClone(f.state.skills)};
  f.command('cafe-finish',{target:'n1'},false);f.command('cafe-begin',{target:'n1'});f.command('clock',{day:1,minute:1012});
  f.command('cafe-finish',{target:'n1'},false);f.command('clock',{day:1,minute:1013});f.command('cafe-finish',{target:'wrong'},false);f.command('cafe-finish',{target:'n1'});
  expect(cafe(f.state).stage).toBe('ready');expect(f.state.wallet).toEqual(before.wallet);expect(f.state.skills).toEqual(before.skills);expect(recallCafe(f.state).animal.entries).toEqual([]);
 });
 it('saves one factual care with player experience, Mira witness and animal-appropriate memory',()=>{
  const f=completed(),before=structuredClone(f.state);f.command('cafe-pay',{target:cafe(f.state).shiftId});
  expect(f.state.wallet.common).toBe(before.wallet.common+12);expect(f.state.skills.animalCare).toBe(before.skills.animalCare+2);
  const recall=recallCafe(f.state),fact=f.state.events.find(e=>e.id===recall.animal.entries[0].eventId)!;
  expect(recall.mira.entries).toHaveLength(1);expect(recall.animal.entries).toHaveLength(1);expect(recall.mira.entries[0].eventId).toBe(fact.id);expect(fact.cafe?.completion.stamp.minute).toBe(1013);
  expect(f.state.knowledge['resident-07']?.some(k=>k.eventId===fact.id)??false).toBe(false);expect(f.state.knowledge['animal-wapian']).toBeUndefined();expect(f.state.people).toHaveLength(30);expect(f.state.relations.some(r=>r.from==='animal-wapian'||r.to==='animal-wapian')).toBe(false);
 });
 it('same command and different command payment retries never double pay or skill',()=>{
  const f=completed(),id=cafe(f.state).shiftId;f.command('cafe-pay',{id:'pay-original',target:id});const first=structuredClone(f.state);
  f.command('cafe-pay',{id:'pay-original',target:id});f.command('cafe-pay',{id:'pay-another',target:id});
  expect(f.state.wallet).toEqual(first.wallet);expect(f.state.skills).toEqual(first.skills);expect(f.state.events).toEqual(first.events);expect(f.state.ledger).toEqual(first.ledger);expect(recallCafe(f.state)).toEqual(recallCafe(first));
  f.command('cafe-pay',{id:'pay-original',target:'other'},false);
 });
 it('begin retries preserve start and cancelled nonces cannot be reused',()=>{
  const f=accepted();f.command('cafe-begin',{target:'n1'});const begin=structuredClone(cafe(f.state).beginLease);f.command('clock',{day:1,minute:1011});f.command('cafe-begin',{target:'n1'});expect(cafe(f.state).beginLease).toEqual(begin);
  f.command('cafe-cancel',{target:'n1'});f.command('cafe-begin',{target:'n1'},false);f.command('cafe-begin',{target:'n2'});expect(cafe(f.state).stage).toBe('observing');
 });
 it.each(['location','offline','sleep','era','close'])('%s interrupts only unfinished care, never rewards unattended time',kind=>{
  const f=accepted();f.command('cafe-begin',{target:'n1'});const wallet=structuredClone(f.state.wallet),skill=f.state.skills.animalCare;
  if(kind==='location')f.command('location',{target:'crowd-street'});
  if(kind==='offline')f.command('offline',{realDate:date,hostNow:f.state.hostTime+8*60*60*1000});
  if(kind==='sleep'){f.command('location',{target:'home-room'});f.command('sleep');}
  if(kind==='era')f.command('era',{era:'ancient'});
  if(kind==='close')f.command('clock',{day:1,minute:1245});
  expect(Object.values(f.state.cafe!.shifts).some(s=>s.stage==='observing')).toBe(false);expect(f.state.wallet).toEqual(wallet);expect(f.state.skills.animalCare).toBe(skill);expect(recallCafe(f.state).animal.recognizesPlayer).toBe(false);
 });
 it('completed previous-day labor stays payable with original date, time and price snapshot',()=>{
  const f=completed(),id=cafe(f.state).shiftId,completion=structuredClone(f.state.cafe!.shifts[id].completion);
  f.command('location',{target:'home-room'});f.command('sleep');f.command('clock',{day:2,minute:1010});f.command('location',{target:'catcafe-window'});
  expect(cafe(f.state).shiftId).toBe(id);expect(cafe(f.state).pendingReady).toEqual([id]);f.command('cafe-accept',{},false);f.command('cafe-pay',{target:id});
  expect(f.state.events.find(e=>e.cafe)?.cafe?.completion).toEqual(completion);expect(recallCafe(f.state).animal.entries[0].stamp).toEqual(completion!.stamp);
  f.command('cafe-accept');expect(cafe(f.state).day).toBe(2);
 });
 it('quotes are preserved per accepted order instead of silently repricing',()=>{
  const f=accepted(),id=cafe(f.state).shiftId;f.state.cafe!.shifts[id].quote={wage:17,animalCareXp:3,quietMinutes:4};validateState(f.state);
  f.command('cafe-begin',{target:'n1'});f.command('clock',{day:1,minute:1013});f.command('cafe-finish',{target:'n1'},false);f.command('clock',{day:1,minute:1014});f.command('cafe-finish',{target:'n1'});const before=f.state.wallet.common;f.command('cafe-pay',{target:id});expect(f.state.wallet.common-before).toBe(17);expect(f.state.skills.animalCare).toBe(3);
 });
 it.each(['animal-owner','extra-animal','missing-receipt','wrong-quote','unrelated-witness','missing-human-memory','missing-animal-memory','unpaid-with-memory'])('rejects corrupt %s state',damage=>{
  const f=paid(),s=structuredClone(f.state),event=s.events.find(e=>e.cafe)!,id=cafe(s).shiftId;
  if(damage==='animal-owner')s.knowledge['animal-wapian']=structuredClone(s.knowledge['resident-05']);
  if(damage==='extra-animal')s.cafe!.animalMemories['other-cat']=[];
  if(damage==='missing-receipt')s.ledger=s.ledger.filter(t=>!t.id.startsWith('cafe-wage:'));
  if(damage==='wrong-quote')event.cafe!.wage++;
  if(damage==='unrelated-witness')s.knowledge['resident-07']=[structuredClone(s.knowledge['resident-05'].find(k=>k.eventId===event.id)!)];
  if(damage==='missing-human-memory')s.memories['resident-05']=s.memories['resident-05'].filter(m=>m.id!==event.id);
  if(damage==='missing-animal-memory')s.cafe!.animalMemories['animal-wapian']=[];
  if(damage==='unpaid-with-memory')s.cafe!.shifts[id].stage='ready';
  expect(()=>validateState(s)).toThrow();
 });
});
class FaultPort extends MemorySavePort {fault:'before'|'after'|undefined;override async write(slot:string,e:SaveEnvelope){const f=this.fault;this.fault=undefined;if(f==='before')throw Error('rejected write');await super.write(slot,e);if(f==='after')throw Error('lost acknowledgement');}}
const lock=async<T>(task:()=>Promise<T>)=>task();
async function runtimeReady(port:MemorySavePort,now:number){
 const r=await createLifeRuntime({port,now:()=>now,realDate:date,birthday:31,lock});
 for(const [kind,args]of [['clock',{day:1,minute:1010}],['location',{target:'catcafe-window'}],['cafe-accept',{}],['cafe-begin',{target:'n1'}],['clock',{day:1,minute:1013}],['cafe-finish',{target:'n1'}]] as const)expect((await r.dispatch(kind,args)).ok).toBe(true);return r;
}
describe('actual SavePort cafe transaction boundary',()=>{
 it.each(['before','after'] as const)('%s write fault is atomic, retry commits exactly once',async fault=>{
  const p=new FaultPort(),r=await runtimeReady(p,1796558400000),before=r.read(),id=cafe(before).shiftId;p.fault=fault;const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  try{
   const result=await r.dispatch('cafe-pay',{id:'pay-retry',target:id});expect(result.ok).toBe(fault==='after');if(fault==='before')expect(r.read()).toEqual(before);
   expect((await r.dispatch('cafe-pay',{id:'pay-retry',target:id})).ok).toBe(true);expect((await r.dispatch('cafe-pay',{id:'pay-retry',target:id})).replay).toBe(true);
   expect(r.read().ledger.filter(t=>t.id==='cafe-wage:'+id)).toHaveLength(1);expect(r.read().skills.animalCare-before.skills.animalCare).toBe(2);expect(recallCafe(r.read()).mira.entries).toHaveLength(1);expect(recallCafe(r.read()).animal.entries).toHaveLength(1);
  }finally{warn.mockRestore();r.dispose();}
 });
 it('original R4 envelope loads directly without resealing or resetting source history',async()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/r4-legacy.json',import.meta.url),'utf8'));
  const record=fixture.storage.origins[0].indexedDB[0].stores[0].records.find((r:{key:string})=>r.key.endsWith(':'+slot)),original=JSON.parse(record.value) as SaveEnvelope,before=original.data as LifeState;
  expect(before.causal).toBeUndefined();expect(before.cafe).toBeUndefined();const port=new MemorySavePort();await port.write(slot,original);
  const r=await createLifeRuntime({port,now:()=>before.hostTime,realDate:before.realDate,birthday:31,lock});
  try{expect(r.read()).toEqual(before);expect((await port.read(slot))!.checksum).toBe(original.checksum);}finally{r.dispose();}
 });
 it('eight-hour offline recovery cancels pending observation and never pays it',async()=>{
  const p=new MemorySavePort(),now=1796558400000;let r=await createLifeRuntime({port:p,now:()=>now,realDate:date,birthday:31,lock});
  for(const [kind,args]of [['clock',{day:1,minute:1010}],['location',{target:'catcafe-window'}],['cafe-accept',{}],['cafe-begin',{target:'n1'}]] as const)expect((await r.dispatch(kind,args)).ok).toBe(true);
  const before=r.read();r.dispose();r=await createLifeRuntime({port:p,now:()=>now+8*60*60*1000,realDate:date,birthday:31,lock});
  try{expect(r.read().wallet).toEqual(before.wallet);expect(r.read().skills.animalCare).toBe(0);expect(Object.values(r.read().cafe!.shifts).some(s=>s.stage==='observing')).toBe(false);expect(recallCafe(r.read()).animal.entries).toEqual([]);}finally{r.dispose();}
 });
});
