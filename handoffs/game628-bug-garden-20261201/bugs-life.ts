import {invCanAdd} from '@skills/tier2/inventory.js';
import {ITEMS} from './cart/logic.js';
import type {LifeRuntime} from './life-runtime.js';
import type {CaptureReceipt,BugBagReceipt,BugFrame} from './bugs-contract.js';
import {receiptFingerprint,validateReceipt} from './bugs-receipt.js';
// Restored town inputs before this candidate-only extension (SHA256):
// cart/logic.ts b7cc19b98079e4a03a261776bbdd57ad17fa5de9fe7dd55b25d709671f260d36
// life-runtime.ts d6b8b14804cb7119af5c31a7711f03c1045229cc888dbf986138b444dfb1ed0e
export function createLifeBagPort(life:LifeRuntime,clock?:()=>Pick<BugFrame,'day'|'minute'>){
 let tail:Promise<void>=Promise.resolve();
 async function accept(r:CaptureReceipt):Promise<BugBagReceipt>{
  const state=life.read(),old=state.catchReceipts[r.id];
  if(old)return receiptFingerprint(old)===receiptFingerprint(r)?{status:'duplicate',message:'这只虫已收藏。'}:{status:'rejected',message:'捕获唯一号内容冲突。'};
  if(Object.hasOwn(state.processed,r.id)||state.events.some(e=>e.id===r.id)||Object.values(state.catchReceipts).some(x=>x.spawnId===r.spawnId))return {status:'rejected',message:'捕获唯一号或虫实例已使用。'};
  // The town runtime reloads the latest save under its existing transaction lock.
  // A cached full bag must still enter that lock: another tab may have freed room.
  const time=clock?.();
  const result=await life.dispatch('bug-rework.receive-catch',{id:r.id,item:r.itemKind,amount:1,target:r.spawnId,capture:r,...(time?{day:time.day,minute:time.minute}:{})});
  if(!result.ok)return {status:!invCanAdd(life.read().bag,r.itemKind,1)?'full':'failed',message:result.message};
  return {status:result.replay?'duplicate':'stored',message:result.message};
 }
 return {
  acceptCapture(value:CaptureReceipt):Promise<BugBagReceipt>{let r:CaptureReceipt;try{validateReceipt(value);r=structuredClone(value);}catch{return Promise.resolve({status:'rejected',message:'捕获回执不完整，虫未入包。'});}const result=tail.then(()=>accept(r)).catch(()=>({status:'failed',message:'暂时无法确认入包，请用原编号重试。'} as BugBagReceipt));tail=result.then(()=>undefined);return result;},
  read(){const s=life.read();return {used:s.bag.items.length,capacity:s.bag.slots,items:s.bag.items.map(item=>({...item,name:ITEMS[item.kind].name}))};},
 };
}
