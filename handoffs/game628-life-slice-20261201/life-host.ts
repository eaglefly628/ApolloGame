import {mountUI} from '../../src/ui/components/index.js';
import {buildLifeHud,buildLifePanel} from './life-ui.js';
import {LIFE_THEME} from './theme.js';
import type {LifeRuntime} from './life-runtime.js';
import type {LifePanelTab} from './contract.js';
const tabs:LifePanelTab[]=['work','bag','memory','wallet','test'];
export function mountLifeHost(life:LifeRuntime,navigateAfterSleep:()=>Promise<void>){
 const host=document.getElementById('life-hud-host')!,modal=document.querySelector<HTMLDialogElement>('#life-dialog')!,inside=document.getElementById('life-panel-layout')!;
 let tab:LifePanelTab='work',prior:HTMLElement|null=null;let panel:ReturnType<typeof mountUI>|undefined;const abort=new AbortController();
 function close(){if(!modal.open)return;modal.close();panel?.();panel=undefined;(prior?.isConnected?prior:prior?.id?document.getElementById(prior.id):null)?.focus();}
 async function action(name:string,value?:{arg?:string}){if(name==='life.close'){close();return;}if(name==='life.open'){if(!tabs.includes(value?.arg as LifePanelTab))return;tab=value!.arg as LifePanelTab;if(!modal.open){if(document.querySelector<HTMLDialogElement>('#world-modal')?.open)return;prior=document.activeElement as HTMLElement;modal.showModal();}draw();inside.querySelector<HTMLElement>('#life-close')?.focus();return;}
  if(!name.startsWith('life.'))return;const kind=name.slice(5);const arg=value?.arg;const args=['use','place','take'].includes(kind)?{item:arg}:['deposit','withdraw','exchange'].includes(kind)?{amount:Number(arg)}:kind==='era'?{era:arg as 'modern'|'ancient'}:kind==='split'||kind==='merge'||kind==='pay'?{target:arg}:{};
  const result=await life.dispatch(kind,args);if(kind==='sleep'&&result.ok){close();await navigateAfterSleep();}draw();
 }
 const hud=mountUI(host,buildLifeHud(life.view(tab)),{},LIFE_THEME,{enqueueAction:(n,v)=>{void action(n,v);}});
 function draw(){hud.update(buildLifeHud(life.view(tab)));if(modal.open){const focus=(document.activeElement as HTMLElement)?.id;const tree=buildLifePanel(life.view(tab),tab);if(panel)panel.update(tree);else panel=mountUI(inside,tree,{},LIFE_THEME,{enqueueAction:(n,v)=>{void action(n,v);}});const target=focus&&inside.querySelector<HTMLElement>('#'+CSS.escape(focus));if(target)target.focus();}}
 modal.addEventListener('cancel',e=>{e.preventDefault();close();},{signal:abort.signal});
 const off=life.onChange(draw);return {draw,open:()=>action('life.open',{arg:'work'}),dispose(){close();off();abort.abort();hud();}};
}
