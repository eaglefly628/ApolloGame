import {describe,it,expect} from 'vitest';
import {initialState,applyCommand,validateState,type LifeState,type Command} from './cart/logic.js';
import {CASE_TIMES, causal} from './case-types.js';
import {recallCase} from './social-case.js';
import {projectCaseDates} from './case-dates.js';
import {createLifeRuntime} from './life-runtime.js';
import {MemorySavePort} from '@services/save/index.js';
const t0=Date.parse('2026-12-05T22:50:00Z'),eight=8*60*60*1000;
function step(s:LifeState,kind:string,args:Partial<Command>={}):LifeState{
 const c={id:kind+':'+s.revision,kind,hostNow:s.hostTime,...args};
 const next=applyCommand(s,{...c,caseDates:projectCaseDates(s,c)});expect(next.last?.ok,next.last?.message).toBe(true);validateState(next);return next;
}
function opening(relay:boolean,host=t0){let s=initialState('2026-12-06','social-tests');s.hostTime=host;s=step(s,'sleep');if(relay)s=step(s,'case-relay-request',{amount:1});return s;}
function offline(s:LifeState,realDate='2026-12-06'){return step(s,'offline',{hostNow:s.hostTime+eight,realDate});}
describe('authored local chain on the existing life cart',()=>{
 it('offline8h: each actor only knows their own source; no relay never gives Guilan the diagnosis',()=>{
  const before=opening(false),s=offline(before),order=causal(s);
  expect(s.townDay).toBe(2);expect(s.minute).toBe(14*60+50);
  expect(s.events.filter(e=>e.case?.orderId===order.orderId).map(e=>e.minute)).toEqual([425,735,735,775,785,798]);
  expect(order.promise?.status).toBe('fulfilled');expect(order.delivered).toBe(true);
  expect(s.stock['modern:2:wholemeal']).toBe(s.config.dailyStock.wholemeal-1);
  expect(s.sales[2]).toBe(s.config.prices.modern.wholemeal);
  expect(s.ledger).toEqual(before.ledger);expect(s.wallet).toEqual(before.wallet);expect(s.skills).toEqual(before.skills);
  expect(recallCase(s,'resident-03').answer).toContain('还没收到检查结果');
  expect(recallCase(s,'resident-19').answer).toContain('挡泥板');
  expect(recallCase(s,'resident-08').answer).toContain('露米给我看过');
  expect(s.knowledge['resident-03'].some(k=>s.events.find(e=>e.id===k.eventId)?.case?.claim==='fender-contact')).toBe(false);
  expect(s.events.filter(e=>e.case?.orderId===order.orderId)).toHaveLength(6);
  expect(s.events.some(e=>e.id==='offline-order:2')).toBe(false);
 });
 it('actual relay corrects only the receiver, while preserving the original guess and chain',()=>{
  const s=offline(opening(true)),view=recallCase(s,'resident-03');
  expect(view.answer).toContain('已经更正');
  const guess=view.entries.find(e=>e.text.includes('我当时猜'))!;
  expect(guess.correctedBy).toBe(causal(s).orderId+':relay');
  const correction=s.events.find(e=>e.id===guess.correctedBy)!;
  expect(correction.case?.evidence).toEqual([causal(s).orderId+':diagnosis']);
  expect(view.entries.find(e=>e.eventId===correction.id)?.from).toBe('resident-08');
  expect(s.knowledge['resident-04']?.some(k=>k.eventId===correction.id)??false).toBe(false);
 });
 it('same time reload, new id retry, and host rollback do not repeat events, stock, relations or money',()=>{
  const s=offline(opening(true)),again=step(s,'offline',{hostNow:t0+eight,realDate:'2026-12-06'}),back=step(again,'offline',{hostNow:t0,realDate:'2026-12-06'});
  for(const current of [again,back]){expect(current.events).toEqual(s.events);expect(current.knowledge).toEqual(s.knowledge);expect(current.stock).toEqual(s.stock);expect(current.ledger).toEqual(s.ledger);expect(current.relations).toEqual(s.relations);expect(current.hostTime).toBe(t0+eight);}
 });
 it('learned and occurred timestamps are projected to the event date, not the return date',()=>{
  const late=Date.parse('2026-12-06T15:40:00Z');
  const s=offline(opening(true,late),'2026-12-07');expect(s.realDate).toBe('2026-12-07');
  const events=s.events.filter(e=>e.case?.orderId===causal(s).orderId);
  expect(events.find(e=>e.kind==='case-reserve')?.realDate).toBe('2026-12-06');
  expect(events.find(e=>e.kind==='case-diagnosis')?.realDate).toBe('2026-12-07');
  expect(recallCase(s,'resident-03',{date:'2026-12-05'}).entries).toEqual([]);
  expect(recallCase(s,'resident-03',{date:'2026-12-06'}).answer).not.toContain('已经更正');
  expect(recallCase(s,'resident-03',{date:'2026-12-07'}).answer).toContain('已经更正');
 });
 it('months later recall follows the known source and still cannot infer an unreceived correction',()=>{
  let s=offline(opening(false));s=step(s,'real-date',{realDate:'2027-03-06'});
  expect(recallCase(s,'resident-03',{date:'2026-12-06'}).answer).toContain('猜是刹车');
  s=step(s,'location',{target:'bakery-room'});s=step(s,'case-relay-now');
  expect(recallCase(s,'resident-03').answer).toContain('已经更正');
  expect(recallCase(s,'resident-03',{date:'2026-12-06'}).answer).toContain('还没收到');
 });
 it('a fabricated early relay is rejected and leaves committed records unchanged',()=>{
  const s=opening(false),next=applyCommand(s,{id:'early',kind:'case-relay-now'});
  expect(next.last?.ok).toBe(false);expect(next.events).toEqual(s.events);expect(next.knowledge).toEqual(s.knowledge);expect(next.stock).toEqual(s.stock);
 });
 it('legacy state is extended without fabricating already-past history or resetting savings',()=>{
  const old=initialState('2026-12-06','legacy');delete old.causal;old.townDay=4;old.minute=780;
  const original=structuredClone(old),next=step(old,'clock',{day:4,minute:781});
  expect(causal(next).day).toBe(5);expect(next.events).toEqual(original.events);expect(next.ledger).toEqual(original.ledger);expect(next.wallet).toEqual(original.wallet);expect(old).toEqual(original);
 });
 it('asking and reading does not turn the player into an omniscient witness',()=>{
  let s=offline(opening(false));const prior=structuredClone(s);recallCase(s,'resident-03');expect(s).toEqual(prior);
  s=step(s,'location',{target:'bakery-room'});s=step(s,'case-ask',{target:'resident-03'});
  const heard=s.knowledge.player.filter(k=>k.from==='resident-03').at(-1)!;
  expect(heard.facts[0]).toContain('猜是刹车');expect(heard.facts[0]).not.toContain('已经更正');expect(heard.source).toBe('hearsay');
 });
});

