import {interactionCapability, type InteractionAgent} from './interaction.js';
import {dialogueCapability, type DialogueScript} from '../../src/skills/tier3/dialogue.js';
import type {WorldBlueprint} from '../../src/assembly/demo.assembly.js';
import type {Transform, State} from '../../src/engine/protocol/components.js';
import type {Engine} from '../../src/runtime/engine.js';
import type {QueuedInputSource} from '../../src/net/host/queued-input.js';
import {mountUI, apolloBrocade, type LayoutNode} from '../../src/ui/components/index.js';
import {stores} from './shop.js';
import {type LifeRuntime} from './life-runtime.js';
import {price,shift,currency} from '../../library/game628-life-slice/logic.js';
import {buildLifePanel} from './life-ui.js';
import {LIFE_THEME} from './theme.js';
import {ticket, statusText} from './ticket.js';
import {displays, displayRoom, divider, roomNames, rooms, type Wall} from './display.js';
export {roomNames} from './display.js';
import pointsFile from './points.json';

type Point = {
  id:string; scene:string; name:string; action:'talk'|'enter'|'exit'|'inspect'|'shop';
  x:number; y:number; radius:number; exitRadius:number; minDot:number; enabled:boolean; priority:number;
  lines?:string[]; destination?:string; store?:string; product?:string;
};
const points: Point[] = [...pointsFile as Point[], ...displays.map(display=>{
  const product=stores.find(store=>store.id===display.store)?.products.find(item=>item.id===display.id);
  if(!product)throw Error(`Display without product: ${display.room}/${display.id}`);
  return {id:`display-${display.room}-${display.id}`,scene:display.room,action:'shop' as const,name:product.name,
    store:display.store,product:product.id,x:display.x,y:display.z+.42,radius:1.65,exitRadius:1.77,minDot:.45,enabled:true,priority:1};
})];
const byId = new Map(points.map(point => [point.id, point]));
if (byId.size !== points.length) throw Error('Duplicate interaction point ID');
const verbs = {talk:'对话',enter:'进入',exit:'出门',inspect:'查看',shop:'查看'};
const roomWalls: Wall[] = [[-3.6,-2.8,3.6,-2.6],[-3.6,-2.6,-3.4,2.4],[3.4,-2.6,3.6,2.4],[-2.65,2.4,2.65,2.6],divider];
const frontage: Wall[] = [[-13.25,-0.29,-2.46,0.28],[-0.68,-0.29,13.25,0.28]];

export function install(blueprint: WorldBlueprint, scene: string) {
  const entries = points.filter(point => point.scene === scene);
  if (!entries.length) return;
  if (!blueprint.capabilities.some(cap => cap.id === dialogueCapability.id)) blueprint.capabilities.push(dialogueCapability);
  blueprint.capabilities.push(interactionCapability);
  Object.assign(blueprint.entities.player, {InteractionAgent: {
    playerId:'p1',radius:1,minDot:0.4,candidate:'',target:'',held:false,sequence:0,event:'',
  }});
  for (const point of entries) {
    const receiver = `receiver-${point.id}`;
    const lines = point.lines ?? [point.name];
    blueprint.entities[receiver] = {
      State:{fsmId:receiver,current:'inactive',ticksInState:0},
      DialogueScript:{fsmId:receiver,nodes:Object.fromEntries(lines.map((text,index) => [
        `line-${index}`,{kind:'line',speaker:point.name,text,next:index+1 < lines.length ? `line-${index+1}` : null},
      ]))},
    };
    const entity = {
      Transform:{x:point.x,y:point.y,rotation:0,scaleX:1,scaleY:1},
      InteractionTarget:{enabled:point.enabled,priority:point.priority,dialogueEntity:receiver,entry:'line-0',inactive:'inactive',
        radius:point.radius,exitRadius:point.exitRadius,minDot:point.minDot,walls:scene === 'crowd-street' ? frontage : roomWalls},
    };
    blueprint.entities[point.id] = entity;
  }
}

