// Independent review regressions promoted from evidence on the implementer request.
// Original failing logs remain under evidence/; these assertions were not weakened.
// Dedupe negative control: evidence/dedupe.vitest.config.mjs removes exactly one
// `const old=s.processed[c.id];` anchor in memory; no production file is rewritten.
import{describe,it,expect,vi}from'vitest';
import{createLifeRuntime,codec,SLOT,type LifeRuntime}from'./life-runtime.js';
import{MemorySavePort,sealEnvelope,openEnvelope}from'../../src/services/save/index.js';
import{initialState,applyCommand,validateState,type LifeState}from'../../library/game628-life-slice/logic.js';
import{invAdd,invCount}from'../../src/skills/tier2/inventory.js';
import{stores}from'./shop.js';
import economy from'../../library/game628-life-slice/economy.json';

describe('Initial defects',()=>{
const make=(port=new MemorySavePort())=>createLifeRuntime({port,now:()=>1000,realDate:'2026-12-01'});
it('purchases require an actual permitted shelf quote, not just bakery room location',async()=>{
 const life=await make();await life.setLocation('bakery-room');const before=life.read();
 const result=await life.economy.buy(stores[0],'cup',1);const after=life.read();
 console.log('[independent-buy-bypass]',JSON.stringify({quoted:false,storeProducts:stores[0].products.map(p=>p.id),item:'cup',result,walletBefore:before.wallet.common,walletAfter:after.wallet.common,bag:after.bag.items}));
 expect(result.ok).toBe(false);expect(after.wallet).toEqual(before.wallet);life.dispose();
});
it('read exposes committed state only while an async save is pending',async()=>{
 const port=new MemorySavePort(),life=await make(port);let release!:()=>void;const write=port.write.bind(port);vi.spyOn(port,'write').mockImplementation(async(slot,env)=>{await new Promise<void>(resolve=>{release=resolve;});await write(slot,env);});
 const p=life.dispatch('deposit',{amount:10,id:'slow-deposit'});const live=life.read(),disk=openEnvelope((await port.read(SLOT))!,codec)as any;release();await p;
 console.log('[independent-before-save]',JSON.stringify({live:live.wallet.common,disk:disk.wallet.common}));expect(live.wallet.common).toBe(disk.wallet.common);life.dispose();
});
it('a throwing observer cannot leave unsaved money and a permanently busy runtime',async()=>{
 const port=new MemorySavePort(),life=await make(port);life.onChange(()=>{throw Error('injected observer failure');});let error='';try{await life.dispatch('deposit',{amount:10,id:'listener-failure'});}catch(e){error=String(e);}
 const live=life.read(),disk=openEnvelope((await port.read(SLOT))!,codec)as any;console.log('[independent-observer-failure]',JSON.stringify({error,busy:life.busy(),live:live.wallet.common,disk:disk.wallet.common}));expect(life.busy()).toBe(false);expect(live.wallet).toEqual(disk.wallet);life.dispose();
});
it('malformed caller arguments are rejected without poisoning the dispatch lane',async()=>{
 const life=await make();let error='';try{await life.dispatch('deposit',{amount:1n}as any);}catch(e){error=String(e);}console.log('[independent-malformed]',JSON.stringify({error,busy:life.busy()}));expect(life.busy()).toBe(false);life.dispose();
});
it('well-checksummed impossible identity or bag capacity is rejected rather than loaded',async()=>{
 const s=initialState('2026-12-01');s.people[0].id='unknown-resident';s.bag.slots=-1;expect(()=>validateState(s)).toThrow();
 const s2=initialState('2026-12-01');s2.people[0].id='unknown-resident';const port=new MemorySavePort();await port.write(SLOT,sealEnvelope(s2,codec,1000));let loaded=false;try{const life=await make(port);loaded=true;life.dispose();}catch{}
 console.log('[independent-invalid-identities]',JSON.stringify({loaded}));expect(loaded).toBe(false);
});

});