describe('single midday schedule and forward-only case upgrade',()=>{
 it('shares the authored lunch appointments as one timing source',()=>{
  expect(CASE_TIMES).toEqual({reserve:425,coffee:735,diagnose:775,repair:785,pickup:798,pickupClose:810});
  expect(initialState('2026-12-06').causal?.version).toBe(2);
 });

 // Controlled raw-state fixtures of the old candidate: preserve already recorded
 // morning facts and receipts; these are not a second production scheduler.
 const oldTimes={reserve:422,coffee:428,diagnose:438,repair:442,pickup:447};
 function legacyAt(stage:'reserve'|'coffee'|'diagnose'|'pickup'){
  const s=step(opening(false),'clock',{day:2,minute:CASE_TIMES[stage]});
  s.causal!.version=1;s.minute=oldTimes[stage];
  const minutes:Record<string,number>={'case-reserve':422,'case-symptom':428,'case-guess':428,'case-diagnosis':438,'case-repair':442,'case-pickup':447};
  for(const e of s.events)if(minutes[e.kind]!==undefined)e.minute=minutes[e.kind];
  for(const list of Object.values(s.knowledge))for(const k of list){const e=s.events.find(e=>e.id===k.eventId)!;if(e.case)k.learned.minute=e.minute;}
  validateState(s);return JSON.parse(JSON.stringify(s)) as LifeState;
 }
 it('reads completed v1 raw history without mutating it and never replays its finished case',()=>{
  const old=legacyAt('pickup'),prior=structuredClone(old);
  recallCase(old,'resident-03');projectCaseDates(old,{id:'read-only',kind:'clock'});
  expect(old).toEqual(prior);
  const next=step(old,'clock',{day:2,minute:448});
  expect(next.causal?.version).toBe(2);expect(old.causal?.version).toBe(1);
  for(const key of ['events','knowledge','memories','stock','sales','fulfillment','ledger','wallet','bank','relations'] as const)expect(next[key]).toEqual(prior[key]);
  expect(next.causal?.completed).toEqual(prior.causal!.completed);
  expect(next.causal?.orderId).toBe(prior.causal!.orderId);
 });
 it.each(['reserve','coffee','diagnose'] as const)('moves only untriggered appointments of a partial v1 %s case into lunch',stage=>{
  const old=legacyAt(stage),prior=structuredClone(old);
  let s=step(old,'clock',{day:2,minute:CASE_TIMES.coffee-1});
  expect(s.causal?.version).toBe(2);expect(s.events).toEqual(prior.events);
  s=step(s,'clock',{day:2,minute:CASE_TIMES.diagnose});
  s=step(s,'clock',{day:2,minute:CASE_TIMES.pickup});
  expect(s.causal?.delivered).toBe(true);expect(s.causal?.orderId).toBe(prior.causal!.orderId);
  for(const e of prior.events)expect(s.events.find(next=>next.id===e.id)).toEqual(e);
  for(const list of Object.values(prior.knowledge))for(const k of list){const owner=Object.keys(prior.knowledge).find(who=>prior.knowledge[who]===list)!;const next=s.knowledge[owner].find(next=>next.eventId===k.eventId)!;expect(next.learned).toEqual(k.learned);expect(next.facts).toEqual(k.facts);}
  expect(s.events.filter(e=>e.kind==='case-reserve')).toHaveLength(1);
  expect(s.events.filter(e=>e.kind==='case-diagnosis')).toHaveLength(1);
  expect(s.events.find(e=>e.kind==='case-repair')?.minute).toBe(CASE_TIMES.repair);
  expect(s.events.find(e=>e.kind==='case-pickup')?.minute).toBe(CASE_TIMES.pickup);
  expect(s.stock).toEqual(prior.stock);expect(s.ledger).toEqual(prior.ledger);expect(s.wallet).toEqual(prior.wallet);
 });
});
describe('same SavePort transaction and re-entry',()=>{
 it('a stale tab projects event dates only after refreshing the authoritative save inside the lock',async()=>{
  const port=new MemorySavePort();let now=Date.parse('2026-01-31T15:50:00Z');const lock=async<T>(f:()=>Promise<T>)=>f();
  const a=await createLifeRuntime({port,now:()=>now,realDate:'2026-01-31',birthday:31,lock});
  const b=await createLifeRuntime({port,now:()=>now,realDate:'2026-01-31',birthday:31,lock});
  await a.dispatch('sleep',{id:'authoritative-sleep'});now+=eight;
  expect((await b.dispatch('offline',{id:'stale-recovery',realDate:'2026-02-01'})).ok).toBe(true);
  const state=b.read(),events=state.events.filter(e=>e.case);expect(events).toHaveLength(6);
  expect(events.every(e=>e.realDate==='2026-02-01')).toBe(true);a.dispose();b.dispose();
 });
 it('a sold-out reservation does not brick re-entry or roll back the offline watermark',async()=>{
  const port=new MemorySavePort();let now=t0;const lock=async<T>(f:()=>Promise<T>)=>f();
  let r=await createLifeRuntime({port,now:()=>now,realDate:'2026-12-06',birthday:31,lock});
  await r.dispatch('sleep',{id:'sleep'});await r.dispatch('location',{target:'bakery-room'});
  for(let n=0;n<6;n++){const id=r.beginQuote();expect((await r.dispatch('buy',{id,item:'wholemeal',amount:1,target:'wholemeal-shelf'})).ok).toBe(true);}
  const prior=r.read();r.dispose();now+=eight;
  r=await createLifeRuntime({port,now:()=>now,realDate:'2026-12-06',birthday:31,lock});const after=r.read();
  expect(after.hostTime).toBe(now);expect(after.causal?.reserved).toBe(false);expect(after.wallet).toEqual(prior.wallet);expect(after.bag).toEqual(prior.bag);
  expect(after.events.some(e=>e.case?.claim==='reservation-unavailable')).toBe(true);r.dispose();
 });
 it('sleeping across the authored day resolves that day, without advancing the real calendar',()=>{
  const s=step(opening(false),'sleep');expect(s.townDay).toBe(3);expect(s.realDate).toBe('2026-12-06');
  expect(s.causal?.delivered).toBe(true);expect(s.events.filter(e=>e.case).every(e=>e.townDay===2)).toBe(true);
  expect(s.skills.bikeRepair).toBe(0);expect(s.ledger.some(t=>t.id.startsWith('bike-wage:'))).toBe(false);
 });
 it('rejects malformed case state and broken evidence before accepting a save',()=>{
  const s=offline(opening(false));const a=structuredClone(s);(a.causal!.bike as any).doneBy='invented';expect(()=>validateState(a)).toThrow();
  const b=structuredClone(s);b.events.find(e=>e.case?.claim==='fender-contact')!.case!.evidence=['missing-fact'];expect(()=>validateState(b)).toThrow();
 });
 it('8h persisted reopen settles once, including after another reopen at the exact same instant',async()=>{
  const port=new MemorySavePort();let now=t0;const lock=async<T>(f:()=>Promise<T>)=>f();
  let runtime=await createLifeRuntime({port,now:()=>now,realDate:'2026-12-06',birthday:31,lock});
  expect((await runtime.dispatch('sleep',{id:'sleep'})).ok).toBe(true);
  expect((await runtime.dispatch('case-relay-request',{id:'relay',amount:1})).ok).toBe(true);runtime.dispose();now+=eight;
  runtime=await createLifeRuntime({port,now:()=>now,realDate:'2026-12-06',birthday:31,lock});const first=runtime.read();expect(recallCase(first,'resident-03').answer).toContain('已经更正');runtime.dispose();
  runtime=await createLifeRuntime({port,now:()=>now,realDate:'2026-12-06',birthday:31,lock});expect(runtime.read()).toEqual(first);runtime.dispose();
 });
});