const layout = (id:string,children:LayoutNode[]): LayoutNode => ({id,type:'Panel',props:{bg:'raised'},layout:{padding:12,gap:9},children});
const label = (id:string,text:string,size:'sm'|'lg'='sm'): LayoutNode => ({id,type:'Label',props:{text,size}});
const button = (id:string,text:string,action:string,arg?:string): LayoutNode => ({id,type:'Button',props:{label:text,action,actionArg:arg}});
type View = {page:string;engine:Engine;queue:QueuedInputSource;enabled:boolean};
export function interactionUi(host:HTMLElement, modal:HTMLDialogElement, active:()=>View|undefined, switchTo:(point:Point)=>void, blocked:()=>boolean, life:LifeRuntime, afterSleep:()=>Promise<void>) {
  const economy = life.economy;
  const modalLayout = modal.querySelector<HTMLElement>('#world-modal-layout')!;
  const api = new AbortController();
  const {signal} = api;
  let candidate = '';
  let prior = '';
  let view: View | undefined;
  let receipt = false;
  let closing = false;
  let prompt:ReturnType<typeof mountUI>|undefined;
  let panel:ReturnType<typeof mountUI>|undefined;
  const player = (v:View|undefined) => v?.engine.world.getComponent<InteractionAgent>('player','InteractionAgent');
  function confirm(expected?:string) {
    const current = active();
    const self = player(current);
    if (!current?.enabled || blocked() || !self) return;
    if(expected && self.candidate !== expected) return;
    current.queue.enqueueAction('interaction.confirm',{arg:expected});
  }
  function cancel() {
    const current=active();
    if(current?.enabled && player(current)?.target && !closing){
      closing=true;
      current.queue.enqueueAction('interaction.cancel');
    }
  }
  function close() {
    if (!modal.open) return;
    modal.close();
    if(parent!==window)parent.postMessage({kind:'game628-shop-modal',open:false},location.origin);
    panel?.();
    panel=undefined;
    (host.querySelector<HTMLButtonElement>('button') ?? document.querySelector<HTMLElement>('#scene-stage'))?.focus({preventScroll:true});
  }
  function draw(point:Point) {
    const current=active();
    if(!current) return;
    const store=stores.find(item=>item.id===point.store);
    const product=store?.products.find(item=>item.id===point.product);
    const receiver=`receiver-${point.id}`;
    const state=current.engine.world.getComponent<State>(receiver,'State');
    const node=state && current.engine.world.getComponent<DialogueScript>(receiver,'DialogueScript')?.nodes[state.current];
    if(!node || node.kind!=='line') return;
    if(product){product.price=price(life.read(),product.id)??0;if(!receipt&&!life.busy())life.beginQuote(point.id,player(current)?.sequence??0);}
    const isWork=point.id==='bakery-work'||point.id==='bakery-talk';
    const tree=isWork?buildLifePanel(life.view('work'),'work'):store && product ? ticket(store, product, economy, receipt,life.read().config.currencyLabels[currency(life.read())]) : layout('world-dialogue',[
      label('world-dialogue-name',point.name,'lg'),label('world-dialogue-line',node.text,'lg'),
      ...(point.action==='talk'&&node.next ? [button('world-next','继续','next')] : []),
      button('world-dismiss','返回 · Esc','cancel'),
    ]);
    if(store&&product&&shift(life.read())?.stage==='fetch')tree.children?.push(button('work-take','帮工：取这份面包装袋','life.take',product.id));
    if(store&&product)tree.children?.push(label('life-ticket-note',life.read().notice));
    const focusId = modal.contains(document.activeElement) ? document.activeElement?.id : undefined;
    if(panel) panel.update(tree);
    else {
      const existing = new Set(document.querySelectorAll('[data-anchor-debug]'));
      panel=mountUI(modalLayout,tree,{},LIFE_THEME,{enqueueAction:async(action,value)=>{
      if(blocked() || player(active())?.target!==point.id) return;
      if(action==='cancel'||action==='interaction.cancel'||action==='life.close'){cancel();return;}
      if(action==='next'){confirm();return;}
      if(action.startsWith('life.')){const result=await life.dispatch(action.slice(5),action==='life.take'?{item:value?.arg}:action==='life.pay'?{target:value?.arg}:{});if(action==='life.sleep'&&result.ok){close();await afterSleep();return;}draw(point);return;}
      if(action!=='shop.buy'||!store||!product||receipt||closing||life.busy())return;
      const result=await economy.buy(store,product.id,1);
      receipt=result.ok;
      if(result.ok)console.info('[shop:commit]',{store:store.id,product:product.id,balance:economy.balance(),bag:economy.bag()});
      else console.warn('[shop:reject]',{store:store.id,product:product.id,reason:result.reason});
      draw(point);
      }});
      const inspector = [...document.querySelectorAll('[data-anchor-debug]')].find(node => !existing.has(node));
      if (inspector) modal.append(inspector);
    }
    if (!modal.open){
      modal.showModal();
      if(parent!==window)parent.postMessage({kind:'game628-shop-modal',open:true},location.origin);
    }
    modal.setAttribute('aria-labelledby',isWork?'life-panel-title':store?'ticket-name':'world-dialogue-name');
    const old=focusId&&document.getElementById(focusId);
    const fallback=modal.querySelector<HTMLButtonElement>(store?'#ticket-back':'button:enabled');
    (old&&old.matches('button:enabled') ? old : fallback)?.focus({preventScroll:true});
  }
  window.addEventListener('keydown',event=>{
    const current=active();
    const self=player(current);
    if(!current?.enabled || !self || blocked() || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const el=document.activeElement;
    if(el?.closest('input,textarea,select,[contenteditable]')) return;
    if(event.repeat){if(modal.open&&event.code==='Enter')event.preventDefault();return;}
    if(event.code==='Escape' && self.target){
      event.preventDefault();event.stopImmediatePropagation();cancel();return;
    }
    if(event.code==='KeyE' && !self.target && self.candidate){
      event.preventDefault();event.stopImmediatePropagation();confirm(self.candidate);
    }
  },{capture:true,signal});
  modal.addEventListener('cancel',event=>{event.preventDefault();cancel();},{signal});
  modal.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const buttons=[...modal.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const next=event.shiftKey?buttons.at(-1):buttons[0];
    if(document.activeElement===(event.shiftKey?buttons[0]:buttons.at(-1))){
      event.preventDefault();next?.focus();
    }
  },{signal});
  return {
    gamepad(action:string){
      if(action==='cancel'){cancel();return;}
      if(action!=='confirm')return;
      if(!modal.open){confirm();return;}
      const control=modal.querySelector<HTMLButtonElement>('#ticket-buy')??modal.querySelector<HTMLButtonElement>('button:enabled');
      control?.click();
    },
    update(current:View){
      const self=player(current);
      if(view!==current){view=current;prior='';candidate='~';closing=false;close();}
      const next=blocked()||self?.target?'':self?.candidate??'';
      const point=byId.get(next);
      const promptKey=blocked()?'suspended':`${next}|${life.context().era}|${life.context().revision}`;
      if(candidate!==promptKey || !prompt){
        candidate=promptKey;
        const room=roomNames[current.page];
        const purveyor=stores.find(item=>item.id===point?.store);
        const fixedProduct=purveyor?.products.find(item=>item.id===point?.product);
        const quote=purveyor&&fixedProduct ? economy.availability(purveyor,fixedProduct.id,1) : undefined;
        const quoteText=quote?.ok?'':quote?statusText(quote):'';
        const currentLife=life.read();
        const buyDetails=fixedProduct?` · ${price(currentLife,fixedProduct.id)??'当地不售'} ${currentLife.config.currencyLabels[currency(currentLife)]}${quoteText?' · '+quoteText:''}`:'';
        const tree=layout('world-prompt-panel',[
          ...(room && !blocked() ? [label('room-caption',`${room} · 室内样板`)] : []),
          ...(point ? [button('world-action',`E ${verbs[point.action]} · ${point.name}${buyDetails}`,'confirm',point.id)] : []),
        ]);
        const wasFocused = host.contains(document.activeElement);
        if(prompt)prompt.update(tree);
        else prompt=mountUI(host,tree,{},apolloBrocade,{enqueueAction:(name,value)=>{if(name==='confirm')confirm(value?.arg);}});
        if(wasFocused) (host.querySelector<HTMLButtonElement>('button')??document.querySelector<HTMLElement>('#scene-stage'))?.focus({preventScroll:true});
      }
      const selected=blocked()?undefined:byId.get(self?.target??'');
      if(!selected){prior='';closing=false;close();return;}
      const receiver=`receiver-${selected.id}`;
      const cursor=current.engine.world.getComponent<State>(receiver,'State')?.current;
      const key=`${selected.id}|${self?.sequence}|${cursor}`;
      if(prior===key)return;
      const changed=!prior.startsWith(`${selected.id}|`);
      prior=key;
      if(selected.destination){cancel();switchTo(selected);return;}
      if(changed){receipt=false;life.beginQuote(selected.id,self?.sequence??0);}
      draw(selected);
    },
    dispose(){api.abort();close();prompt?.();},
  };
}