describe('Business replay and clocks',()=>{
const make=(port=new MemorySavePort(),extra:any={})=>createLifeRuntime({port,now:()=>1000,realDate:'2026-12-01',...extra});
let seq=1;async function act(l:LifeRuntime,kind:string,arg:any={}){const r=await l.dispatch(kind,{id:'independent-'+seq++,...arg});expect(r.ok,kind+': '+r.message).toBe(true);return r;}
async function complete(l:LifeRuntime,remember=false){await l.setLocation('bakery-room');await act(l,'start');await act(l,'read-order');await act(l,remember?'remember':'ask');l.beginQuote('display-bakery-room-wholemeal',seq++);await act(l,'take',{item:'wholemeal'});await act(l,'bag');await act(l,'serve');}
it('stable birth reassignment,30 identities,18 archives and70 directed relations begin without player hindsight',async()=>{const l=await make(undefined,{birthday:8}),s=l.read();expect(s.people).toHaveLength(30);expect(s.people.find(p=>p.id==='resident-08')!.birthday).toBe(31);expect(s.events.filter(e=>e.prehistory)).toHaveLength(18);expect(s.relations.filter(r=>r.from!=='player'&&r.to!=='player')).toHaveLength(70);expect(s.memories.player??[]).toEqual([]);expect(s.events.filter(e=>e.prehistory).every(e=>e.realDate===null&&e.townDay<1)).toBe(true);l.dispose();});
it('two shifts share real date, pay once per town day, persist and reject same-ID conflicting payload',async()=>{const p=new MemorySavePort(),l=await make(p);await complete(l);await act(l,'pay',{id:'independent-pay1'});const once=l.read();expect(once.wallet.common).toBe(60);expect((await l.dispatch('pay',{id:'independent-pay1'})).ok).toBe(true);expect(l.read().ledger).toEqual(once.ledger);expect((await l.dispatch('deposit',{id:'independent-pay1',amount:1})).ok).toBe(false);expect(l.read().wallet).toEqual(once.wallet);await act(l,'sleep');expect(l.read().realDate).toBe('2026-12-01');expect(l.read().townDay).toBe(2);await complete(l,true);await act(l,'pay',{id:'independent-pay2'});expect(l.read().wallet.common).toBe(80);expect(l.read().ledger.filter(t=>t.id.startsWith('wage:'))).toHaveLength(2);const saved=l.read();l.dispose();const resumed=await make(p);expect(resumed.read()).toEqual(saved);const external=resumed.read();external.wallet.common=1000000;expect(resumed.read().wallet.common).toBe(80);resumed.dispose();});
it('an unfinished skipped shift earns neither wages nor task completion skills',async()=>{const l=await make();await l.setLocation('bakery-room');await act(l,'start');await act(l,'read-order');await act(l,'sleep');expect(l.read().wallet.common).toBe(40);expect(l.read().skills).toEqual({preparation:0,service:0});expect(Object.values(l.read().shifts)[0].stage).toBe('missed');l.dispose();});
it('cross-era roundtrip preserves one bag and wallet; unavailable watch use and duplicate quote do not clone items',async()=>{const p=new MemorySavePort(),l=await make(p);await l.setLocation('bakery-room');l.beginQuote('display-bakery-room-wholemeal',seq++);expect((await l.economy.buy(stores[0],'wholemeal',1)).ok).toBe(true);const bought=l.read();expect((await l.economy.buy(stores[0],'wholemeal',1)).ok).toBe(true);expect(l.read().bag).toEqual(bought.bag);await act(l,'era',{era:'ancient'});const bag=l.read().bag,wallet=l.read().wallet;expect((await l.dispatch('use',{item:'watch'})).ok).toBe(false);expect(l.read().bag).toEqual(bag);await act(l,'era',{era:'modern'});expect(l.read().bag).toEqual(bag);expect(l.read().wallet).toEqual(wallet);l.dispose();const again=await make(p);expect(again.read().bag).toEqual(bag);again.dispose();});
it('checksum corruption and orphan save index do not reset a fresh opening wallet over the bad slot',async()=>{const p=new MemorySavePort(),env=sealEnvelope(initialState('2026-12-01'),codec,1000);(env.data as LifeState).wallet.common=999;await p.write(SLOT,env);await expect(make(p)).rejects.toThrow();expect((await p.read(SLOT))!.checksum).toBe(env.checksum);});
it('completed unpaid work remains claimable after sleep rather than becoming an orphan wage',async()=>{const l=await make();await complete(l);const id=Object.values(l.read().shifts)[0].id;await act(l,'sleep');await l.setLocation('bakery-room');const result=await l.dispatch('pay',{target:id});console.log('[independent-unpaid]',JSON.stringify({completed:Object.values(l.read().shifts)[0],result,wallet:l.read().wallet.common}));expect(result.ok).toBe(true);expect(l.read().wallet.common).toBe(60);l.dispose();});

});

describe('Quote integrity',()=>{
const target='display-bakery-room-wholemeal';const make=()=>createLifeRuntime({port:new MemorySavePort(),now:()=>1000,realDate:'2026-12-01'});
it('raw buy dispatch must honor the same revision binding as economy.buy',async()=>{const l=await make();await l.setLocation('bakery-room');const before=l.read();l.beginQuote(target,99);const id=`${before.saveId}:quote:${before.revision}:${target}:99`;await l.dispatch('deposit',{id:'independent-stale-deposit',amount:1});const throughFacade=await l.economy.buy(stores[0],'wholemeal',1);const raw=await l.dispatch('buy',{id,item:'wholemeal',amount:1,target});console.log('[independent-stale-quote]',JSON.stringify({throughFacade,raw,wallet:l.read().wallet.common}));expect(throughFacade.ok).toBe(false);expect(raw.ok).toBe(false);l.dispose();});
it('same quote ID with different quantity rejects payload conflict even after a successful purchase',async()=>{const l=await make();await l.setLocation('bakery-room');l.beginQuote(target,100);expect((await l.economy.buy(stores[0],'wholemeal',1)).ok).toBe(true);const before=l.read();const conflict=await l.economy.buy(stores[0],'wholemeal',2);console.log('[independent-quote-payload]',JSON.stringify({conflict,unchanged:JSON.stringify(before)===JSON.stringify(l.read())}));expect(conflict.ok).toBe(false);expect(l.read()).toEqual(before);l.dispose();});

});

