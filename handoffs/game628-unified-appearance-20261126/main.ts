import './style.css';
import './curtain.css';
import {faceParameter} from './face-handoff.js';
import {encodeAvatar,readAvatar,saveAvatar} from './avatar-handoff.js';
import {Engine} from '../../src/runtime/engine.js';
import {parseManifest} from '../../src/assembly/manifest.js';
import {GamepadInputSource} from '../../src/net/host/gamepad-input.js';
import {QueuedInputSource} from '../../src/net/host/queued-input.js';
import {createWorldDataSource} from '../../src/engine/host/ui-data-source.js';
import type {GameFlow} from '../../src/engine/protocol/components.js';
import {resolveBindings} from '../../src/ui/components/bindings.js';
import {mountUI} from '../../src/ui/components/server.js';
import {validateLayoutNode} from '../../src/ui/components/validate.js';
import {apolloBrocade} from '../../src/ui/components/apollo-kit.js';
import type {ButtonProps,LayoutNode} from '../../src/ui/components/types.js';

type Screen = 'home'|'face'|'street';
type View = {screen:Screen; overlay?:'menu'|'settings'; focus:string};
type EntryData = {
  manifest: Parameters<typeof parseManifest>[0];
  views: Record<string,View>;
  appearance:{scene:string;states:string[]};
};