export function roomConfig(name:string, street:any) {
  const p=structuredClone(street.manifest.entities.player);
  Object.assign(p.Transform,{x:0,y:0.78});
  Object.assign(p.FaceDir,{x:0,y:-1});
  p.Bounds={minX:-3.1,maxX:3.1,minY:-1.55,maxY:1.95};
  delete p.WorldUI3D;
  delete p.CrowdAvoidance;
  const entities={
    player:p,
    'life-guilan':{Transform3D:{x:1.8,y:0,z:-2.1,rotY:0},Model3D:structuredClone(street.manifest.entities['shopkeeper-1'].Model3D),AnimState3D:{clip:'idle',speed:1,loop:true}},
    'life-leon':{Transform3D:{x:2.5,y:0,z:.2,rotY:-1.4},Model3D:{modelKey:'npc-face-bakery',scale:.95},AnimState3D:{clip:'idle',speed:1,loop:true}},camera:{Camera3D:{mode:'orbit',projection:'orthographic',pivotX:0,pivotY:0.80,pivotZ:0,yaw:0,pitch:0.65,distance:10,orthoSize:3.10}},
    sun:{Light3D:{kind:'directional',color:0xffe9c8,intensity:2.7,dirX:0.65,dirY:-1,dirZ:0.7}},
    fill:{Light3D:{kind:'ambient',color:0xffeed6,intensity:1.2}},
    ...displayRoom(name as keyof typeof rooms),
  };
  const assets=street.assets.filter((asset:any)=>[p.Model3D.modelKey,street.manifest.entities['shopkeeper-1'].Model3D.modelKey,'npc-face-bakery'].includes(asset.key));
  if(name==='bakery-room')assets.push({kind:'model',key:'market-bread-tray',src:'/art/neighborhood-v1/k-library/bread-tray.glb'});
  return {manifest:{capabilities:['t1-motion-apply','d1-overlap-detect','t2-collision-resolve','t2-bounds-clamp','t2-face-rotate'],entities},
    assets,
    quality:'normal',layout:structuredClone(street.layout),keys:street.keys,links:{},framing:{minHalfHeight:3.25,minHalfWidth:4.15}};
}

export function entrancePose(world:Engine['world']) {
  const pose = world.getComponent<Transform>('player','Transform')!;
  return {x:pose.x,y:pose.y};
}
