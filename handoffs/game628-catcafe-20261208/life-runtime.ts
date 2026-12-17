import {projectCaseDates} from './case-dates.js';
import {Engine} from '@runtime/engine.js';
import {applyCommands} from '@net/commands.js';
import {QueuedInputSource} from '@net/host/queued-input.js';
import {parseManifest} from '@assembly/manifest.js';
import {IndexedDbSavePort,sealEnvelope,openEnvelope,CorruptSaveError,type SavePort,type SaveCodec} from '@services/save/index.js';
import type {StringVar} from '@engine/protocol/components.js';
import {cartCapability,commandFingerprint,initialState,validateState,type LifeState,type Command} from './cart/logic.js';
import manifest from './cart/manifest.json';
import meta from './cart/meta.json';

const slot='wutong-morning-v01';
// Keep R4's exact envelope and slot contract. The separate preview origin and
// browser test contexts provide isolation, not a second wallet namespace.
const codec:SaveCodec={gameId:'game628-town-npc-runtime-v01',schema:1};
const namespace='game628-town-npc-runtime-v01';
export const newPort=(qa=false)=>new IndexedDbSavePort({ns:qa?namespace+'-qa':namespace,ls:null,strictRead:true});
type Result={ok:boolean;message:string;id:string;replay?:boolean};
type Quote={id:string;revision:number;day:number};
export type LifeRuntime=Awaited<ReturnType<typeof createLifeRuntime>>;

export async function createLifeRuntime({port,now,realDate,birthday,eveningSample=false,lock=browserLock}:{
 port:SavePort;now:()=>number;realDate:string;birthday:number;eveningSample?:boolean;lock?:<T>(task:()=>Promise<T>)=>Promise<T>;
}){
 const features={tsCarts:true};
 if(!features.tsCarts||!meta.allowTs||!manifest.meta.allowTs||cartCapability.id!=='cart-game628-catcafe-slice')throw Error('生活卡带未获 TS 运行授权');
 const envelope=await lock(async()=>{
  const saved=await port.read(slot);
  if(saved)return saved;
  if((await port.list()).some(s=>s.slot===slot))throw new CorruptSaveError('存档索引存在，保留原档。');
  const initialHost=now()-(eveningSample?10*60*60*1000:0);
  const initialDate=eveningSample?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(initialHost):realDate;
  const initial=initialState(initialDate,'wutong-v01',birthday);
  initial.hostTime=initialHost;
  validateState(initial);
  const created=sealEnvelope(initial,codec,now());
  await port.write(slot,created);
  return created;
 });
 const loaded=openEnvelope(envelope,codec);
 validateState(loaded);
 let committed=loaded, checksum=envelope.checksum,saving=false;
 const queue=new QueuedInputSource('player'),engine=new Engine({input:queue});
 const bp=parseManifest(manifest);bp.capabilities.push(cartCapability);bp.entities.life.StringVar!.value=JSON.stringify(loaded);
 engine.load(bp);
 const box=()=>engine.world.getComponent<StringVar>('life','StringVar')!;
 let quote:Quote|undefined;
 const listeners=new Set<()=>void>();
 const publish=()=>{for(const fn of listeners)try{fn();}catch(e){console.warn('[life:observer-reject]',e);}};
 const accept=(state:LifeState,hash:string)=>{committed=state;checksum=hash;box().value=JSON.stringify(state);};
 const failed=(id:string,message:string):Result=>({ok:false,id,message});
 async function dispatch(kind:string,arg:Partial<Command>={}):Promise<Result>{
  const id=arg.id??crypto.randomUUID();
  const c:Command={...arg,kind,id,hostNow:now()};
  if(saving)return failed(id,'上一项正在保存，请稍候。');
  saving=true;
  try{
   return await lock(async()=>{
    const stored=await port.read(slot);
    if(!stored)throw new CorruptSaveError('试玩存档已失联，操作没有提交。');
    if(stored.checksum!==checksum){
     const state=openEnvelope(stored,codec);
     validateState(state);accept(state,stored.checksum);
    }
    const old=committed.processed[id];
    if(old)return old.fingerprint===commandFingerprint(c)
      ?{id,ok:old.ok,message:old.message,replay:true}:failed(id,'交易号内容冲突');
    if(kind==='buy'&&(!quote||quote.id!==id||c.item!=='wholemeal'||c.amount!==1||c.target!=='wholemeal-shelf'||
        quote.day!==committed.townDay||quote.revision!==committed.revision))return failed(id,'价签已过期，请从货架重新取价。');
    // Compute against the authoritative state refreshed inside the same lock.
    c.caseDates=projectCaseDates(committed,c);
    const before=box().value;
    let draft:LifeState;
    try{
     queue.enqueueAction('life.command',{arg:JSON.stringify(c)});
     for(let i=0;i<3;i++){
      const tick=engine.world.getVersion()+1;
      applyCommands(engine.world,queue.commandsForTick(tick));engine.world.tick();
     }
     draft=JSON.parse(box().value) as LifeState;
     if(draft.last?.id!==id||!draft.last.ok){box().value=before;return failed(id,draft.last?.message??'动作未被接收。');}
     validateState(draft);
    }catch(error){
     box().value=before;
     return failed(id,error instanceof Error?error.message:'动作校验失败。');
    }
    const next=sealEnvelope(draft,codec,now());
    try{await port.write(slot,next);}
    catch(error){
     box().value=before;
     const actual=await port.read(slot).catch(()=>null);
     if(actual?.checksum!==next.checksum){
      console.warn('[life:save-reject]',kind,error);
      return failed(id,'保存失败，余额和物品保持原样。可重试。');
     }
    }
    accept(draft,next.checksum);
    return {id,ok:true,message:draft.last!.message};
   });
  }catch(error){
   console.warn('[life:storage-reject]',kind,error);
   return failed(id,'暂时无法确认存档，请用原编号重试。');
  }finally{saving=false;publish();}
 }
 const api={
  state:()=>committed,read:()=>structuredClone(committed),dispatch,busy:()=>saving,
  beginQuote:()=> (quote={id:crypto.randomUUID(),revision:committed.revision,day:committed.townDay}).id,
  onChange(fn:()=>void){listeners.add(fn);return()=>listeners.delete(fn);},
  dispose(){listeners.clear();engine.stop();},
 };
 if(now()-loaded.hostTime>=1000||loaded.realDate!==realDate){
  const recover=await dispatch('offline',{id:'offline:'+loaded.hostTime+':'+now(),realDate});
  if(!recover.ok)throw Error(recover.message);
 }
 return api;
}

async function browserLock<T>(task:()=>Promise<T>){
 if(!navigator.locks)throw Error('试玩存档需要浏览器存档互斥锁。');
 return navigator.locks.request(namespace+'-slot',task);
}