async function run() {
type Prototype = {snapshot():Parameters<typeof readAvatar>[0]; shownAvatar():string|undefined};
const params=new URLSearchParams(location.search);
const name=params.get('profile') ?? 'default';
if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid entry profile ID');
async function loadData<T>(url:string):Promise<T>{
  const response=await fetch(url);
  if(!response.ok)throw Error(`Entry data missing: ${url}`);
  return response.json();
}
const [data,layout]=await Promise.all([
  loadData<EntryData>(`/entry-flow/${name}.json`),
  loadData<LayoutNode>('/entry-flow/layout.json'),
]);
const input=new QueuedInputSource('p1');
const pad=new GamepadInputSource('p1',0,{
  0:{action:'activate'},1:{action:'back'},9:{action:'back'},
  12:{action:'previous'},14:{action:'previous'},
  13:{action:'next'},15:{action:'next'},
});
const engine=new Engine({input});
engine.load(parseManifest(data.manifest));
const source=createWorldDataSource(engine.world.readView());
const flow=()=>engine.world.readView().getComponent<GameFlow>('entry','GameFlow')!;
const flowState=()=>flow().current;
const issues=validateLayoutNode(layout);
if(issues.length)throw Error(JSON.stringify(issues));
for(const state of flow().states){
  if(!data.views[state.id])throw Error(`Missing entry view: ${state.id}`);
}
let current=flowState();
let view=data.views[current]!;

const entry = document.querySelector<HTMLElement>('#entry')!;
const chrome = document.querySelector<HTMLElement>('#chrome')!;
const scene = document.querySelector<HTMLElement>('#scene')!;
const preview = document.querySelector<HTMLIFrameElement>('#preview')!;
const curtain = document.querySelector<HTMLElement>('#entry-curtain')!;
const loading = document.querySelector<HTMLElement>('#entry-loading')!;
const recovery = document.querySelector<HTMLElement>('#entry-recovery')!;
const retry = document.querySelector<HTMLButtonElement>('#entry-retry')!;
const exit = document.querySelector<HTMLButtonElement>('#entry-exit')!;
let streetAttempt:AbortController|undefined;

const theme = {
  ...apolloBrocade,
  bg0:'#f3e5cf', bg1:'#fff3de', bg2:'#edddbf',
  text:'#33251c', sub:'#684c37', dim:'#71523c', line:'#b99369',
  jade:'#913c29', jadeLine:'#a54c32', gold:'#8a4a33',
  fontSerif:'Songti SC, Noto Serif SC, serif',
  texture:undefined, panelTexture:undefined,
};
let volume=65, chosen='', status='', loadId=0;
let sound:AudioContext|undefined;
function tree():LayoutNode {
  const active=resolveBindings(layout,source).children ?? [];
  if(active.length!==1)throw Error('Expected one active entry panel');
  const panel=active[0]!;
  const note=panel.children?.find(node=>node.id==='face-note');
  if(note&&status)note.props={...note.props,text:status};
  const confirm=panel.children?.find(node=>node.id==='face-actions')?.children?.find(node=>node.id==='confirm');
  if(confirm){const actions=panel.children?.find(node=>node.id==='face-actions');if(actions)actions.children=actions.children?.filter(node=>node.id!=='confirm');}
  const gain=panel.children?.find(node=>node.id==='gain');
  if(gain)gain.props={...gain.props,value:volume};
  return panel;
}
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==preview.contentWindow||view.screen!=='face'||event.data?.kind!=='game628-avatar-ui')return;
  if(event.data.action==='avatar-ui.back'){input.enqueueAction('back');return;}
  if(event.data.action==='avatar-ui.confirm'&&source.flag?.('face-ready')){
    const candidate=currentAvatar();
    if(!candidate)return;
    chosen=encodeAvatar(candidate);
    saveAvatar(candidate);
    input.enqueueAction('confirm');
  }
});
function runtime():Prototype|undefined {
  return (preview.contentWindow as (Window & {apolloPrototype?:Prototype})|null)?.apolloPrototype;
}
function currentAvatar(){
  const editor=runtime();
  return editor?.shownAvatar ? readAvatar(editor.snapshot(),editor.shownAvatar()) : undefined;
}
function redraw(focus?:string){
  const {screen,overlay}=view;
  entry.dataset.screen=screen;
  entry.dataset.faceReady=String(screen==='face'&&source.flag?.('face-ready')===true);
  entry.dataset.overlay=String(Boolean(overlay));
  scene.hidden=screen!=='face'&&screen!=='street';
  scene.inert=Boolean(overlay);
  const prior = chrome.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
  const restore = prior?.closest<HTMLElement>('[id]')?.id;
  const content=tree();
  const issues=validateLayoutNode(content);
  if(issues.length)throw new Error(JSON.stringify(issues));
  ui.update(content);
  if(overlay){
    chrome.setAttribute('role','dialog');
    chrome.setAttribute('aria-modal','true');
    chrome.setAttribute('aria-labelledby',overlay==='menu'?'menu-title':'settings-title');
  }else{
    for(const name of ['role','aria-modal','aria-labelledby'])chrome.removeAttribute(name);
  }
  chrome.querySelector('#gain input')?.setAttribute('aria-label','音效音量');
  const target = focus ?? (prior && !prior.isConnected ? restore : undefined);
  if(target==='preview'){preview.focus();return;}
  const control=target && document.getElementById(target);
  if(control) (control.querySelector<HTMLElement>('input') ?? control).focus({preventScroll:true});
}
function resetCurtain(){
  streetAttempt?.abort();
  streetAttempt=undefined;
  curtain.getAnimations().forEach(animation=>animation.cancel());
  curtain.hidden=true;
  delete curtain.dataset.state;
  entry.inert=false;
}
async function fadeCover(from:number,to:number,ms:number){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const animation=curtain.animate([{opacity:from},{opacity:to}],{duration:ms,easing:'ease-in-out',fill:'both'});
  await animation.finished.catch(()=>{});
}
async function enterStreet(previous:boolean){
  resetCurtain();
  const attempt=new AbortController();
  streetAttempt=attempt;
  const token=String(++loadId);
  entry.inert=true;
  curtain.hidden=false;
  curtain.dataset.state=previous?'covering':'loading';
  loading.hidden=false;
  recovery.hidden=true;
  if(previous)await fadeCover(0,1,240);
  if(attempt.signal.aborted)return;
  curtain.dataset.state='loading';
  status='';
  redraw();
  const result=new Promise<boolean>(resolve=>{
    const timeout=window.setTimeout(()=>resolve(false),30000);
    attempt.signal.addEventListener('abort',()=>{clearTimeout(timeout);resolve(false);},{once:true});
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin||event.source!==preview.contentWindow||event.data?.kind!=='game628-street-frame'||
         event.data.attempt!==token)return;
      if(event.data.status!=='ready'&&event.data.status!=='failed')return;
      clearTimeout(timeout);
      resolve(event.data.status==='ready' && !!runtime());
    },{signal:attempt.signal});
  });
  const streetUrl=new URL('/prototype',location.origin);
  streetUrl.searchParams.set('scene','reference-walk');
  streetUrl.searchParams.set('entryAttempt',token);
  streetUrl.searchParams.set(faceParameter,chosen);
  if(params.get('avatar-probe')==='1')streetUrl.searchParams.set('avatar-probe','1');
  preview.src=streetUrl.href;
  const frameReady=await result;
  if(attempt.signal.aborted)return;
  attempt.abort();
  if(!frameReady){
    preview.src='about:blank';
    curtain.dataset.state='failed';
    loading.hidden=true;
    recovery.hidden=false;
    retry.focus();
    return;
  }
  input.enqueueAction('entry.street-ready');
  curtain.dataset.state='revealing';
  loading.hidden=true;
  await fadeCover(1,0,500);
  if(streetAttempt!==attempt)return;
  resetCurtain();
  preview.focus();
}
retry.onclick=()=>void enterStreet(false);
exit.onclick=()=>input.enqueueAction('cancel');