describe('Fresh state validation',()=>{
it.each(['invalid-date','zero-capacity'])('invalid fresh options %s must not create an unusable save slot',async kind=>{const port=new MemorySavePort(),config=structuredClone(economy);if(kind==='zero-capacity')config.bagSlots=0;let accepted=false;try{const life=await createLifeRuntime({port,now:()=>1000,realDate:kind==='invalid-date'?'2026-02-30':'2026-12-01',config});accepted=true;life.dispose();}catch{}const persisted=!!await port.read(SLOT);console.log('[independent-fresh-validation]',JSON.stringify({kind,accepted,persisted}));expect(accepted).toBe(false);expect(persisted).toBe(false);});
it('negative tunable prices must not turn a real shelf purchase into a money source',async()=>{const port=new MemorySavePort(),config=structuredClone(economy);config.prices.modern.croissant=-7;let life:Awaited<ReturnType<typeof createLifeRuntime>>|undefined;try{life=await createLifeRuntime({port,now:()=>1000,realDate:'2026-12-01',config});}catch{return;}await life.setLocation('bakery-room');life.beginQuote('display-bakery-room-croissant',9);const result=await life.economy.buy(stores[0],'croissant',1);console.log('[independent-negative-price]',JSON.stringify({result,wallet:life.read().wallet.common}));expect(result.ok).toBe(false);expect(life.read().wallet.common).toBe(40);life.dispose();});

});

describe('Persistence transaction',()=>{
const make=(port:MemorySavePort)=>createLifeRuntime({port,now:()=>1000,realDate:'2026-12-01'});
it('failed save leaves committed state and disk unchanged and permits the same request to retry',async()=>{const p=new MemorySavePort(),l=await make(p),before=l.read();vi.spyOn(p,'write').mockRejectedValueOnce(Error('injected disk full'));const failed=await l.dispatch('deposit',{id:'independent-save-retry',amount:10});expect(failed.ok).toBe(false);expect(l.read()).toEqual(before);expect(openEnvelope((await p.read(SLOT))!,codec)).toEqual(before);expect(l.busy()).toBe(false);expect((await l.dispatch('deposit',{id:'independent-save-retry',amount:10})).ok).toBe(true);const once=l.read();expect(once.wallet.common).toBe(30);expect((await l.dispatch('deposit',{id:'independent-save-retry',amount:10})).ok).toBe(true);expect(l.read().ledger).toEqual(once.ledger);l.dispose();});
it('in-flight save rejects concurrent actions and flush waits for durable commit',async()=>{const p=new MemorySavePort(),l=await make(p),before=l.read();let release!:()=>void;const write=p.write.bind(p);vi.spyOn(p,'write').mockImplementation(async(slot,env)=>{await new Promise<void>(r=>{release=r;});await write(slot,env);});const pending=l.dispatch('deposit',{id:'independent-concurrent',amount:20});expect((await l.dispatch('withdraw',{amount:10})).ok).toBe(false);expect(l.read()).toEqual(before);let flushed=false;const flush=l.flush().then(()=>{flushed=true;});await Promise.resolve();expect(flushed).toBe(false);release();expect((await pending).ok).toBe(true);await flush;expect(l.read().wallet.common).toBe(20);expect(l.read().bank.common).toBe(180);expect(openEnvelope((await p.read(SLOT))!,codec)).toEqual(l.read());l.dispose();});
it('teardown during an authorized pending write neither loses it nor admits another command',async()=>{const p=new MemorySavePort(),l=await make(p);let release!:()=>void;const write=p.write.bind(p);vi.spyOn(p,'write').mockImplementation(async(slot,env)=>{await new Promise<void>(r=>{release=r;});await write(slot,env);});const pending=l.dispatch('deposit',{id:'independent-dispose-write',amount:10});l.dispose();expect((await l.dispatch('withdraw',{amount:1})).ok).toBe(false);release();expect((await pending).ok).toBe(true);const resumed=await make(p);expect(resumed.read().wallet.common).toBe(30);expect(resumed.read().ledger.filter(t=>t.id==='independent-dispose-write')).toHaveLength(1);resumed.dispose();});

});

describe('Consume idempotency',()=>{
it('replaying an already committed consume command cannot eat twice',()=>{const initial=initialState('2026-12-01');expect(invAdd(initial.bag,'wholemeal',2)).toBe(2);const c={id:'independent-consume-once',kind:'use',item:'wholemeal'};const once=applyCommand(initial,c),twice=applyCommand(once,c);console.log('[independent-dedupe-state]',JSON.stringify({once:invCount(once.bag,'wholemeal'),twice:invCount(twice.bag,'wholemeal'),onceRevision:once.revision,twiceRevision:twice.revision}));expect(twice.bag).toEqual(once.bag);expect(twice.revision).toBe(once.revision);});

});
