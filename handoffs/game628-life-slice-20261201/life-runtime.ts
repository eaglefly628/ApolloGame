import {Engine} from '../../src/runtime/engine.js';
import {applyCommands} from '../../src/net/commands.js';
import {QueuedInputSource} from '../../src/net/host/queued-input.js';
import {parseManifest} from '../../src/assembly/manifest.js';
import {LocalStorageSavePort,sealEnvelope,openEnvelope,type SavePort,type SaveCodec,CorruptSaveError} from '../../src/services/save/index.js';
import type {StringVar} from '../../src/engine/protocol/components.js';
import manifest from '../../library/game628-life-slice/manifest.json';
import meta from '../../library/game628-life-slice/meta.json';
import {cartCapability,commandFingerprint,initialState,validateState,type LifeState,type Command,type Config,ITEMS,currency,availableStock,price,shift,knowsUsual} from '../../library/game628-life-slice/logic.js';
import {invCount,invCanAdd} from '../../src/skills/tier2/inventory.js';
import {recallFrom} from '../../src/skills/tier2/memory-core.js';
import type {LifeView,LifePanelTab,LifeAction} from './contract.js';
import {stores,type ShopEconomy} from './shop.js';
export const BUILD='G628-LIFE-20261201-r1';
export const SLOT='life-slice';
export const codec:SaveCodec={gameId:'game628-life-slice',schema:2,migrations:{1:old=>({...old as object,version:2,placed:{}})}};
export const IDENTITY={model:'shopkeeper-1',target:'bakery-talk',receiver:'receiver-bakery-talk',resident:'resident-03'};
export interface LifeRuntime {context():Pick<LifeState,'revision'|'era'|'townDay'|'location'>;read():LifeState;dispatch(kind:string,arg?:Partial<Command>):Promise<{ok:boolean;message:string}>;flush():Promise<void>;view(tab?:LifePanelTab):LifeView;economy:ShopEconomy;beginQuote(target:string,sequence:number):void;onChange(fn:()=>void):()=>void;setLocation(location:string):Promise<void>;dispose():void;busy():boolean}
export async function createLifeRuntime(options:{port?:SavePort;now:()=>number;realDate:string;features?:{tsCarts:boolean};allowTs?:boolean;config?:Config;birthday?:number}):Promise<LifeRuntime>{
 if(!(options.features??{tsCarts:true}).tsCarts||!(options.allowTs??meta.allowTs)||!manifest.meta.allowTs||cartCapability.id!=='cart-game628-life-slice')throw Error('生活卡带未获 TS 运行授权');
 const port=options.port??new LocalStorageSavePort('game628-life-slice:');
 const envelope=await port.read(SLOT);let state:LifeState;
 if(envelope){const data=openEnvelope(envelope,codec);validateState(data);state=data;}
 else {if((await port.list()).some(s=>s.slot===SLOT))throw new CorruptSaveError('存在存档索引但内容无法读取；已保留原档，请先修复或备份。');state=initialState(options.realDate,`life-${options.realDate}`,options.birthday??31,options.config);validateState(state);await port.write(SLOT,sealEnvelope(state,codec,options.now()));}
 const queue=new QueuedInputSource('player'),engine=new Engine({input:queue});const bp=parseManifest(manifest);bp.capabilities.push(cartCapability);bp.entities.life.StringVar!.value=JSON.stringify(state);engine.load(bp);
 const box=()=>engine.world.getComponent<StringVar>('life','StringVar')!;
 let committed=structuredClone(state);
 const read=()=>structuredClone(committed);
 let pending:Promise<void>=Promise.resolve(),saving=false,stopped=false,ordinal=0,saveStatus='已保存';
 let quote:{id:string;target:string;store:string;product:string;era:string;day:number;revision:number}|undefined;
 const listeners=new Set<()=>void>();
 const changed=()=>{for(const fn of listeners)try{fn();}catch(e){console.warn('[life:observer-reject]',e instanceof Error?e.message:'observer error');}};
 async function dispatch(kind:string,arg:Partial<Command>={}){
  if(stopped)return {ok:false,message:'会话已关闭'};
  if(saving)return {ok:false,message:'正在保存上一项操作，请稍候'};
  let c:Command,encoded:string;
  try{
   if(!arg||typeof arg!=='object'||typeof kind!=='string')throw Error('invalid argument');
   c={...arg,id:arg.id??`${committed.saveId}:command:${committed.revision+1}:${++ordinal}`,kind};
   encoded=JSON.stringify(c);
   if(kind==='buy'){
    if(!quote||c.id!==quote.id||c.item!==quote.product||c.target!==quote.target||c.amount!==1||quote.day!==committed.townDay||quote.era!==committed.era)return {ok:false,message:'请先查看实际货架的本地价签，数量为一份。'};
    const previous=committed.processed[c.id];
    if(previous&&previous.fingerprint!==commandFingerprint(c))return {ok:false,message:'交易号内容冲突'};
    if(!previous&&quote.revision!==committed.revision)return {ok:false,message:'这张价签已过期，请重新查看货架。'};
   }
  }catch{return {ok:false,message:'动作参数无法保存，请使用有效的整数和文字。'};}
  const before=box().value;
  saving=true;saveStatus='保存中…';
  let next:LifeState,result:{ok:boolean;message:string};
  try{
   queue.enqueueAction('life.command',{arg:encoded});
   for(let i=0;i<3;i++){const tick=engine.world.getVersion()+1;applyCommands(engine.world,queue.commandsForTick(tick));engine.world.tick();}
   next=JSON.parse(box().value) as LifeState;
   result=next.last?.id===c.id?{ok:next.last.ok,message:next.last.message}:{ok:false,message:'动作未被接收'};
   validateState(next);
  }catch(e){box().value=before;saving=false;saveStatus='操作未保存';changed();return {ok:false,message:e instanceof Error?e.message:'操作参数无效'};}
  pending=(async()=>{
   try{await port.write(SLOT,sealEnvelope(next,codec,options.now()));committed=structuredClone(next);saveStatus='已保存';}
   catch(e){box().value=before;result.ok=false;result.message='保存失败，操作已回退，原存档保留。';saveStatus=result.message;console.warn('[life:save-reject]',e instanceof Error?e.message:'storage error');}
   finally{saving=false;changed();}
  })();
  changed();await pending;return result;
 }
 const economy:ShopEconomy={
  balance:()=>committed.wallet[currency(committed)],stock:(_s,p)=>availableStock(committed,p.id),owned:(_s,p)=>invCount(committed.bag,p.id),bag:()=>({used:committed.bag.items.length,capacity:committed.bag.slots}),
  availability(store,id,n){const s=committed,p=price(s,id);const canonical=stores.find(x=>x.id===store.id);
   if(!canonical?.products.some(item=>item.id===id)||!ITEMS[id]||p===undefined||n!==1)return {ok:false,reason:'invalid'};
   if(availableStock(s,id)<n)return {ok:false,reason:'stock'};if(!invCanAdd(s.bag,id,n))return {ok:false,reason:'capacity'};
   if(p*n>s.wallet[currency(s)])return {ok:false,reason:'funds'};return {ok:true};
  },
  async buy(store,id,n){
   if(n!==1||!quote||quote.store!==store.id||quote.product!==id||quote.day!==committed.townDay||quote.era!==committed.era)return {ok:false,reason:'invalid'};
   const previous=committed.processed[quote.id];
   if(previous?.ok)return {ok:true};
   if(quote.revision!==committed.revision)return {ok:false,reason:'invalid'};
   const check=this.availability(store,id,n);if(!check.ok)return check;
   const result=await dispatch('buy',{id:quote.id,item:id,amount:n,target:quote.target});
   return result.ok?{ok:true}:{ok:false,reason:'invalid'};
  }
 };
 function view(tab:LifePanelTab='work'):LifeView{const s=read(),w=shift(s),cur=currency(s),defs=s.config.currencyLabels;let speaker='许桂兰',dialogue=s.notice;const actions:LifeAction[]=[];
 const action=(id:string,label:string,arg?:string,primary=false,disabled=false)=>actions.push({id,label,arg,primary,disabled:disabled||saving});
 if(tab==='work'){
  if(s.era==='ancient'){speaker='测试提示';dialogue='当前仅借用面包房画面测试跨时代状态。现代早班不在这里开放。';}
  else if(s.location!=='bakery-room'){dialogue='先沿街走到面包房，进门后就可以找我帮早班。也可以直接逛逛、买些面包。';}
  else if(!w){dialogue='早，愿意帮我一班吗？先看单，再取货、装袋、递给客人。这一班 '+s.config.shiftWage+'，不明白随时问。';action('life.start','接这一班',undefined,true);}
  else if(w.stage==='read')action('life.read-order','看订单，准备接待',undefined,true);
  else if(w.stage==='order'){speaker='周启明 · 老周';dialogue='早，还是老样子。';action('life.ask','问一句：“您平时买哪种？”',undefined,true);if(knowsUsual(s))action('life.remember','记得：一份全麦');action('life.help','轻声请桂兰提醒');}
  else if(w.stage==='fetch'){speaker=w.helped?'许桂兰':'周启明 · 老周';dialogue=s.notice+' 关上这页，走到看得见的全麦架，按 E 取货。';}
  else if(w.stage==='bag')action('life.bag','沿折线合好纸袋',undefined,true);
  else if(w.stage==='serve')action('life.serve','把面包递给老周',undefined,true);
  else if(w.stage==='complete')action('life.pay',`收工领取 ${w.wage}`,undefined,true);
  else if(w.stage==='paid'){dialogue='这一班工钱已领。老周的习惯、你做过的事都会留下；下个清晨可以再来。';action('life.pay','核对这一班已领（不会重发）');}
  else dialogue='这班已结束，未完成的班不领工资，下次仍可以来。';
  for(const due of Object.values(s.shifts).filter(x=>x.stage==='complete'&&x.id!==w?.id))action('life.pay',`补领镇内第 ${due.day} 日工钱 ${due.wage}`,due.id,true);
  action('life.rest','歇一会儿');action('life.sleep','睡到下一镇内清晨');
 } else if(tab==='wallet'){action('life.deposit','存入银行 10','10');action('life.withdraw','从银行取 10','10');}
 else if(tab==='bag'){action('life.sort','整理叠放');if(s.placed['home:table'])action('life.pickup','收回桌上的杯子');}
 else if(tab==='test'){action('life.era',s.era==='modern'?'测试：切到古代':'测试：返回现代',s.era==='modern'?'ancient':'modern');if(s.config.currencyMode==='exchange')action('life.exchange','按明示汇率兑换 10','10');action('life.sleep','测试：下一镇内清晨');}
 const entries=recallFrom(s.memories.player??[],{now:s.sequence,k:6});const memories=entries.flatMap(m=>s.knowledge.player?.find(k=>k.eventId===m.id)?.facts??[]);
 const names:Record<string,string>={common:defs.common,modern:defs.modern,ancient:defs.ancient};
 return {buildId:BUILD,realDate:s.realDate,townDay:s.townDay,time:`${String(Math.floor(s.minute/60)).padStart(2,'0')}:${String(s.minute%60).padStart(2,'0')}`,era:s.era==='modern'?'现代':'古代测试（同一画面）',wallet:`${s.wallet[cur]} ${names[cur]}`,bank:`${s.bank[cur]} ${names[cur]}`,notice:s.notice,context:s.location==='bakery-room'?'梧桐面包房 · 同页实体货架':'梧桐街 · 生活纵切候选',stage:w?({read:'看单',order:'确认老样子',fetch:'实际架上取货',bag:'装袋',serve:'递给客人',complete:'收工待领薪',paid:'本班已领薪',missed:'本班未完成'} as Record<string,string>)[w.stage]:'今天还没接班',speaker,dialogue,actions,
 personality:`慢慢形成的做事习惯：细心 ${s.personality.carefulness} · 好奇 ${s.personality.curiosity} · 外向 ${s.personality.sociability}。请教和认真接待会留下小变化。`,body:`此刻精力 ${s.body.energy} · 心情 ${s.body.mood}。休息和吃东西会改变当下状态，不需要为了生存赶工。`,bagSummary:`随身 ${s.bag.items.length}/${s.bag.slots} 格 · 每堆最多 ${s.bag.maxStack} · 现代与古代共用一份`,items:s.bag.items.map((item,index)=>{const def=ITEMS[item.kind];return {kind:item.kind,name:def.name,count:item.count,note:def.use.includes(s.era)?'随身可用': '当地无授时网络，仍可随身携带',actions:[{id:'life.use',label:def.food?'吃一份':'快捷使用',arg:item.kind,disabled:saving},...(item.count>1?[{id:'life.split',label:'拆出一件',arg:String(index),disabled:saving}]:[]),...(def.place?[{id:'life.place',label:'放到小屋桌面（固定摆位测试）',arg:item.kind,disabled:saving}]:[])]};}),memories:memories.length?memories:['你还没有亲历这些街坊的旧事。认识人，从问一句开始。'],ledger:s.ledger.slice(-6).map(t=>`${t.id.startsWith('wage:')?'工资 · ':''}${t.reason}：${t.postings.filter(p=>p.account!=='external').map(p=>`${p.account==='wallet'?'钱包':'银行'} ${p.amount>0?'+':''}${p.amount} ${names[p.currency]}`).join('；')}`),settingsNote:`测试切时代尚未接正式世界入口，仅验证同一个钱包与背包。当地价签明确显示价格。${s.config.currencyMode==='shared'?'当前采用共用计价试验，不自动兑换。':`显式兑换：${s.config.exchange.modernToAncientDenominator} 元 → ${s.config.exchange.modernToAncientNumerator} 文，反向按同率；须主动确认。`}价格、工资和积蓄均为可调样例。`,saveStatus};
 }
 const api:LifeRuntime={context:()=>({revision:committed.revision,era:committed.era,townDay:committed.townDay,location:committed.location}),read,dispatch,flush:()=>pending,view,economy,beginQuote:(target,seq)=>{const product=target.startsWith('display-bakery-room-')?target.slice('display-bakery-room-'.length):'';const store=stores.find(x=>x.products.some(p=>p.id===product));quote=store&&Number.isSafeInteger(seq)?{id:`${committed.saveId}:quote:${committed.revision}:${target}:${seq}`,target,store:store.id,product,era:committed.era,day:committed.townDay,revision:committed.revision}:undefined;},onChange(fn){listeners.add(fn);return()=>listeners.delete(fn);},setLocation:async target=>{if(read().location===target)return;await dispatch('location',{target});},dispose(){stopped=true;listeners.clear();engine.stop();},busy:()=>saving};
 if(state.realDate!==options.realDate)await dispatch('real-date',{realDate:options.realDate});return api;
}
