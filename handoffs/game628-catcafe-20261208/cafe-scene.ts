import type {IWorld} from '@engine/core/types.js';
import type {AnimState3D,Transform,Transform3D} from '@engine/protocol/components.js';
import {mountUI,validateLayoutNode} from '@ui/components/index.js';
import type {Morning} from './morning.js';
import type {LifeRuntime} from './life-runtime.js';
import {cafe,recallCafe} from './cafe.js';
import {cafeDialog} from './cafe-ui.js';
import {CASE_THEME} from './case-theme.js';
export function createCafeScene(world:IWorld,life:LifeRuntime,morning:Morning,blocked:()=>boolean){
 const modal=document.getElementById('cafe-modal') as HTMLDialogElement;
 const player=world.getComponent<Transform>('player','Transform')!;
 world.createEntity('animal-wapian');
 world.addComponent('animal-wapian',{type:'Transform3D',x:88.5,y:-.00394,z:1.86,rotY:0});
 world.addComponent('animal-wapian',{type:'Model3D',modelKey:'wapian-window',scale:1});
 world.addComponent('animal-wapian',{type:'AnimState3D',clip:'cat_window_idle',speed:1,loop:true});
 world.addComponent('animal-wapian',{type:'Visibility',visible:true});
 const motion=world.getComponent<AnimState3D>('animal-wapian','AnimState3D')!;
 let ui:ReturnType<typeof mountUI>|undefined,view:'brief'|'progress'|'recall'='brief',busy=false,interrupted=false,notice='';
 let lease:{nonce:string;x:number;z:number;seconds:number;lastWall:number;startedMinute:number}|undefined;
 let elapsed=0,routeUntil=0,nearLast=false,recognitions=0,retryAt=0;
 let pendingNonce:string|undefined;
 const events:{kind:string;minute:number;seconds?:number}[]=[];
 const record=(kind:string,seconds?:number)=>{events.push({kind,minute:morning.minute(),...(seconds===undefined?{}:{seconds})});if(events.length>100)events.shift();};
 const distance=(x:number,z:number)=>Math.hypot(player.x-x,player.y-z);
 const catNear=()=>morning.place==='street'&&distance(88,1.86)<1.65;
 function contact(){
  const mira=world.getComponent<Transform3D>('resident-05','Transform3D');
  const visibility=world.getComponent<{type:'Visibility';visible:boolean}>('resident-05','Visibility');
  return morning.place==='street'&&!blocked()&&!!mira&&visibility?.visible===true&&distance(mira.x,mira.z)<2.5&&distance(88.3,2.45)<1.65;
 }
 function draw(){
  const state=cafe(life.state());
  const tree=cafeDialog(life.state(),view,{showAccept:contact()&&state.stage==='available',showBegin:contact()&&state.stage==='accepted',showPay:contact()&&state.stage==='ready',progressMinutes:(lease?.seconds??0)/morning.settings().clock.activeTownMinutePerRealSeconds,status:lease?'observing':state.stage==='ready'?'completed':interrupted?'interrupted':'idle',notice,busy});
  const issues=validateLayoutNode(tree);if(issues.length)throw Error(JSON.stringify(issues));
  if(ui)ui.update(tree);else ui=mountUI(document.getElementById('cafe-content')!,tree,{},CASE_THEME,{enqueueAction:name=>{void action(name);}});
 }
 const perform=(kind:string,target?:string)=>morning.command(kind,{...(target?{target}:{})});
 async function flushCancel(){
  if(!pendingNonce||life.busy()||busy)return;
  const nonce=pendingNonce;busy=true;
  try{const result=await perform('cafe-cancel',nonce);if(result.ok&&pendingNonce===nonce)pendingNonce=undefined;else if(!result.ok){notice=result.message;retryAt=elapsed+.2;}}
  finally{busy=false;if(modal.open)draw();}
 }
 async function cancel(reason:string){
  const nonce=lease?.nonce??pendingNonce??cafe(life.state()).beginLease?.nonce;
  if(!nonce)return;
  const seconds=lease?.seconds;lease=undefined;pendingNonce=nonce;interrupted=true;notice=reason;record('quiet-cancel',seconds);
  await flushCancel();
 }
 async function action(name:string){
  if(name==='cafeClose'){modal.close();return;}
  if(name==='cafeCancel'){await cancel('这次观察中断了，可以重新开始。');if(modal.open)draw();return;}
  if(life.busy()||busy)return;
  if(pendingNonce){notice='正在保存这次中断，请稍候再开始。';draw();return;}
  if(!contact()){notice='米拉不在这个窗边，请等她回来再交接。';draw();return;}
  busy=true;
  try{
   if(name==='cafeAccept'){const r=await perform('cafe-accept');notice=r.message;if(r.ok)interrupted=false;view='progress';}
   else if(name==='cafeBegin'){
    if(!catNear()){notice='走近窗边的瓦片，再开始观察。';return;}
    const nonce=crypto.randomUUID(),r=await perform('cafe-begin',nonce);notice=r.message;
    if(r.ok){interrupted=false;lease={nonce,x:player.x,z:player.y,seconds:0,lastWall:performance.now(),startedMinute:(life.state().townDay-1)*1440+morning.minute()};record('quiet-begin');modal.close();}
   }else if(name==='cafePay'){const r=await perform('cafe-pay',cafe(life.state()).shiftId);notice=r.message;view=r.ok?'recall':'progress';if(r.ok)record('paid');}
  }finally{busy=false;if(modal.open)draw();}
 }
 async function open(){
  if(!contact()||busy||life.busy()||modal.open)return;
  if(!(await perform('location','catcafe-window')).ok)return;
  view=cafe(life.state()).stage==='available'?'brief':cafe(life.state()).stage==='paid'?'recall':'progress';draw();modal.showModal();
 }
 async function finish(){
  if(!lease||busy||life.busy())return;const active=lease;busy=true;
  try{const result=await perform('cafe-finish',active.nonce);notice=result.message;if(result.ok){record('quiet-finished',active.seconds);lease=undefined;interrupted=false;}}finally{busy=false;}
 }
 function tick(time:number,dt:number){
  elapsed=time;
  const visible=morning.place==='street'&&Math.abs(player.x-88.5)<28;
  world.getComponent<{type:'Visibility';visible:boolean}>('animal-wapian','Visibility')!.visible=visible;
  const near=visible&&catNear();
  if(near&&!nearLast&&recallCafe(life.state()).animal.recognizesPlayer){motion.clip='cat_cafe_route';motion.loop=false;routeUntil=elapsed+10.8;recognitions++;record('recognition');}
  if(routeUntil&&elapsed>=routeUntil){motion.clip='cat_window_idle';motion.loop=true;routeUntil=0;}
  nearLast=near;
  if(pendingNonce&&elapsed>=retryAt)void flushCancel();
  if(!lease)return;
  if(document.visibilityState!=='visible'||!contact()||!catNear()||Math.hypot(player.x-lease.x,player.y-lease.z)>.07||modal.open){void cancel('移动或离开会中断观察，不扣钱。');return;}
  const wall=performance.now();
  // Monotonic foreground duration cannot be earned from simulation catch-up.
  lease.seconds+=Math.max(0,Math.min((wall-lease.lastWall)/1000,.25));lease.lastWall=wall;
  const townMinutes=(life.state().townDay-1)*1440+morning.minute()-lease.startedMinute;
  if(lease.seconds>=cafe(life.state()).quietMinutes*morning.settings().clock.activeTownMinutePerRealSeconds&&townMinutes>=cafe(life.state()).quietMinutes)void finish();
 }
 const hidden=()=>{if(document.visibilityState!=='visible')void cancel('离开画面后观察中断。');};
 const blur=()=>void cancel('切换窗口后观察中断。');
 document.addEventListener('visibilitychange',hidden);window.addEventListener('blur',blur);
 return {open,contact,active:()=>!!lease,isOpen:()=>modal.open,tick,
  cue:()=>lease?`安静观察瓦片 · ${Math.min(cafe(life.state()).quietMinutes,Math.min(Math.floor(lease.seconds/morning.settings().clock.activeTownMinutePerRealSeconds),(life.state().townDay-1)*1440+morning.minute()-lease.startedMinute))}/${cafe(life.state()).quietMinutes} 分钟`:'',cancel:()=>cancel('已停止，可以稍后再来。'),
  evidence:()=>({contact:contact(),catNear:catNear(),active:!!lease,pendingCancel:!!pendingNonce,seconds:lease?.seconds??0,recognitions,clip:motion.clip,events:structuredClone(events),cat:{...world.getComponent<Transform3D>('animal-wapian','Transform3D')!},mira:world.getComponent<Transform3D>('resident-05','Transform3D')?{...world.getComponent<Transform3D>('resident-05','Transform3D')!}:null}),
  dispose(){ui?.();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('blur',blur);world.destroyEntity('animal-wapian');},
 };
}
