import{describe,it,expect}from'vitest';
import type{LayoutNode,LabelProps,ButtonProps,ProgressBarProps}from'../../src/ui/components/types.js';
import{validateLayoutNode}from'../../src/ui/components/validate.js';
import{initialState,applyCommand,type LifeState,type Command}from'./cart/logic.js';
import{cafe}from'./cafe.js';
import{cafeDialog,type CafeDialogView}from'./cafe-ui.js';
const walk=(node:LayoutNode):LayoutNode[]=>[node,...(node.children??[]).flatMap(walk)];
const texts=(node:LayoutNode)=>walk(node).filter(n=>n.type==='Label').map(n=>(n.props as LabelProps).text??'').join('\n');
const actions=(node:LayoutNode)=>walk(node).filter(n=>n.type==='Button').map(n=>(n.props as ButtonProps).action);
function fixture(stage='available'):LifeState{
 let s=initialState('2026-12-08','cafe-ui-fixture'),count=0;
 const run=(kind:string,arg:Partial<Command>={})=>{s=applyCommand(s,{id:'ui-'+(++count),kind,...arg});expect(s.last?.ok,s.last?.message).toBe(true);};
 run('clock',{day:1,minute:1010});run('location',{target:'catcafe-window'});
 if(stage==='available')return s;
 run('cafe-accept');if(stage==='accepted')return s;
 run('cafe-begin',{target:'quiet-ui'});if(stage==='observing')return s;
 run('clock',{day:1,minute:1013});run('cafe-finish',{target:'quiet-ui'});if(stage==='ready')return s;
 run('cafe-pay',{target:cafe(s).shiftId});return s;
}
describe('cafe closed LayoutNode projection',()=>{
 it('validates every real command stage and view, with unique IDs and closed actions',()=>{
  for(const stage of ['available','accepted','observing','ready','paid'])for(const view of ['brief','progress','recall'] as CafeDialogView[]){
   const tree=cafeDialog(fixture(stage),view),nodes=walk(tree);expect(validateLayoutNode(tree)).toEqual([]);expect(new Set(nodes.map(n=>n.id)).size).toBe(nodes.length);
   for(const node of nodes.filter(n=>n.type==='Button')){expect((node.props as ButtonProps).action).toMatch(/^cafe(Accept|Begin|Cancel|Pay|Close)$/);expect(node.layout?.minHeight).toBeGreaterThanOrEqual(48);expect(node.layout?.fx).toBeUndefined();}
  }
 });
 it('shows quoted candidate values and interruptions before accepting, not another job wage',()=>{
  const s=fixture(),quote=cafe(s),text=texts(cafeDialog(s,'brief'));expect(text).toContain(`${quote.wage} 元`);expect(text).toContain(`${quote.animalCareXp} 点`);expect(text).toContain(`${quote.quietMinutes} 镇内分钟`);expect(text).toContain('候选可调');expect(text).toContain('没有惩罚');
  const accepted=fixture('accepted');const stored=accepted.cafe!.shifts[cafe(accepted).shiftId];stored.quote={wage:17,animalCareXp:3,quietMinutes:4};const oldQuote=texts(cafeDialog(accepted,'brief'));expect(oldQuote).toContain('17 元');expect(oldQuote).toContain('3 点');expect(oldQuote).toContain('4 镇内分钟');
 });
 it('presentation flags can hide a valid action but cannot grant a wrong-stage action',()=>{
  expect(actions(cafeDialog(fixture(),'brief',{showAccept:false,showPay:true}))).not.toContain('cafeAccept');
  expect(actions(cafeDialog(fixture(),'brief',{showPay:true}))).not.toContain('cafePay');
  expect(actions(cafeDialog(fixture('paid'),'progress',{showAccept:true,showBegin:true,showPay:true}))).toEqual(['cafeClose']);
  expect(actions(cafeDialog(fixture('ready'),'progress',{busy:true}))).toContain('cafePay');
  const pay=walk(cafeDialog(fixture('ready'),'progress',{busy:true})).find(n=>n.id==='cafe-pay')!;expect((pay.props as ButtonProps).disabled).toBe(true);
 });
 it('uses host progress as display only and never mutates state or invents completion',()=>{
  const s=fixture('observing'),before=structuredClone(s);const tree=cafeDialog(s,'progress',{progressMinutes:100,status:'observing'});const bar=walk(tree).find(n=>n.id==='cafe-progress')!;
  expect((bar.props as ProgressBarProps).value).toBe(cafe(s).quietMinutes);expect(texts(tree)).toContain('正在安静陪伴');expect(actions(tree)).not.toContain('cafePay');expect(s).toEqual(before);
  const invalid=walk(cafeDialog(s,'progress',{progressMinutes:NaN})).find(n=>n.id==='cafe-progress')!;expect((invalid.props as ProgressBarProps).value).toBe(0);
 });
 it('recalls actual Mira knowledge and species-appropriate animal cues without global fact leakage',()=>{
  const s=fixture('paid');const remembered=texts(cafeDialog(s,'recall'));expect(remembered).toContain('亲眼见过');expect(remembered).toContain('得知：2026-12-08');expect(remembered).toContain('已经熟悉');
  s.knowledge['resident-05']=[];const unlearned=texts(cafeDialog(s,'recall'));expect(unlearned).toContain('还没有亲眼见过');expect(unlearned).not.toContain('得知：');
  expect(unlearned).not.toContain('瓦片说');expect(unlearned).not.toContain('抚摸');expect(unlearned).not.toContain('声音');
 });
 it('keeps all action controls outside the scroll body, including the narrow-screen accept key',()=>{
  for(const stage of ['available','accepted','observing','ready']){
   const tree=cafeDialog(fixture(stage),'brief'),scroll=walk(tree).find(n=>n.id==='cafe-scroll')!;expect(actions(scroll)).toEqual([]);expect(walk(tree).find(n=>n.id==='cafe-actions')).toBeTruthy();
   const terms=walk(tree).find(n=>n.id==='cafe-terms')!;expect(terms.layout?.minCol).toBe(130);
  }
 });
 it('distinguishes an actual interruption from an ordinary accepted notice and preserves old R4 reads',()=>{
  const s=fixture('accepted');expect(texts(cafeDialog(s,'progress',{status:'idle',notice:'米拉已确认试班。'}))).not.toContain('这次静观已中断');
  expect(texts(cafeDialog(s,'progress',{status:'interrupted'}))).toContain('这次静观已中断');expect(actions(cafeDialog(s,'progress',{status:'interrupted'}))).toContain('cafeBegin');
  const legacy=initialState('2026-12-08','legacy-ui');const before=structuredClone(legacy);for(const view of ['brief','progress','recall'] as CafeDialogView[])cafeDialog(legacy,view);expect(legacy).toEqual(before);expect(legacy.cafe).toBeUndefined();
 });
});
