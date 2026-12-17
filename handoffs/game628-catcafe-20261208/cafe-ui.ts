import type {LayoutNode} from '../../src/ui/components/types.js';
import type {LifeState,Stamp} from './cart/logic.js';
import {cafe,recallCafe} from './cafe.js';

export type CafeDialogView='brief'|'progress'|'recall';
/** Presentation does not grant care, knowledge or payment. The host/cart owns those checks. */
export interface CafePresentation {
 showAccept?:boolean;showBegin?:boolean;showPay?:boolean;progressMinutes?:number;
 status?:'idle'|'observing'|'interrupted'|'completed';notice?:string;busy?:boolean;
}
const label=(id:string,text:string,size=15,bold=false):LayoutNode=>({id,type:'Label',props:{text,size,bold,color:'text'}});
const group=(id:string,children:LayoutNode[],gap=10):LayoutNode=>({id,type:'Panel',props:{bare:true},layout:{direction:'column',gap},children});
const button=(id:string,text:string,action:string,disabled=false,primary=false):LayoutNode=>({id,type:'Button',props:{label:text,action,disabled,kind:primary?'primary':'quiet',shape:'pill'},layout:{minHeight:48,press3d:true}});
function when(stamp:Stamp):string {
 return `${stamp.realDate??'迁入前'} · 镇内第 ${stamp.townDay} 日 ${String(Math.floor(stamp.minute/60)).padStart(2,'0')}:${String(stamp.minute%60).padStart(2,'0')}`;
}
/** Pure closed LayoutNode data; the existing native dialog supplies modal semantics. */
export function cafeDialog(s:LifeState,view:CafeDialogView,presentation:CafePresentation={}):LayoutNode {
 const state=cafe(s),p=presentation,observing=state.stage==='observing'||p.status==='observing';
 const ready=state.stage==='ready',paid=state.stage==='paid',interrupted=p.status==='interrupted'&&!ready&&!paid;
 const elapsed=Number.isFinite(p.progressMinutes)?Math.max(0,Math.min(state.quietMinutes,p.progressMinutes!)):0;
 const minutes=(n:number)=>Number.isInteger(n)?String(n):n.toFixed(1);
 const title=view==='brief'?'猫咖晚班 · 窗边静观':view==='recall'?'米拉和瓦片的记忆':'窗边静观';
 const body:LayoutNode[]=[],controls:LayoutNode[]=[];
 if(view==='brief'){
  body.push(group('cafe-instructions',[
   label('cafe-speaker','米拉的交代',14,true),
   label('cafe-brief','瓦片在窗边休息。留在它附近，安静陪它待一会儿，让它慢慢熟悉你在旁边的身影。',17,true),
   label('cafe-care-boundary','不用叫醒它，也不用伸手。看见它安稳休息，就是这次试班要做的事。'),
  ]));
  body.push({id:'cafe-terms',type:'Panel',props:{bg:'raised'},layout:{direction:'grid',minCol:130,gap:14,padding:12},children:[
   group('cafe-wage-term',[label('cafe-wage-label','候选工钱',13),label('cafe-wage',`${state.wage} 元`,22,true)],4),
   group('cafe-xp-term',[label('cafe-xp-label','候选动物照料经验',13),label('cafe-xp',`${state.animalCareXp} 点`,22,true)],4),
  ]});
  body.push(label('cafe-duration',`连续安静陪伴 ${state.quietMinutes} 镇内分钟。完成后请米拉验收，再领工钱与经验。`,15,true));
  body.push(label('cafe-interruption-help','移动、离开窗边或重新进入游戏，都会中断本次静观；没有惩罚，可以回来重新开始。',14));
  body.push(label('cafe-candidate-note','这是一次静观试班，工钱与经验均为候选可调数值。',13));
 }else if(view==='progress'){
  const status=paid?'本次试班已结账':ready?'静观已完成，等米拉验收':interrupted?'这次静观已中断':observing?'正在安静陪伴瓦片':p.status==='completed'?'静观时段已结束，正在确认记录':'准备在窗边安静待一会儿';
  body.push(label('cafe-status',status,18,true));
  if(observing&&!interrupted&&!ready&&!paid){
   body.push(label('cafe-progress-label',`已安静陪伴 ${minutes(elapsed)} / ${state.quietMinutes} 镇内分钟`,15,true));
   body.push({id:'cafe-progress',type:'ProgressBar',props:{value:elapsed,max:state.quietMinutes,tone:'accent',showValue:false}});
   body.push(label('cafe-progress-help','留在窗边，不走动、不惊扰。你可以收起面板继续看猫。',14));
  }else body.push(label('cafe-progress-help',paid?'工钱与照料经验已记入原来的账户。下次见面，留意瓦片对熟悉身影的反应。':ready?'这次实际完成的静观已留下记录。靠近米拉，请她确认这班的工钱。':interrupted?'没有扣钱，也没有惩罚。准备好后，再从头安静陪它一会儿。':'靠近窗边的瓦片，等米拉在旁边，再开始这一小段安静陪伴。'));
 }else{
  const known=recallCafe(s),entries=known.mira.entries.slice(0,3);
  body.push(group('cafe-mira-recall',[
   label('cafe-mira-title','米拉 · 亲眼见过的照料',17,true),
   ...(entries.length?entries.map((e,index)=>group(`cafe-memory-${index}`,[
    label(`cafe-memory-${index}-text`,e.text),label(`cafe-memory-${index}-stamp`,'得知：'+when(e.learned),13),
   ])): [label('cafe-mira-empty','米拉：我还没有亲眼见过你完成这次静观。回来时，可以一起在窗边待一会儿。')]),
  ]));
  body.push({id:'cafe-animal-recall',type:'Panel',props:{bg:'raised'},layout:{direction:'column',gap:8,padding:12},children:[
   label('cafe-animal-title','瓦片 · 对熟悉身影的反应',17,true),
   label('cafe-animal-cue',known.animal.recognizesPlayer?'瓦片已经熟悉这段安静陪伴。下次你靠近时，留意它是否愿意走近。':'瓦片还没有这段安静陪伴的记忆。给它一点空间，等它愿意慢慢熟悉你。'),
  ]});
 }
 if(p.notice)body.push(label('cafe-notice',p.notice,14,true));
 if(view!=='recall'){
  if((p.showAccept??state.stage==='available')&&state.stage==='available')controls.push(button('cafe-accept','接下静观试班','cafeAccept',p.busy,true));
  if((p.showBegin??state.stage==='accepted')&&state.stage==='accepted')controls.push(button('cafe-begin',interrupted?'重新开始静观':'开始安静陪伴','cafeBegin',p.busy,true));
  if(observing&&!ready&&!paid)controls.push(button('cafe-cancel','结束这次静观','cafeCancel',p.busy));
  if((p.showPay??ready)&&ready)controls.push(button('cafe-pay','请米拉验收并领工钱','cafePay',p.busy,true));
 }
 return {id:'cafe-panel',type:'Panel',props:{bare:true},layout:{direction:'column',maxWidth:660},children:[
  {id:'cafe-surface',type:'Panel',props:{bg:'panel'},layout:{direction:'column',gap:14,padding:16,maxHeight:620,minWidth:0},children:[
   group('cafe-header',[label('cafe-title',title,22,true),label('cafe-subtitle','猫咖窗边 · 米拉与瓦片',13)],6),
   {id:'cafe-scroll',type:'Panel',props:{bare:true,scroll:true},layout:{direction:'column',gap:14,maxHeight:430,minHeight:0},children:body},
   ...(controls.length?[group('cafe-actions',controls,8)]:[]),
   button('cafe-close',view==='progress'?'收起面板，看猫':'返回猫咖','cafeClose'),
  ]},
 ]};
}
