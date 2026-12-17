import type {Command,Fact,Knowledge,LifeState,Stamp} from './cart/logic.js';
import {CASE_TIMES,causal,defaultCase,emptyBike,type CasePorts,type CaseData} from './case-types.js';
export {CASE_TIMES} from './case-types.js';
const G='resident-03',Z='resident-08',L='resident-19';
export const caseId=(s:LifeState,suffix:string)=>causal(s).orderId+':'+suffix;
export const caseAbsolute=(s:LifeState)=> (causal(s).day-1)*1440;
export function caseDue(s:LifeState,suffix:keyof typeof CASE_TIMES){return caseAbsolute(s)+CASE_TIMES[suffix];}
export const absolute=(s:LifeState)=>(s.townDay-1)*1440+s.minute;
const data=(s:LifeState,claim:string,evidence:string[]=[],certainty:CaseData['certainty']='observed',corrects?:string):CaseData=>({orderId:causal(s).orderId,topic:claim==='reserved'||claim==='pickup'||claim==='reservation-unavailable'?'wholemeal':'bicycle-noise',claim,evidence,certainty,...(corrects?{corrects}:{})});
function event(s:LifeState,p:CasePorts,key:string,text:string,claim:string,participants:string[],evidence:string[]=[],certainty:CaseData['certainty']='observed',corrects?:string){
 return p.emit(caseId(s,key),'case-'+key,text,participants,data(s,claim,evidence,certainty,corrects));
}
function spread(p:CasePorts,e:Fact,owners:string[],facts:string[],source:Knowledge['source']='experience',from?:string,corrects?:string){for(const who of owners)p.learn(who,e,facts,source,from,corrects);}
export function relayResult(s:LifeState,p:CasePorts){
 const c=causal(s),diagnosis=s.events.find(e=>e.case?.orderId===c.orderId&&e.case.claim==='fender-contact');
 if(!diagnosis||!s.knowledge[Z]?.some(k=>k.eventId===diagnosis.id))throw Error('启明还没亲自得知检查结果，不能替他编一段转述。');
 if(c.completed.includes('relay'))return '启明已经把结果告诉桂兰，原转述与更正仍在。';
 const old=caseId(s,'guess'),e=event(s,p,'relay','启明取全麦时告诉桂兰：是挡泥板蹭轮，露米已经查明。','fender-contact',[Z,G],[diagnosis.id], 'reported',old);
 spread(p,e,[G],['启明亲口转述：露米查出挡泥板蹭轮，并不是已证实的刹车故障。'],'hearsay',Z,old);
 spread(p,e,[Z],['我把已经查明的挡泥板结果告诉了桂兰。']);
 p.contact(G,Z,e.id);c.completed.push('relay');return '许桂兰：原来是挡泥板，我还以为是刹车。全麦给你留着呢。';
}
function reserve(s:LifeState,p:CasePorts){
 const c=causal(s),key=`modern:${s.townDay}:wholemeal`,stock=s.stock[key]??s.config.dailyStock.wholemeal;
 if(stock<1){
  const e=event(s,p,'reserve-unavailable','这炉全麦已售完，桂兰没有接受留货；维修留货约定未成立。','reservation-unavailable',[Z,G]);
  spread(p,e,[Z,G],['这炉全麦已售完，双方没有建立留货约定。']);return;
 }
 s.stock[key]=stock-1;c.reserved=true;
 const e=event(s,p,'reserve','启明说自行车一路有异响，请桂兰留一份全麦，修完回来取。','reserved',[Z,G]);
 spread(p,e,[Z,G],['启明亲口说自行车有异响，双方确认留一份全麦，修好再取。']);
 c.promise={id:caseId(s,'bread-promise'),status:'pending',createdBy:Z,eventId:e.id};
}
function coffee(s:LifeState,p:CasePorts){
 const source=s.events.find(e=>e.id===caseId(s,'reserve'))!;
 const report=event(s,p,'symptom','露米午休来买午餐，桂兰转述启明说车在响。','symptom',[G,L],[source.id],'reported');
 spread(p,report,[L],['桂兰告诉我：启明说他的车一路有异响。'],'hearsay',G);spread(p,report,[G],['我把启明说的异响告诉露米。']);
 const guess=event(s,p,'guess','桂兰补充：我猜是刹车，还没检查。','brake-guess',[G,L],[report.id],'guess');
 spread(p,guess,[G],['我当时猜可能是刹车，尚未检查。'],'inference',G);
 spread(p,guess,[L],['桂兰猜是刹车；这只是她的推测。'],'hearsay',G);
}
function diagnose(s:LifeState,p:CasePorts){
 const e=event(s,p,'diagnosis','露米转轮、排查刹车后发现挡泥板蹭轮。','fender-contact',[L,Z],[caseId(s,'symptom')]);
 spread(p,e,[L],['我转轮检查，刹车松开后仍蹭，接触处是挡泥板。']);
 spread(p,e,[Z],['露米给我看过：挡泥板蹭轮，并不是桂兰先前猜的刹车。'],'hearsay',L);
 const k=s.knowledge[L]?.find(k=>k.eventId===caseId(s,'guess'));if(k)k.correctedBy=e.id;
}
function repair(s:LifeState,p:CasePorts){
 const c=causal(s);c.bike.doneBy='npc';c.bike.offset=1;
 const e=event(s,p,'repair','露米调整挡泥板后转轮和试车，异响消失。','repaired',[L,Z],[caseId(s,'diagnosis')]);
 spread(p,e,[L],['我调整挡泥板并实际试车，异响消失。']);spread(p,e,[Z],['露米修好我的车，我看到试车没有异响。']);
}
function pickup(s:LifeState,p:CasePorts){
 const c=causal(s);if(c.relayRequested)relayResult(s,p);
 const e=event(s,p,'pickup','启明回来取走预留全麦，桂兰完成留货约定。','pickup',[G,Z],[caseId(s,'reserve')]);
 spread(p,e,[G,Z],['启明取走预留全麦，留货约定已履行。']);
 c.delivered=true;c.promise!.status='fulfilled';s.fulfillment[c.day]='resident-03';
 s.sales[c.day]=(s.sales[c.day]??0)+s.config.prices.modern.wholemeal;
 p.contact(G,Z,e.id);
}
// The existing clock/watermark owns advancement. This runner only resolves the
// bounded authored appointments inside that committed interval, with stable IDs.
export function advanceCase(s:LifeState,start:number,end:number,p:CasePorts,dates:Record<string,string>={},processedDate=s.realDate){
 const c=causal(s),saved={day:s.townDay,minute:s.minute,date:s.realDate};
 const steps=[['reserve',reserve],['coffee',coffee],['diagnose',diagnose],['repair',repair],['pickup',pickup]] as const;
 try{for(const [key,fn] of steps){
  const due=caseDue(s,key);if(due>end||c.completed.includes(key))continue;
  if(key!=='reserve'&&!c.reserved)continue;
  if((key==='diagnose'||key==='repair')&&c.bike.accepted)continue;
  if(key==='pickup'&&c.bike.doneBy==='none')continue;
  // Deferred pickup after the player returns the same vehicle uses actual time.
  const overdue=due<start;
  const at=overdue?(key==='pickup'?end:start):due;
  if(key==='pickup'&&(at%1440<CASE_TIMES.reserve||at%1440>=CASE_TIMES.pickupClose))continue;
  s.townDay=Math.floor(at/1440)+1;s.minute=at%1440;
  s.realDate=overdue?(key==='pickup'?processedDate:saved.date):dates[String(due)]??saved.date;
  fn(s,p);c.completed.push(key);
 }}finally{s.townDay=saved.day;s.minute=saved.minute;s.realDate=saved.date;}
}
export function runCase(s:LifeState,c:Command,p:CasePorts):string|undefined{
 if(c.kind==='case-relay-request'){
  const story=causal(s);if(story.delivered)throw Error('这次取货已经结束，可以直接请启明补充转述。');
  story.relayRequested=c.amount!==0;
  const e=event(s,p,'relay-request:'+c.id,story.relayRequested?'启明答应取全麦时把检查结果告诉桂兰。':'启明这次只取全麦，不带维修结果。','relay-choice',['player',Z]);
  spread(p,e,['player',Z],[story.relayRequested?'启明同意取货时告知已经查明的结果。':'这次没有托付转述。']);return story.relayRequested?'周启明：好，取全麦时我亲口跟她说。':'周启明：这次我只取面包。';
 }
 if(c.kind==='case-relay-now'){
  if(s.location!=='bakery-room')throw Error('请在桂兰柜台前完成这次本人转述。');
  return relayResult(s,p);
 }
 if(c.kind==='case-ask'){
  const owner=c.target??'';if(![G,Z,L].includes(owner))throw Error('不是这条约定的当事人。');
  const view=recallCase(s,owner,{date:c.item});
  const e=event(s,p,'ask:'+c.id,view.name+'回答了玩家关于异响的询问。','answer',['player',owner],view.entries.map(r=>r.eventId),'reported');
  spread(p,e,['player'],[view.answer],'hearsay',owner);return view.answer;
 }
}
export function recallCase(s:LifeState,owner:string,{date}:{date?:string}={}){
 const story=s.causal??defaultCase(s),name=s.people.find(r=>r.id===owner)?.name??'街坊';
 const known=(s.knowledge[owner]??[]).filter(k=>!date||(k.learned.realDate!==null&&k.learned.realDate<=date));
 const available=new Set(known.map(k=>k.eventId));
 const entries=known.flatMap(k=>{
  const e=s.events.find(e=>e.id===k.eventId);if(!e?.case||e.case.orderId!==story.orderId||e.case.claim==='answer')return [];
  return [{eventId:e.id,text:k.facts.join(' '),source:k.source,from:k.from,learned:{...k.learned},occurred:{realDate:e.realDate,townDay:e.townDay,minute:e.minute,sequence:e.sequence} as Stamp,
   ...(k.correctedBy&&available.has(k.correctedBy)?{correctedBy:k.correctedBy}:{})}];
 }).sort((a,b)=>b.learned.sequence-a.learned.sequence);
 const facts=entries.map(k=>s.events.find(e=>e.id===k.eventId)!).filter(e=>!e.case?.corrects||available.has(e.id));
 const correct=facts.find(e=>e.case?.claim==='fender-contact');
 const guess=facts.find(e=>e.case?.claim==='brake-guess');
 const symptom=facts.find(e=>e.case?.claim==='symptom'||e.case?.claim==='reserved');
 const answer=correct?(owner===G?'启明亲口告诉我，露米查出是挡泥板蹭轮。我之前猜刹车，已经更正了。':owner===L?'我们检查到挡泥板蹭轮；松开刹车仍会响，先前的刹车说法只是猜测。':'露米给我看过，是挡泥板蹭轮；不是先前猜的刹车。'):
  guess?(owner===G?'启明说他的车一路在响。我当时猜是刹车，还没收到检查结果。':'桂兰转述启明说车有异响，她猜是刹车；还没有实际检查结果。'):
  symptom?(owner===Z?'我说过车在响，托桂兰留全麦；还没得知检查结果。':'启明说车在响，我给他留了全麦；检查结果我还不清楚。'):'这段检查经过我还不知道，不能替别人讲结论。';
 return {owner,name,answer,entries,order:{id:story.orderId,status:story.promise?.status??'not-started',reserved:story.reserved,delivered:story.delivered,relayRequested:story.relayRequested},bike:owner===L?story.bike:emptyBike()};
}
export function validateCase(s:LifeState){
 const c=s.causal;if(!c)return;
 if(![1,2].includes(c.version)||!Number.isSafeInteger(c.day)||c.day<1||c.orderId!==`${s.saveId}:zhou-bike:day${c.day}`||!Array.isArray(c.completed)||new Set(c.completed).size!==c.completed.length)throw Error('本地约定版本/身份无效');
 const stages=['reserve','coffee','diagnose','repair','pickup','relay'];
 if(c.completed.some(k=>!stages.includes(k))||[c.reserved,c.delivered,c.relayRequested].some(v=>typeof v!=='boolean'))throw Error('约定状态无效');
 const bike=c.bike;
 if(!bike||!['none','npc','player'].includes(bike.doneBy)||!Number.isSafeInteger(bike.offset)||bike.offset< -2||bike.offset>2||
  [bike.accepted,bike.wheelChecked,bike.brakeExcluded,bike.fenderChecked,bike.spinVerified,bike.roadVerified,bike.paid].some(v=>typeof v!=='boolean'))throw Error('维修单状态无效');
 if((bike.paid&&bike.doneBy!=='player')||(bike.doneBy==='player'&&!bike.paid)||(bike.doneBy==='npc'&&(bike.paid||bike.accepted))||
   (bike.paid&&!s.ledger.some(t=>t.id==='bike-wage:'+c.orderId)))throw Error('维修验收凭据失联');
 const ids=new Set(s.events.map(e=>e.id));
 for(const e of s.events)if(e.case){
  const d=e.case;
  if(d.orderId!==c.orderId||!['wholemeal','bicycle-noise'].includes(d.topic)||typeof d.claim!=='string'||!d.claim||
    !['observed','reported','guess'].includes(d.certainty)||!Array.isArray(d.evidence)||d.evidence.some(id=>!ids.has(id))||
    (d.corrects&&!ids.has(d.corrects)))throw Error('事实依据引用失联');
 }
 if(c.reserved&&(!c.promise||!s.events.some(e=>e.id===c.promise!.eventId)))throw Error('留货约定缺依据');
 if(c.delivered&&(!c.reserved||c.promise?.status!=='fulfilled'||!s.events.some(e=>e.id===caseId(s,'pickup'))))throw Error('取货约定未闭环');
 for(const list of Object.values(s.knowledge))for(const k of list){
  if(!['experience','witness','archive','hearsay','inference'].includes(k.source))throw Error('记忆来源方式无效');
  if(k.from&&!s.people.some(p=>p.id===k.from)&&k.from!=='player')throw Error('记忆来源身份无效');
  if(k.correctedBy&&(!ids.has(k.correctedBy)||!list.some(known=>known.eventId===k.correctedBy)))throw Error('更正引用失联');
 }
}