function mountSurface(screen:Screen){
  if(screen==='street'){
    if(!chosen){
      console.warn('[entry:reject] No valid appearance at confirmation');
      input.enqueueAction('cancel');
      return;
    }
    void enterStreet(true);
    return;
  }
  resetCurtain();
  status='';
  const token=++loadId;
  if(screen==='home'){
    chosen='';
    preview.removeAttribute('src');
    redraw(view.focus);
    return;
  }
  status='正在准备捏脸…';
  const faceUrl=new URL('/appearance-preview/',location.origin);
  faceUrl.searchParams.set('scene','avatar-studio');
  preview.src=faceUrl.href;
  redraw(view.focus);
  const start=performance.now();
  const check=()=>{
    if(token!==loadId)return;
    if(preview.contentWindow?.location.search===faceUrl.search&&currentAvatar()){
      status='';
      input.enqueueAction('entry.face-ready');
    }else if(performance.now()-start>18000){
      status='场景加载失败。请返回标题重试。';redraw();
    }else window.setTimeout(check,100);
  };
  check();
}
function key(event:KeyboardEvent){
  if(event.defaultPrevented || event.isComposing)return;
  if(streetAttempt){
    if(event.key==='Escape'&&!event.repeat){event.preventDefault();input.enqueueAction('cancel');}
    return;
  }
  if(event.key==='Tab'&&view.overlay){
    const stops=Array.from(chrome.querySelectorAll<HTMLElement>('button:not(:disabled),input'));
    const first=stops[0],last=stops.at(-1);
    const active=document.activeElement;
    if(first&&last&&(!chrome.contains(active)||active===(event.shiftKey?first:last))){
      event.preventDefault();
      (event.shiftKey?last:first).focus();
    }
  }
  if(event.key==='Escape'&&!event.repeat&&view.screen!=='home'){
    event.preventDefault();
    input.enqueueAction(event.key);
  }
}
function menuPad(action:string) {
  if(action==='back'){
    if(streetAttempt)input.enqueueAction('cancel');
    else if(view.screen!=='home')input.enqueueAction('Escape');
    return;
  }
  if(view.screen==='street'&&!view.overlay&&!streetAttempt)return;
  const editorRoot=view.screen==='face'&&source.flag?.('face-ready')
    ? preview.contentDocument?.getElementById('root') : undefined;
  const region=streetAttempt?recovery:editorRoot??chrome;
  const controls=Array.from(region.querySelectorAll<HTMLElement>('button:not(:disabled),input'))
    .filter(control=>control.getClientRects().length>0);
  if(!controls.length)return;
  const current=controls.indexOf(region.ownerDocument.activeElement as HTMLElement);
  if(action==='activate'){
    const target=controls[Math.max(0,current)]!;
    if(target instanceof HTMLButtonElement || target.tagName==='BUTTON')target.click();
    else target.focus();
    return;
  }
  const next=action==='next'?current+1:current<0?controls.length-1:current-1;
  controls[(next+controls.length)%controls.length]?.focus();
}
preview.addEventListener('load',()=>{
  if(preview.hasAttribute('src'))preview.contentDocument?.addEventListener('keydown',key,true);
});
async function chime(){
  try{
    sound??=new AudioContext();await sound.resume();
    const tone=sound.createOscillator(), gain=sound.createGain(), now=sound.currentTime;
    tone.type='sine';tone.frequency.setValueAtTime(523,now);
    gain.gain.setValueAtTime(volume/100*.13,now);gain.gain.linearRampToValueAtTime(0,now+.28);
    tone.connect(gain);gain.connect(sound.destination);tone.start(now);tone.stop(now+.3);
  }catch(error){console.warn('[628-ui] audio unavailable',error);}
}
const media:Record<string,(arg?:string)=>void>={
  gain:arg=>{
    const next=Number(arg);
    if(!Number.isFinite(next)||next<0||next>100||next===volume)return;
    volume=next;
    // Let the existing LayoutNode patch update the readout, then restore keyboard focus.
    chrome.querySelector<HTMLInputElement>('#gain input')?.blur();
    redraw('gain');
  },
  sound:()=>void chime(),
};
const ui=mountUI(chrome,tree(),media,theme,{enqueueAction(name,value){
  if(name==='confirm'){
    const candidate=currentAvatar();
    if(!candidate){
      status='新造型正在加载，请预览完整后再确认。';
      redraw();
      return;
    }
    chosen=encodeAvatar(candidate);
    saveAvatar(candidate);
  }
  input.enqueueAction(name,value);
}});
redraw();
let lastReadyFlags='';
let padTick=0;
engine.subscribe(()=>{
  for(const command of pad.commandsForTick(++padTick))for(const action of command.actions??[]){
    if(action.key)menuPad(action.key);
  }
  const next=flowState();
  const readyFlags=`${source.flag?.('face-ready')}/${source.flag?.('street-ready')}`;
  if(current===next){
    if(readyFlags!==lastReadyFlags){
      lastReadyFlags=readyFlags;
      redraw();
      if(view.screen==='face'&&source.flag?.('face-ready')&&document.activeElement!==preview){
        preview.contentDocument?.querySelector<HTMLElement>('#avatar-framing')?.focus();
      }
    }
    return;
  }
  lastReadyFlags=readyFlags;
  const previous=view;
  current=next;
  view=data.views[next]!;
  console.info('[entry:transition]',previous.screen,previous.overlay??'',view.screen,view.overlay??'');
  if(previous.screen!==view.screen)mountSurface(view.screen);
  else redraw(previous.overlay==='settings'&&view.overlay==='menu'?'menu-settings':view.focus);
});
engine.start();
document.addEventListener('keydown',key,true);
window.addEventListener('pagehide',()=>{pad.dispose();engine.stop();});

}

void run().catch(error=>console.error('[entry:load]',error));
