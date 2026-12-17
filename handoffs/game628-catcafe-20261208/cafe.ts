import {clamp} from '@engine/math/scalar.js';
import type {Command,LifeState,Stamp} from './cart/logic.js';
import type {CafeCompletion,CafeFactData,CafePorts,CafeQuote,CafeRecall,CafeShift,CafeState,CafeView} from './cafe-types.js';
import config from './cafe-config.json';
export const cafeConfig=Object.freeze({...config,miraId:'resident-05' as const,animalId:'animal-wapian' as const});
const absolute=(s:LifeState)=>(s.townDay-1)*1440+s.minute;
const shiftId=(s:LifeState,day=s.townDay)=>`${s.saveId}:catcafe:${day}:evening`;
const nonceValid=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(v);
const stamp=(s:LifeState):Stamp=>({realDate:s.realDate,townDay:s.townDay,minute:s.minute,sequence:s.sequence});
const quote=():CafeQuote=>({wage:cafeConfig.wage,animalCareXp:cafeConfig.animalCareXp,quietMinutes:cafeConfig.quietMinutes});
const pending=(s:LifeState)=>Object.values(s.cafe?.shifts??{}).filter(x=>x.stage==='ready').sort((a,b)=>a.day-b.day);
const ensure=(s:LifeState):CafeState=>s.cafe??={version:1,shifts:{},animalMemories:{[cafeConfig.animalId]:[]}};
/** Read projections never install optional state on a raw original R4 save. */
export function cafe(s:LifeState):CafeView {
 const ready=pending(s),current=ready[0]??s.cafe?.shifts[shiftId(s)];
 return {shiftId:current?.id??shiftId(s),day:current?.day??s.townDay,stage:current?.stage??'available',...(current?.quote??quote()),beginLease:current?.beginLease?{...current.beginLease}:null,pendingReady:ready.map(x=>x.id)};
}
export function recallCafe(s:LifeState):CafeRecall {
 const entries=(s.knowledge[cafeConfig.miraId]??[]).flatMap(k=>{const e=s.events.find(e=>e.id===k.eventId);return e?.cafe?[{eventId:e.id,text:k.facts.join(' '),learned:{...k.learned}}]:[];});
 const animal=structuredClone(s.cafe?.animalMemories[cafeConfig.animalId]??[]);
 return {mira:{ownerId:cafeConfig.miraId,entries},animal:{id:cafeConfig.animalId,entries:animal,recognizesPlayer:animal.length>0}};
}
/** Applied only to command drafts, including every clock/offline/exit transition. */
export function invalidateCafeLease(s:LifeState,c:Command):void {
 for(const shift of Object.values(s.cafe?.shifts??{}))if(shift.stage==='observing'){
  const interrupted=c.kind==='offline'||c.kind==='sleep'||c.kind==='leave'||(c.kind==='location'&&c.target!=='catcafe-window')||(c.kind==='era'&&c.era!=='modern')||shift.beginLease?.day!==s.townDay||s.minute<cafeConfig.openMinute||s.minute>=cafeConfig.closeMinute;
  if(interrupted){shift.stage='accepted';shift.beginLease=null;}
 }
}
export function runCafe(s:LifeState,c:Command,p:CafePorts):string|undefined {
 if(!c.kind.startsWith('cafe-'))return undefined;
 if(!['cafe-accept','cafe-begin','cafe-cancel','cafe-finish','cafe-pay'].includes(c.kind))throw Error('未知猫咖动作。');
 if(c.item!==undefined||c.amount!==undefined)throw Error('这项照料不接受物品或任意数值。');
 if(c.kind==='cafe-cancel'){
  for(const shift of Object.values(s.cafe?.shifts??{}))if(shift.stage==='observing'&&(!c.target||c.target===shift.beginLease?.nonce)){shift.stage='accepted';shift.beginLease=null;}
  return '观察已停下，可以稍后再来；没有扣款或处罚。';
 }
 if(s.era!=='modern'||s.location!=='catcafe-window'||s.minute<cafeConfig.openMinute||s.minute>=cafeConfig.closeMinute)throw Error('请在米拉16:30至20:45的工作时段到猫咖窗边。');
 const state=ensure(s),id=shiftId(s);
 if(c.kind==='cafe-accept'){
  if(c.target!==undefined)throw Error('接班不需要指定另一张单。');
  if(state.shifts[id])return '今天还是同一张照料单，不会重复接班。';
  if(pending(s).length)throw Error('先请米拉验收已完成的照料，再接新单。');
  state.shifts[id]={id,day:s.townDay,stage:'accepted',quote:quote(),beginLease:null,completion:null,careEventId:null,usedNonces:[]};
  return `米拉：在窗边安静陪着，连续观察${cafeConfig.quietMinutes}分钟。验收后付${cafeConfig.wage}元、照料经验${cafeConfig.animalCareXp}（候选）。`;
 }
 if(c.kind==='cafe-pay'){
  const shift=state.shifts[c.target??cafe(s).shiftId];
  if(!shift)throw Error('没有这张猫咖照料单。');
  if(shift.stage==='paid')return '这张单已经结清，不会再发工资或经验。';
  if(shift.stage!=='ready'||!shift.completion)throw Error('先连续观察完成，再请米拉验收。');
  const receipt='cafe-wage:'+shift.id;if(s.ledger.some(t=>t.id===receipt))throw Error('已有工资凭据，不能重复发经验。');
  const currency=s.config.currencyMode==='shared'?'common':'modern';
  p.transact(receipt,'猫咖窗边静观验收（候选）',[{account:'wallet',currency,amount:shift.quote.wage},{account:'external',currency,amount:-shift.quote.wage}],receiptFingerprint(shift,currency));
  s.skills.animalCare=clamp(s.skills.animalCare+shift.quote.animalCareXp,...s.config.values.player.skills.xpRange as [number,number]);
  const eventId=shift.id+':care',data:CafeFactData={version:1,shiftId:shift.id,animalId:cafeConfig.animalId,kind:'quiet-care',...shift.quote,completion:structuredClone(shift.completion)};
  const event=p.emit(eventId,'cafe-care','米拉验收了玩家在窗边安静观察瓦片的照料；没有叫醒或触碰它。',['player',cafeConfig.miraId],undefined,data);
  p.learn('player',event,['我在窗边安静陪伴瓦片，米拉已验收这次照料。'],'experience');
  p.learn(cafeConfig.miraId,event,['我亲见玩家安静陪伴瓦片，已经验收这次照料。'],'witness');
  state.animalMemories[cafeConfig.animalId].push({eventId,stamp:structuredClone(shift.completion.stamp),cue:'calm-familiar-presence'});
  shift.stage='paid';shift.careEventId=eventId;
  return `米拉：谢谢你让它好好休息。${shift.quote.wage}元已入钱包，照料经验增加${shift.quote.animalCareXp}（候选）。`;
 }
 const shift=state.shifts[id];if(!shift)throw Error('先向米拉接下今天的照料。');
 if(!nonceValid(c.target))throw Error('观察会话编号不可用。');
 if(c.kind==='cafe-begin'){
  if(shift.stage==='observing'&&shift.beginLease?.nonce===c.target)return '这一段观察已经开始，不会重置起点。';
  if(shift.stage!=='accepted')throw Error('这张单当前不能再开始观察。');
  if(shift.usedNonces.includes(c.target))throw Error('这段观察已经用过，请重新开始。');
  shift.usedNonces.push(c.target);shift.stage='observing';shift.beginLease={day:s.townDay,absoluteMinute:absolute(s),nonce:c.target};
  return '安静站在窗边，不打扰它。走动或离开就重新开始。';
 }
 if(shift.stage!=='observing'||!shift.beginLease||shift.beginLease.nonce!==c.target||shift.beginLease.day!==s.townDay)throw Error('连续观察已中断，不能沿用旧会话完成。');
 if(absolute(s)-shift.beginLease.absoluteMinute<shift.quote.quietMinutes)throw Error('还没有连续观察满约定的镇内时间。');
 shift.completion={nonce:c.target,startedAbsoluteMinute:shift.beginLease.absoluteMinute,stamp:stamp(s)};shift.beginLease=null;shift.stage='ready';
 return '观察已完成，可以请米拉验收；验收前工资和经验不会先入账。';
}
function receiptFingerprint(shift:CafeShift,currency:string){return JSON.stringify([shift.id,currency,shift.quote.wage,shift.quote.animalCareXp,shift.quote.quietMinutes]);}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function validDate(v:unknown):boolean {if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const [y,m,d]=v.split('-').map(Number),days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];return m>=1&&m<=12&&d>=1&&d<=days[m-1];}
function validQuote(v:unknown):v is CafeQuote{return record(v)&&int(v.wage)&&int(v.animalCareXp,0,100)&&int(v.quietMinutes,1,1440);}
function validStamp(v:unknown,s:LifeState):v is Stamp{return record(v)&&validDate(v.realDate)&&int(v.townDay,1,s.townDay)&&int(v.minute,0,1439)&&int(v.sequence,0,s.sequence);}
function validCompletion(v:unknown,shift:CafeShift,s:LifeState):v is CafeCompletion {
 if(!record(v)||!nonceValid(v.nonce)||!shift.usedNonces.includes(v.nonce)||!int(v.startedAbsoluteMinute)||!validStamp(v.stamp,s))return false;
 const start=v.startedAbsoluteMinute-(shift.day-1)*1440;
 return v.stamp.townDay===shift.day&&start>=cafeConfig.openMinute&&v.stamp.minute<cafeConfig.closeMinute&&v.stamp.minute-start>=shift.quote.quietMinutes;
}
/** Reject half receipts, invented animal identities and facts known to uninvolved residents. */
export function validateCafe(s:LifeState):void {
 const fail=(why:string):never=>{throw Error('猫咖存档无效：'+why);};
 const facts=s.events.filter(e=>e.cafe),receipts=s.ledger.filter(t=>t.id.startsWith('cafe-wage:'));
 if(s.cafe===undefined){if(facts.length||receipts.length)fail('缺少照料单');return;}
 const state=s.cafe;
 if(!record(state)||state.version!==1||!record(state.shifts)||!record(state.animalMemories)||Object.keys(state.animalMemories).length!==1||!Array.isArray(state.animalMemories[cafeConfig.animalId]))fail('版本或动物索引');
 const memories=state.animalMemories[cafeConfig.animalId],paid=new Set<string>();
 if(new Set(memories.map(m=>m.eventId)).size!==memories.length)fail('重复动物经历');
 for(const [id,shift] of Object.entries(state.shifts)){
  if(!record(shift)||!int(shift.day,1,s.townDay)||id!==shiftId(s,shift.day)||shift.id!==id||!validQuote(shift.quote)||!['accepted','observing','ready','paid'].includes(shift.stage)||!Array.isArray(shift.usedNonces)||shift.usedNonces.some(n=>!nonceValid(n))||new Set(shift.usedNonces).size!==shift.usedNonces.length)fail('照料单或报价');
  if(shift.stage==='observing'){
   const lease=shift.beginLease;
   if(!record(lease)||lease.day!==shift.day||lease.day!==s.townDay||!int(lease.absoluteMinute)||!nonceValid(lease.nonce)||!shift.usedNonces.includes(lease.nonce)||lease.absoluteMinute>absolute(s)||lease.absoluteMinute-(shift.day-1)*1440<cafeConfig.openMinute||s.minute>=cafeConfig.closeMinute||s.location!=='catcafe-window'||s.era!=='modern')fail('连续观察租约');
  }else if(shift.beginLease!==null)fail('已结束仍持有租约');
  if(shift.stage==='ready'||shift.stage==='paid'){if(!validCompletion(shift.completion,shift,s))fail('完成依据');}else if(shift.completion!==null)fail('未完成却有回执');
  const eventId=id+':care',event=facts.find(e=>e.id===eventId),receipt=receipts.find(t=>t.id==='cafe-wage:'+id),memory=memories.find(m=>m.eventId===eventId);
  if(shift.stage!=='paid'){if(shift.careEventId!==null||event||receipt||memory)fail('未验收却已发放');continue;}
  if(shift.careEventId!==eventId||!event||!receipt||!memory)fail('验收凭据不齐');
  const e=event!,r=receipt!,m=memory!,currency=s.config.currencyMode==='shared'?'common':'modern';
  const data:CafeFactData={version:1,shiftId:id,animalId:cafeConfig.animalId,kind:'quiet-care',...shift.quote,completion:structuredClone(shift.completion!)};
  if(e.kind!=='cafe-care'||!same(e.participants,['player',cafeConfig.miraId])||!same(e.cafe,data)||e.townDay<shift.day||!validStamp(e,s))fail('事实与照料不一致');
  if(r.fingerprint!==receiptFingerprint(shift,currency)||!same(r.postings,[{account:'wallet',currency,amount:shift.quote.wage},{account:'external',currency,amount:-shift.quote.wage}]))fail('工资凭据不一致');
  if(!same(m.stamp,shift.completion!.stamp)||m.cue!=='calm-familiar-presence')fail('动物经历时序');
  for(const [owner,index] of Object.entries(s.knowledge))for(const k of index)if(k.eventId===eventId&&(!['player',cafeConfig.miraId].includes(owner)||k.source!==(owner==='player'?'experience':'witness')))fail('知情越界');
  for(const who of ['player',cafeConfig.miraId])if(!(s.knowledge[who]??[]).some(k=>k.eventId===eventId)||!(s.memories[who]??[]).some(k=>k.id===eventId))fail('亲历或亲见索引缺失');
  paid.add(eventId);
 }
 if(facts.some(e=>!paid.has(e.id))||receipts.some(t=>!paid.has(t.id.slice('cafe-wage:'.length)+':care'))||memories.some(m=>!record(m)||!paid.has(m.eventId)||!validStamp(m.stamp,s)))fail('孤立事实或工资或动物经历');
}
