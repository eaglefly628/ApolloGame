import {defineCapability} from '../../src/engine/core/define-capability.js';
import {SystemPhase} from '../../src/engine/core/types.js';
import type {Signal,StringVar} from '../../src/engine/protocol/components.js';
import {invAdd,invCanAdd,invCount,invRemove,invSort,invSplit,invMerge,type Inventory} from '../../src/skills/tier2/inventory.js';
import {normalizeEntry,recallFrom,type MemoryEntry} from '../../src/skills/tier2/memory-core.js';
import {clamp} from '../../src/engine/math/scalar.js';
import {findDebugTrace,appendTrace} from '../../src/skills/debug-trace.js';
import economy from './economy.json';
import content from './content.json';
export type Era='modern'|'ancient';
export type Currency='common'|'modern'|'ancient';
export type Config=typeof economy;
export interface Stamp {realDate:string|null;townDay:number;minute:number;sequence:number}
export interface Fact extends Stamp {id:string;kind:string;participants:string[];text:string;prehistory?:boolean}
export interface Knowledge {eventId:string;facts:string[];source:'experience'|'witness'|'archive';learned:Stamp}
export interface Relation {from:string;to:string;familiarity:number;affection:number;trust:number|null;evidence:string[]}
export interface Posting {account:'wallet'|'bank'|'external';currency:Currency;amount:number}
export interface Transaction {id:string;fingerprint:string;reason:string;postings:Posting[];stamp:Stamp}
export interface Command {id:string;kind:string;item?:string;amount?:number;target?:string;era?:Era;realDate?:string}
export interface LifeState {
 version:2;saveId:string;revision:number;config:Config;realStartDate:string;realDate:string;townDay:number;minute:number;sequence:number;era:Era;
 wallet:Record<Currency,number>;bank:Record<Currency,number>;bag:Inventory;placed:Record<string,string>;
 people:typeof content.residents;birthday:number;relations:Relation[];events:Fact[];knowledge:Record<string,Knowledge[]>;memories:Record<string,MemoryEntry[]>;
 personality:{carefulness:number;curiosity:number;sociability:number};body:{energy:number;mood:number};skills:{preparation:number;service:number};
 shifts:Record<string,{id:string;day:number;stage:string;remembered:boolean;helped:boolean;wage:number}>;
 stock:Record<string,number>;ledger:Transaction[];processed:Record<string,{fingerprint:string;ok:boolean;message:string}>;
 location:string;notice:string;last:{id:string;ok:boolean;message:string}|null;rent:{paidRealMonths:string[];initialPaid:number};
}
export const ITEMS:Record<string,{name:string;use:Era[];sell:Era[];food?:boolean;place?:boolean}>= {
 key:{name:'小屋钥匙',use:['modern','ancient'],sell:[]},watch:{name:'手表',use:['modern'],sell:[]},cup:{name:'随身杯',use:['modern','ancient'],sell:['modern','ancient'],place:true},
 croissant:{name:'黄油可颂',use:['modern','ancient'],sell:['modern'],food:true},toast:{name:'牛奶吐司',use:['modern','ancient'],sell:['modern'],food:true},
 wholemeal:{name:'全麦面包',use:['modern','ancient'],sell:['modern','ancient'],food:true},sweet:{name:'甜面包',use:['modern','ancient'],sell:['modern'],food:true},baguette:{name:'法棍',use:['modern','ancient'],sell:['modern'],food:true},
};
export const workId=(s:LifeState)=>`${s.saveId}:bakery:${s.townDay}:morning`;
export const shift=(s:LifeState)=>s.shifts[workId(s)];
export const currency=(s:LifeState):Currency=>s.config.currencyMode==='shared'?'common':s.era;
export const stockKey=(s:LifeState,item:string)=>`${s.era}:${s.townDay}:${item}`;
export const price=(s:LifeState,item:string):number|undefined=>(s.config.prices[s.era] as Record<string,number>)[item];
export const availableStock=(s:LifeState,item:string)=>s.stock[stockKey(s,item)]??(s.config.dailyStock as Record<string,number>)[item]??0;
const stamp=(s:LifeState):Stamp=>({realDate:s.realDate,townDay:s.townDay,minute:s.minute,sequence:++s.sequence});
export function validateConfig(c:Config):void {
 const integer=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
 const fail=():never=>{throw Error('经济配置无效：检查非负价格、库存、工资、格位和正整数汇率。');};
 if(!c||!['shared','exchange'].includes(c.currencyMode)||!integer(c.startingWallet)||!integer(c.startingBank)||!integer(c.rentPaid)||!integer(c.startingWallet+c.startingBank+c.rentPaid)||!integer(c.shiftWage)||!integer(c.bagSlots,3,128)||!integer(c.maxStack,1,999)||!c.exchange||!integer(c.exchange.modernToAncientNumerator,1)||!integer(c.exchange.modernToAncientDenominator,1))fail();
 if(!c.prices||!c.dailyStock||!c.effects||!c.slowPersonality||!c.relationshipDeltas||!c.currencyLabels)fail();
 for(const era of ['modern','ancient'] as const){if(!c.prices[era]||typeof c.prices[era]!=='object')fail();for(const [id,n] of Object.entries(c.prices[era]))if(!ITEMS[id]||!integer(n))fail();}
 for(const [id,n] of Object.entries(c.dailyStock))if(!ITEMS[id]||!integer(n))fail();
 for(const key of ['breadEnergy','breadMood','workEnergy','restEnergy'] as const)if(!integer(c.effects[key],0,100))fail();
 for(const key of ['carefulness','curiosity','sociability'] as const)if(!integer(c.slowPersonality[key],0,100))fail();
 for(const key of ['meetingFamiliarity','serviceTrust','rememberAffection'] as const)if(!integer(c.relationshipDeltas[key],0,100))fail();
 for(const key of ['common','modern','ancient'] as const)if(typeof c.currencyLabels[key]!=='string'||!c.currencyLabels[key])fail();
}
export function validRealDate(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const [y,m,d]=v.split('-').map(Number),days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 return m>=1&&m<=12&&d>=1&&d<=days[m-1];
}
export function initialState(realDate:string,saveId='life-local-1',birthday=31,config:Config=economy):LifeState {
 validateConfig(config);
 if(!validRealDate(realDate)||!Number.isInteger(birthday)||birthday<1||birthday>31)throw Error('Invalid initial date/birthday');
 const c=structuredClone(config),money=c.currencyMode==='shared'?'common':'modern';
 const s:LifeState={version:2,saveId,revision:0,config:c,realStartDate:realDate,realDate,townDay:1,minute:410,sequence:0,era:'modern',wallet:{common:0,modern:0,ancient:0},bank:{common:0,modern:0,ancient:0},bag:{type:'Inventory',id:'bag:player',slots:c.bagSlots,maxStack:c.maxStack,items:[]},placed:{},people:structuredClone(content.residents),birthday,relations:structuredClone(content.relations),events:[],knowledge:{},memories:{},personality:structuredClone(c.slowPersonality),body:{energy:85,mood:65},skills:{preparation:0,service:0},shifts:{},stock:{},ledger:[],processed:{},location:'crowd-street',notice:'先到面包房找桂兰。随身钱包和背包会一直跟着你。',last:null,rent:{paidRealMonths:[realDate.slice(0,7)],initialPaid:c.rentPaid}};
 for(const resident of s.people)if(resident.birthday===birthday)resident.birthday=31;
 s.wallet[money]=c.startingWallet;s.bank[money]=c.startingBank;
 for(const h of [...content.history].sort((a,b)=>b.relativeDaysBeforeStart-a.relativeDaysBeforeStart||(a.id<b.id?-1:a.id>b.id?1:0))){
  const e:Fact={id:h.id,kind:'prehistory',realDate:null,townDay:1-h.relativeDaysBeforeStart,minute:0,sequence:++s.sequence,participants:[...h.participants],text:h.summary,prehistory:true};s.events.push(e);
  for(const [owner,facts] of Object.entries(h.known))know(s,owner,e,facts,'archive');
 }
 // Opening ledger derives the same wallet/bank values, including the already paid first rent.
 const opening=c.startingWallet+c.startingBank+c.rentPaid;
 s.ledger.push({id:'opening:savings',fingerprint:'opening',reason:'搬来前积蓄',postings:[{account:'wallet',currency:money,amount:opening},{account:'external',currency:money,amount:-opening}],stamp:stamp(s)},
 {id:`rent:${realDate.slice(0,7)}:initial`,fingerprint:'initial-rent',reason:'首月房租已付',postings:[{account:'wallet',currency:money,amount:-c.rentPaid},{account:'external',currency:money,amount:c.rentPaid}],stamp:stamp(s)},
 {id:'opening:bank',fingerprint:'opening-bank',reason:'原有存款',postings:[{account:'wallet',currency:money,amount:-c.startingBank},{account:'bank',currency:money,amount:c.startingBank}],stamp:stamp(s)});
 invAdd(s.bag,'key',1);invAdd(s.bag,'watch',1);invAdd(s.bag,'cup',1);return s;
}
function know(s:LifeState,owner:string,e:Fact,facts:string[],source:Knowledge['source']) {
 const list=s.knowledge[owner]??=[];if(list.some(k=>k.eventId===e.id))return;
 list.push({eventId:e.id,facts:[...facts],source,learned:{realDate:e.realDate,townDay:e.townDay,minute:e.minute,sequence:e.sequence}});
 (s.memories[owner]??=[]).push(normalizeEntry({id:e.id,subject:e.participants[0]??owner,object:e.participants.includes('resident-08')?'resident-08':undefined,turn:e.sequence,strength:e.prehistory?70:90,tags:[e.kind,...(facts.some(f=>f.includes('全麦'))?['leon:wholemeal']:[])],source:e.id}));
}
function event(s:LifeState,id:string,kind:string,text:string,participants:string[],scopes:Record<string,string[]>) {
 if(s.events.some(e=>e.id===id))return;
 const e:Fact={id,kind,text,participants, ...stamp(s)};s.events.push(e);
 for(const [who,facts] of Object.entries(scopes))know(s,who,e,facts,who==='player'?'experience':'witness');
}
function relate(s:LifeState,from:string,to:string,id:string,familiarity:number,affection:number,trust:number) {
 let r=s.relations.find(x=>x.from===from&&x.to===to);if(!r){r={from,to,familiarity:0,affection:0,trust:null,evidence:[]};s.relations.push(r);}
 if(r.evidence.includes(id))return;r.familiarity=clamp(r.familiarity+familiarity,0,100);r.affection=clamp(r.affection+affection,-100,100);r.trust=clamp((r.trust??0)+trust,0,100);r.evidence.push(id);
}
function transaction(s:LifeState,id:string,reason:string,postings:Posting[],fingerprint:string) {
 const old=s.ledger.find(t=>t.id===id);if(old){if(old.fingerprint!==fingerprint)throw Error('交易号内容冲突');return;}
 for(const p of postings)if(!Number.isSafeInteger(p.amount))throw Error('非法金额');
 for(const account of ['wallet','bank'] as const)for(const curr of ['common','modern','ancient'] as const){const n=s[account][curr]+postings.filter(p=>p.account===account&&p.currency===curr).reduce((n,p)=>n+p.amount,0);if(!Number.isSafeInteger(n)||n<0)throw Error('余额不足');}
 for(const p of postings)if(p.account!=='external')s[p.account][p.currency]+=p.amount;
 s.ledger.push({id,reason,postings:structuredClone(postings),fingerprint,stamp:stamp(s)});
}
export function knowsUsual(s:LifeState) {return recallFrom(s.memories.player??[],{tags:['leon:wholemeal'],object:'resident-08',k:20,now:s.sequence}).some(m=>m.tags.includes('leon:wholemeal'));}
function run(s:LifeState,c:Command):string {
 const cur=currency(s),w=shift(s);const modernWork=()=>{if(s.era!=='modern'||s.location!=='bakery-room')throw Error('请到现代面包房柜台帮忙。');};
 switch(c.kind){
 case 'location':if(!['crowd-street','bakery-room','home-room'].includes(c.target??''))throw Error('地点不可用');s.location=c.target!;return '位置已记录';
 case 'real-date':if(!validRealDate(c.realDate))throw Error('日期格式错误');s.realDate=c.realDate!;return '现实日历已同步，镇内日次不变';
 case 'start':modernWork();if(w)throw Error('这一班已登记，请接着做或等下一镇内日。');s.minute=Math.max(s.minute,430);s.shifts[workId(s)]={id:workId(s),day:s.townDay,stage:'read',remembered:false,helped:false,wage:s.config.shiftWage};event(s,c.id,'meet','桂兰教玩家看订单。',['player','resident-03'],{player:['桂兰在面包房教我看订单。'],'resident-03':['这位新街坊来帮早班。']});relate(s,'resident-03','player',c.id,3,0,0);return '桂兰：这一班帮我看单、取货和装袋，收工给 '+s.config.shiftWage+'。遇到不明白的就问我。';
 case 'read-order':modernWork();if(w?.stage!=='read')throw Error('请先问桂兰这班的安排。');w.stage='order';s.minute+=5;return '老周来到柜台：“早，还是老样子。”';
 case 'ask':case 'remember':case 'help':modernWork();if(w?.stage!=='order')throw Error('现在没有待确认的订单。');
  if(c.kind==='remember'&&!knowsUsual(s))throw Error('你还不知道老样子是什么。可以自然地问一句，不影响接待。');
  w.remembered=c.kind==='remember';w.helped=c.kind==='help';w.stage='fetch';
  event(s,c.id,'usual-confirmed','玩家确认老周常买全麦。',['player','resident-08','resident-03'],{player:['老周的老样子是一份全麦。'],'resident-08':[w.remembered?'玩家记得我常买全麦。':'我告诉玩家老样子是一份全麦。'],'resident-03':['玩家确认了老周的一份全麦订单。']});
  if(c.kind==='ask')s.personality.curiosity=clamp(s.personality.curiosity+1,0,100);
  return w.remembered?'老周：“对，还是全麦。你记住了。” 去全麦架取一份。':w.helped?'桂兰轻声提醒：“他上早班，一份全麦。慢慢来。” 去全麦架取一份。':'老周：“全麦，一份。行，我记下了。” 去全麦架取一份。';
 case 'take':modernWork();if(w?.stage!=='fetch')throw Error('先确认这份订单。');if(c.item!=='wholemeal')throw Error('桂兰：这次是全麦。拿错也没关系，放回去再找找。');if(availableStock(s,'wholemeal')<1)throw Error('这一炉全麦售罄，今天请桂兰收尾。');s.stock[stockKey(s,'wholemeal')]=availableStock(s,'wholemeal')-1;w.stage='bag';return '取好一份全麦。沿折线合上纸袋，再递给老周。';
 case 'bag':modernWork();if(w?.stage!=='bag')throw Error('请先从全麦架取货。');w.stage='serve';s.skills.preparation++;return '纸袋合好了。把面包递给老周。';
 case 'serve':modernWork();if(w?.stage!=='serve')throw Error('先把面包装好。');w.stage='complete';s.minute+=15;s.skills.service++;s.body.energy=clamp(s.body.energy-s.config.effects.workEnergy,0,100);s.body.mood=clamp(s.body.mood+2,0,100);s.personality.carefulness=clamp(s.personality.carefulness+1,0,100);
  event(s,c.id,'served',w.remembered?'玩家记得老周的早餐并完成接待。':'玩家问清老样子后完成接待。',['player','resident-08','resident-03'],{player:['我把全麦递给了老周。'],'resident-08':[w.remembered?'这个帮工记得我的早餐。':'新帮工肯问清楚再拿货。'],'resident-03':['玩家看单、拿货、装袋，接待了老周。']});
  relate(s,'resident-08','player',c.id,3,w.remembered?2:0,2);relate(s,'resident-03','player',c.id,3,1,2);relate(s,'player','resident-08',c.id,4,1,0);return w.remembered?'老周：“明早还见。” 桂兰：“这回不用我盯柜台了。” 可以收工领薪。':'桂兰：“问清楚，手就稳了。做完这一班了，来领工钱吧。”';
 case 'pay':{modernWork();const payable=c.target?s.shifts[c.target]:w;if(payable?.stage==='paid')throw Error('这一班工钱已经领过了。');if(payable?.stage!=='complete')throw Error('实际完成接待后才能领这一班工钱。');transaction(s,`wage:${payable.id}`,'面包房早班工资',[{account:'wallet',currency:cur,amount:payable.wage},{account:'external',currency:cur,amount:-payable.wage}],`wage:${payable.id}:${payable.wage}`);payable.stage='paid';return `镇内第 ${payable.day} 日的 ${payable.wage} 已放进随身钱包。这一班只领一次。`;}
 case 'sleep':if(w&&!['paid','complete','missed'].includes(w.stage)){w.stage='missed';event(s,c.id,'missed-shift','玩家休息，未完成的早班没有工资。',['player','resident-03'],{player:['这班没有做完，今天先休息。'],'resident-03':['玩家这班提前结束，下回可以再来。']});}s.townDay++;s.minute=410;s.body.energy=90;s.body.mood=clamp(s.body.mood+4,0,100);s.location='crowd-street';return '睡到下一次清晨。现实日期不变，钱、物和街坊记忆都在。';
 case 'buy':{const item=c.item??'',p=price(s,item);if(!ITEMS[item]||p===undefined)throw Error('这个时代的店里不出售这件物品；可以随身带着。');if(c.amount!==undefined&&c.amount!==1)throw Error('本价签每次购买一件');if(s.location!=='bakery-room')throw Error('请在看得见的实体货架前确认购买。');if(availableStock(s,item)<1)throw Error('这批卖完了，下一镇内日看新炉。');if(!invCanAdd(s.bag,item,1))throw Error('背包格位已满，先整理叠放。');transaction(s,`buy:${c.id}`,ITEMS[item].name,[{account:'wallet',currency:cur,amount:-p},{account:'external',currency:cur,amount:p}],`${item}:1:${s.era}:${p}`);invAdd(s.bag,item,1);s.stock[stockKey(s,item)]=availableStock(s,item)-1;return `买到${ITEMS[item].name}，花费 ${p} ${s.config.currencyLabels[cur]}。已放入同一个随身背包。`;}
 case 'deposit':case 'withdraw':{const amount=c.amount;if(!Number.isSafeInteger(amount)||amount!<=0)throw Error('存取金额须为正整数');const from=c.kind==='deposit'?'wallet':'bank',to=from==='wallet'?'bank':'wallet';transaction(s,c.id,c.kind==='deposit'?'存入银行':'从银行取用',[{account:from,currency:cur,amount:-amount!},{account:to,currency:cur,amount:amount!}],`${c.kind}:${cur}:${amount}`);return '存取完成，总钱数不变。';}
 case 'use':{const item=c.item??'',def=ITEMS[item];if(!def||invCount(s.bag,item)<1)throw Error('背包里没有这件物品。');if(!def.use.includes(s.era))throw Error('手表依赖现代授时网络；古代测试区没有信号。可以一直随身携带。');if(def.food){invRemove(s.bag,item,1);s.body.energy=clamp(s.body.energy+s.config.effects.breadEnergy,0,100);s.body.mood=clamp(s.body.mood+s.config.effects.breadMood,0,100);return '吃了一份'+def.name+'，歇一口气。';}return item==='watch'?`手表：现实 ${s.realDate}，镇内第 ${s.townDay} 日。`:item==='cup'?'杯子在背包里，去哪里都带得走。':'钥匙仍随身带着。';}
 case 'rest':s.body.energy=clamp(s.body.energy+s.config.effects.restEnergy,0,100);return '坐着歇了一会儿。不上班也能自在过日子。';
 case 'sort':invSort(s.bag);return '背包已整理，仍是同一批物品。';
 case 'split':if(!invSplit(s.bag,Number(c.target),1))throw Error('需要一堆至少两件，并留一个空格。');return '拆出一件，物品总数不变。';
 case 'merge':{const [a,b]=(c.target??'').split(',').map(Number);if(!invMerge(s.bag,a,b))throw Error('只能合并同种物品，目标堆不能满。');return '同种物品已叠放，总数不变。';}
 case 'place':if(c.item!=='cup'||invCount(s.bag,'cup')<1||s.placed['home:table'])throw Error('桌面需要空着，杯子要在背包里。');invRemove(s.bag,'cup',1);s.placed['home:table']='cup';return '杯子放在小屋桌面固定位置。此处验证状态保存，不是自由摆放。';
 case 'pickup':if(s.placed['home:table']!=='cup'||!invCanAdd(s.bag,'cup',1))throw Error('桌上没有杯子，或背包已满。');invAdd(s.bag,'cup',1);delete s.placed['home:table'];return '杯子收回随身背包。';
 case 'era':if(c.era!=='modern'&&c.era!=='ancient')throw Error('时代不可用');if(w&&!['paid','complete','missed'].includes(w.stage))throw Error('先收尾这份工作，或睡觉结束它，再测试切时代。');s.era=c.era;return '测试切换：'+(s.era==='modern'?'回到现代':'古代测试区')+'。钱包、背包和存档没有换副本；画面借用同一场景，并非正式世界入口。';
 case 'exchange':{if(s.config.currencyMode!=='exchange')throw Error('当前为共用计价试验，无需换币，也不会暗中扣款。');const a=c.amount;if(!Number.isSafeInteger(a)||a!<=0)throw Error('兑换金额须为正整数');const {modernToAncientNumerator:n,modernToAncientDenominator:d}=s.config.exchange;const from=s.era,to=from==='modern'?'ancient':'modern';const gain=from==='modern'?a!*n/d:a!*d/n;if(!Number.isSafeInteger(gain))throw Error('按当前明示汇率不能整额兑换，请换一个金额。');transaction(s,c.id,'按明示汇率换币',[{account:'wallet',currency:from,amount:-a!},{account:'external',currency:from,amount:a!},{account:'wallet',currency:to,amount:gain},{account:'external',currency:to,amount:-gain}],`${from}:${a}:${to}:${gain}`);return `兑换 ${a} ${s.config.currencyLabels[from]} → ${gain} ${s.config.currencyLabels[to]}，只记一次。`;}
 default:throw Error('未知生活动作');
 }
}
export const commandFingerprint=(c:Command)=>JSON.stringify([c.kind,c.item??null,c.amount??null,c.target??null,c.era??null,c.realDate??null]);
export function applyCommand(original:LifeState,c:Command):LifeState {
 const fingerprint=commandFingerprint(c);
 const s=structuredClone(original);
 if(!c||typeof c.id!=='string'||!c.id||c.id.length>180||typeof c.kind!=='string'||(c.amount!==undefined&&!Number.isSafeInteger(c.amount))) {s.last={id:c?.id??'',ok:false,message:'动作格式错误'};return s;}
 const old=s.processed[c.id];if(old){s.last={id:c.id,ok:old.fingerprint===fingerprint&&old.ok,message:old.fingerprint===fingerprint?old.message:'交易号内容冲突'};s.notice=s.last.message;return s;}
 try{const result=run(s,c);s.revision++;s.processed[c.id]={fingerprint,ok:true,message:result};s.notice=result;s.last={id:c.id,ok:true,message:result};return s;}
 catch(e){const failed=structuredClone(original),message=e instanceof Error?e.message:'操作未完成';failed.last={id:c.id,ok:false,message};failed.notice=message;return failed;}
}
export function validateState(value:unknown):asserts value is LifeState {
 const fail=(why:string):never=>{throw Error('生活存档无效：'+why);};
 const integer=(n:unknown,min=-Number.MAX_SAFE_INTEGER,max=Number.MAX_SAFE_INTEGER)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
 const date=(v:unknown)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const [y,m,d]=v.split('-').map(Number);const days=[31,(y%4===0&&(y%100!==0||y%400===0))?29:28,31,30,31,30,31,31,30,31,30,31];return m>=1&&m<=12&&d>=1&&d<=days[m-1];};
 if(!value||typeof value!=='object')fail('不是对象');const s=value as LifeState;
 if(s.version!==2||typeof s.saveId!=='string'||!s.saveId||!integer(s.revision,0)||!date(s.realDate)||!date(s.realStartDate)||!integer(s.townDay,1)||!integer(s.minute,0,1439)||!integer(s.sequence,0)||!['modern','ancient'].includes(s.era)||!integer(s.birthday,1,31))fail('版本或双时钟');
 validateConfig(s.config);
 if(!s.config||!['shared','exchange'].includes(s.config.currencyMode)||!s.wallet||!s.bank||!s.bag||!Array.isArray(s.bag.items)||!integer(s.bag.slots,1,128)||!integer(s.bag.maxStack,1,999)||s.bag.items.length>s.bag.slots||!s.processed||!s.shifts||!s.stock||!s.placed)fail('账本/背包结构');
 for(const account of [s.wallet,s.bank])for(const c of ['common','modern','ancient'] as const)if(!integer(account[c],0))fail('余额');
 for(const item of s.bag.items)if(!ITEMS[item.kind]||!integer(item.count,1,s.bag.maxStack))fail('物品堆');
 for(const [place,item] of Object.entries(s.placed))if(place!=='home:table'||item!=='cup')fail('固定摆位');
 if(!Array.isArray(s.people)||s.people.length!==30||new Set(s.people.map(p=>p.id)).size!==30||!Array.isArray(s.events)||new Set(s.events.map(e=>e.id)).size!==s.events.length||!Array.isArray(s.ledger)||new Set(s.ledger.map(t=>t.id)).size!==s.ledger.length||!Array.isArray(s.relations)||!s.knowledge||!s.memories)fail('人物/事件结构');
 const people=new Set(content.residents.map(p=>p.id));for(const p of s.people)if(!people.has(p.id)||!integer(p.birthday,1,31)||p.birthday===s.birthday)fail('稳定居民身份/生日');
 if(new Set(s.people.map(p=>p.birthday)).size!==30)fail('居民生日重号');
 const ids=new Set(s.events.map(e=>e.id)),known=(id:string)=>id==='player'||people.has(id);
 for(const e of s.events)if(typeof e.id!=='string'||!e.id||!integer(e.townDay)||!integer(e.sequence,1)||!integer(e.minute,0,1439)||(!e.prehistory&&!date(e.realDate))||(e.prehistory&&(e.realDate!==null||e.townDay>=1))||!Array.isArray(e.participants)||e.participants.some(p=>!known(p)))fail('事件时序/参与者');
 for(const h of content.history)if(!ids.has(h.id))fail('前史缺失');
 for(const rs of s.relations)if(!known(rs.from)||!known(rs.to)||rs.from===rs.to||!integer(rs.familiarity,0,100)||!integer(rs.affection,-100,100)||(rs.trust!==null&&!integer(rs.trust,0,100))||!Array.isArray(rs.evidence)||rs.evidence.some(id=>!ids.has(id)))fail('关系方向/依据');
 if(new Set(s.relations.map(r=>r.from+'>'+r.to)).size!==s.relations.length)fail('关系方向重复');
 for(const [owner,index] of Object.entries(s.knowledge)){if(!known(owner)||!Array.isArray(index)||new Set(index.map(k=>k.eventId)).size!==index.length)fail('个人知情范围');for(const k of index)if(!ids.has(k.eventId)||!Array.isArray(k.facts)||k.facts.some(f=>typeof f!=='string'))fail('个人记忆引用');}
 for(const [owner,entries] of Object.entries(s.memories)){if(!known(owner)||!Array.isArray(entries))fail('记忆主人');for(const m of entries)if(!ids.has(m.id)||!integer(m.turn,0)||!integer(m.strength,0)||!Array.isArray(m.tags)||m.tags.some(t=>typeof t!=='string'))fail('记忆索引');}
 for(const t of s.ledger){if(typeof t.id!=='string'||typeof t.fingerprint!=='string'||!Array.isArray(t.postings)||t.postings.length<2)fail('交易凭据');for(const p of t.postings)if(!['wallet','bank','external'].includes(p.account)||!['common','modern','ancient'].includes(p.currency)||!integer(p.amount))fail('交易金额');for(const c of ['common','modern','ancient'])if(t.postings.filter(p=>p.currency===c).reduce((n,p)=>n+p.amount,0)!==0)fail('交易不守恒');}
 for(const name of ['wallet','bank'] as const)for(const c of ['common','modern','ancient'] as const){const total=s.ledger.flatMap(t=>t.postings).filter(p=>p.account===name&&p.currency===c).reduce((n,p)=>n+p.amount,0);if(total!==s[name][c])fail('余额与流水不一致');}
 for(const [id,w] of Object.entries(s.shifts))if(id!==w.id||!integer(w.day,1,s.townDay)||!integer(w.wage,0)||!['read','order','fetch','bag','serve','complete','paid','missed'].includes(w.stage)||(w.stage==='paid'&&!s.ledger.some(t=>t.id===`wage:${id}`)))fail('班次/工资');
 const walk=(v:unknown):void=>{if(typeof v==='number'&&!integer(v))fail('非整数/非有限数据');if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')Object.values(v).forEach(walk);};walk(s);
}
export const cartCapability=defineCapability({id:'cart-game628-life-slice',version:'0.1.0',describe:{name:'game628-life-slice',summary:'两班故事候选，受控TS卡带规则',semantic:['cart','life'],whenToUse:'Only this isolated Game628 prototype',examples:[]},components:{provides:{},reads:['StringVar','Signal','DebugTrace'],writes:['StringVar','DebugTrace'],consumes:[]},config:{},systems:[{id:'cart-game628-life-slice',phase:SystemPhase.Commit,reads:['StringVar','Signal','DebugTrace'],writes:['StringVar','DebugTrace'],consumes:[],execute(world){
 const box=world.getComponent<StringVar>('life','StringVar');if(!box?.value)return;
 const signals=[...world.query('Signal')].map(([id])=>world.getComponent<Signal>(id,'Signal')!).filter(x=>x.name==='life.command');if(!signals.length)return;
 const trace=findDebugTrace(world);
 for(const sig of signals.slice(0,1))try{const c=JSON.parse(sig.arg??'') as Command;const state=JSON.parse(box.value) as LifeState;const next=applyCommand(state,c);box.value=JSON.stringify(next);if(trace)appendTrace(trace,trace.tick??0,'cart-game628-life-slice',next.last?.ok?'commit':'reject',c.kind,next.notice);}catch{if(trace)appendTrace(trace,trace.tick??0,'cart-game628-life-slice','reject','invalid-command','malformed JSON');}
}}]});
