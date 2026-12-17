import {World} from '@engine/core/world.js';
import type {Component} from '@engine/core/types.js';
import type {Transform3D,Camera3D,Model3D} from '@engine/protocol/components.js';
import {ThreeRenderer} from '@renderer/three-renderer.js';
import {AssetManager,ModelAssetLoader,ImageAssetLoader,parseAssetIndex,registerAssetIndex,buildMaterialCatalog} from '@assets/index.js';
import {createRunLoop} from '@engine/host/run-loop.js';
import {mountUI,validateLayoutNode,type LayoutNode,type MountHandle} from '@ui/components/index.js';
import {buildStarterResult} from '@ui/starters/index.js';
import {clamp,clamp01} from '@engine/math/scalar.js';
import {FestivalTargetFx,type Profile} from './fx/festival-fx.js';
import {createTargetGame,TARGET_CONFIG,type TargetView,type Aim} from './game.js';
import {FESTIVAL_THEME} from './theme.js';
import rawIndex from './art/index.json';
import scene from './art/scene.json';
import cameraData from './art/camera.json';
import light from './art/light.json';

async function main(){
const BUILD='G628-FESTIVAL-TARGET-V1';
const field=document.getElementById('field')!,resultHost=document.getElementById('result')! as HTMLDialogElement;
const renderWorld=new World(),game=createTargetGame();
const index=parseAssetIndex(rawIndex),modelLoader=new ModelAssetLoader(),imageLoader=new ImageAssetLoader();
const assets=new AssetManager({load:d=>d.kind==='model'?modelLoader.load(d):imageLoader.load(d)});
registerAssetIndex(assets,index);
const add=(id:string,data:Record<string,unknown>)=>{renderWorld.createEntity(id);for(const[type,value]of Object.entries(data))renderWorld.addComponent(id,{...(value as object),type} as Component);};
for(const[id,data]of Object.entries({...scene.entities,...light.entities}))add(id,data);
const outer=renderWorld.getComponent<{type:'Mesh3D';width:number;depth:number}>('festival-outer-ground','Mesh3D')!;outer.width=200;outer.depth=200;
add('festival-camera',{Camera3D:cameraData.Camera3D});const camera=renderWorld.getComponent<Camera3D>('festival-camera','Camera3D')!;
add('festival-bow',{Transform3D:{x:TARGET_CONFIG.grip.x,y:TARGET_CONFIG.grip.y,z:0},Model3D:{modelKey:'festival/bow'}});
for(const t of TARGET_CONFIG.targets)add('target-visual-'+t.id,{Transform3D:{x:t.originX,y:t.stageTop,z:0,rotY:-Math.PI/2},Model3D:{modelKey:'festival/target'}});
// Only the explicitly configured physical screen is displayed here; all other background is off-plane.
const screen=TARGET_CONFIG.obstacles.find(o=>o.kind==='screen')!;
for(let i=0;i<3;i++)add('screen-plank-'+i,{Transform3D:{x:screen.x,y:screen.y,z:(i-1)*.337},Mesh3D:{shape:'box',width:screen.width,height:screen.height,depth:.322,frontTint:0xffffff},Material3D:{preset:'wood',materialRef:'festival/mat/wood',surface:{pattern:'scratches',tiles:8,normal:.16,rough:.1,scale:.06}}});
for(const y of [.13,screen.height-.13])add('screen-rail-'+y,{Transform3D:{x:screen.x,y,z:0},Mesh3D:{shape:'box',width:screen.width,height:.075,depth:1.0,frontTint:0xffffff},Material3D:{preset:'wood',materialRef:'festival/mat/wood'}});
let profile:Profile=['off','low','full'].includes(new URLSearchParams(location.search).get('fx')??'')?new URLSearchParams(location.search).get('fx') as Profile:'full';
let fx=new FestivalTargetFx(renderWorld,profile);
const renderer=new ThreeRenderer({width:1200,height:640,assets,materials:buildMaterialCatalog(index),dprCap:1,shadowMapSize:profile==='low'?512:1024,background:0xe9dfc7});
let refresh=()=>{};let compact=field.clientWidth<1100;
let wasDrawing=false;
let drawing=false,pointer:number|undefined,down={x:0,y:0},latestAim:Aim={...TARGET_CONFIG.defaultAim},lastSeq=0,lastRound=1;
let keyCharging=false,keyCharge=0,lastView=game.read(),lastUi='',disposed=false,feedback='五发一局，试着越过矮木屏，把棉头箭投向草靶。';
const inputs:unknown[]=[],fxEvents:unknown[]=[];let pointerKind='none';
function note(data:unknown){inputs.push(data);if(inputs.length>120)inputs.shift();}
function quat(d:{x:number;y:number}):readonly[number,number,number,number]{const a=Math.atan2(d.y,d.x)/2,s=Math.sin(a)*Math.SQRT1_2,c=Math.cos(a)*Math.SQRT1_2;return[-s,c,s,c];}
function mapped(tip:{x:number;y:number},d:{x:number;y:number}):Transform3D{return{type:'Transform3D',x:tip.x-.36*d.x,y:tip.y-.36*d.y,z:0,quat:quat(d)};}
function setArrow(id:string,tip:{x:number;y:number},direction:{x:number;y:number}){
 if(!renderWorld.hasComponent(id,'Model3D'))add(id,{Model3D:{modelKey:'festival/arrow'},Transform3D:mapped(tip,direction)});
 else Object.assign(renderWorld.getComponent<Transform3D>(id,'Transform3D')!,mapped(tip,direction));
}
function aim(value:Aim){latestAim={power:clamp01(value.power),angle:clamp(value.angle,15,65)};game.action('aim',latestAim);}
function release(){if(game.read().phase!=='ready')return;game.action('release',latestAim);note({kind:'release-input',input:pointerKind,...latestAim,tick:game.read().tick});}
function cancel(){drawing=false;keyCharging=false;pointer=undefined;field.dataset.drawing='false';fx.clear();}
function restart(){cancel();fx.clear();game.action('restart');note({kind:'restart-input',tick:game.read().tick});}
function project(s:TargetView){
 const now=s.tick/game.engine.tickRate*1000;
 if(s.round!==lastRound){latestAim={power:s.power,angle:s.angle};for(const id of renderWorld.getAllEntities())if(id.startsWith('arrow-visual-'))renderWorld.destroyEntity(id);lastRound=s.round;feedback='新一局开始，调整拉力和角度再试试。';}
 const bow=renderWorld.getComponent<Transform3D>('festival-bow','Transform3D')!;Object.assign(bow,{x:TARGET_CONFIG.grip.x,y:TARGET_CONFIG.grip.y,z:0,quat:quat(s.aimDirection)});
 for(const shot of s.shots)setArrow('arrow-visual-'+shot.shotId,shot.position,shot.direction);
 if(s.activeArrow)setArrow('arrow-visual-'+s.activeArrow.shotId,s.activeArrow.tip,s.activeArrow.direction);
 // Ready arrow's actual leading tip stays on the authored emit point; pull is a festive visual cue.
 if(s.phase==='ready')setArrow('arrow-ready',s.launchPoint,s.aimDirection);else renderWorld.destroyEntity('arrow-ready');
 for(const event of s.events){if(event.seq<=lastSeq)continue;lastSeq=event.seq;const at=event.tick/game.engine.tickRate*1000;
  if(event.kind==='release'){fx.event({kind:'release',visualId:'arrow-visual-'+event.shotId},at);feedback='棉头箭飞行中';}
  if(event.kind==='targetHit'){
   const pose=renderWorld.getComponent<Transform3D>('target-visual-'+event.targetId,'Transform3D')!;
   fx.event({kind:'targetHit',visualPose:pose,point:[event.position!.x,event.position!.y,0]},at);feedback=(event.targetId==='far'?'远台':'近台')+'命中 +'+event.score+'分';
  }
  if(event.kind==='miss'){fx.event({kind:'miss',point:[event.position!.x,event.position!.y,0]},at);feedback=event.reason==='screen'?'被矮木屏挡住了':event.reason==='ground'?'落在地上了':event.reason==='stage'?'碰到木台了':'这次没有计分';}
  if(event.kind==='restart')fx.clear();
  if(['release','targetHit','miss'].includes(event.kind)){fxEvents.push({seq:event.seq,kind:event.kind,shotId:event.shotId,profile,tick:event.tick});if(fxEvents.length>60)fxEvents.shift();}
 }
 if((drawing||keyCharging)&&s.phase==='ready'){
  const d=s.aimDirection,up={x:-d.y,y:d.x},g=TARGET_CONFIG.grip;
  const point=(height:number,forward:number):readonly[number,number,number]=>[g.x+up.x*height+d.x*forward,g.y+up.y*height+d.y*forward,0];
  if(!wasDrawing){fxEvents.push({kind:'draw',profile,tick:s.tick});wasDrawing=true;}
  fx.event({kind:'draw',ends:[point(.48,-.15),point(-.48,-.15)],centre:point(0,-.15-.28*s.power)},now);
 }
 if(!drawing&&!keyCharging)wasDrawing=false;
 fx.update(now);
 field.dataset.ready=String(s.phase==='ready');
 renderer.sync(renderWorld.readView());lastView=s;
}
function uiHeader(s:TargetView):LayoutNode{return{id:'festival-header',type:'Panel',props:{},layout:{direction:field.clientWidth<650?'column':'row',align:field.clientWidth<650?'stretch':'center',gap:14,padding:14},children:[
 {id:'festival-title',type:'Label',props:{text:'梧桐镇 · 节庆草靶',font:'serif',size:'xl',bold:true}},
 {id:'festival-score',type:'Label',props:{text:'得分 '+s.score,format:undefined,size:'lg',bold:true,color:'gold'}},
 {id:'festival-shots',type:'Badge',props:{text:'剩余 '+(5-s.shotsUsed)+' / 5 发',tone:'accent'}},
 {id:'festival-fx',type:'Segmented',props:{value:profile,action:'fx',options:[{value:'off',label:'特效关'},{value:'full',label:'标准'},{value:'low',label:'低档'}]}}
]};}
function uiBottom(s:TargetView):LayoutNode{return{id:'festival-controls',type:'Panel',props:{},layout:{direction:'column',gap:9,padding:14},children:[
 {id:'festival-instructions',type:'Label',props:{text:'在场景中向左下拉，松手投出 · 拉得越长飞得越远；也可调节下方后点「投出」',size:'md'}},
 {id:'festival-row',type:'Panel',props:{bare:true},layout:{direction:compact?'column':'row',align:compact?'stretch':'center',gap:14},children:[
 {id:'festival-power',type:'Panel',props:{bare:true},layout:{direction:'column',gap:5,width:230},children:[{id:'festival-power-value',type:'ProgressBar',props:{label:'拉力 '+Math.round(s.power*100)+'%',value:s.power,max:1,tone:'accent'}},{id:'festival-power-buttons',type:'Panel',props:{bare:true},layout:{direction:'row',gap:8},children:[{id:'festival-power-down',type:'Button',props:{label:'减小拉力',action:'power-down',disabled:s.phase!=='ready'},layout:{width:106,height:44}},{id:'festival-power-up',type:'Button',props:{label:'增加拉力',action:'power-up',disabled:s.phase!=='ready'},layout:{width:106,height:44}}]}]},
 {id:'festival-angle',type:'Panel',props:{bare:true},layout:{direction:'column',gap:5,width:230},children:[{id:'festival-angle-value',type:'Label',props:{text:'抬高 '+s.angle+'°',size:'sm',color:'sub'}},{id:'festival-angle-buttons',type:'Panel',props:{bare:true},layout:{direction:'row',gap:8},children:[{id:'festival-angle-down',type:'Button',props:{label:'降低角度',action:'angle-down',disabled:s.phase!=='ready'},layout:{width:106,height:44}},{id:'festival-angle-up',type:'Button',props:{label:'抬高角度',action:'angle-up',disabled:s.phase!=='ready'},layout:{width:106,height:44}}]}]},
 {id:'festival-release',type:'Button',props:{label:s.phase==='flying'?'飞行中':s.phase==='cooldown'?'稍等收尾':s.phase==='result'?'本局完成':'投出',kind:'hero',action:'release',disabled:s.phase!=='ready'},layout:{width:130,height:48,fx:[{kind:'sheen-hover'}],press3d:true}},
 {id:'festival-feedback',type:'Label',props:{text:feedback,size:'md',bold:true,color:'text'}},
 ]},
 {id:'festival-help',type:'Label',props:{text:'近台 5–30 分 · 远台 10–50 分 · ↑↓调角度，按住空格蓄力、松开投出',size:'sm',color:'sub'}}
]};}
const actionSink={enqueueAction(name:string,payload?:{arg?:string}){
 if(name==='power-down'||name==='power-up')aim({...latestAim,power:latestAim.power+(name==='power-up'?.05:-.05)});
 if(name==='angle-down'||name==='angle-up')aim({...latestAim,angle:latestAim.angle+(name==='angle-up'?5:-5)});
 if(name==='release'){pointerKind='button';field.scrollIntoView({block:'center'});release();}
 if(name==='restart')restart();
 if(name==='fx'&&['off','full','low'].includes(payload?.arg??'')){fx.clear();profile=payload!.arg as Profile;fx=new FestivalTargetFx(renderWorld,profile);renderer.setShadowMapSize(profile==='low'?512:1024);lastUi='';paint(game.read());}
}};
let top:MountHandle,bottom:MountHandle,result:MountHandle|undefined;const issues:unknown[]=[];
function paint(s:TargetView){const a=uiHeader(s),b=uiBottom(s);issues.length=0;issues.push(...validateLayoutNode(a),...validateLayoutNode(b));if(top)top.update(a,FESTIVAL_THEME);else top=mountUI(document.getElementById('top')!,a,{},FESTIVAL_THEME,actionSink);if(bottom)bottom.update(b,FESTIVAL_THEME);else bottom=mountUI(document.getElementById('bottom')!,b,{},FESTIVAL_THEME,actionSink);}
let resultWidth=0;
function resultTree(s:TargetView){
 const tree=buildStarterResult({title:'节庆挑战完成',score:s.score,stars:s.score>=150?3:s.score>=90?2:s.score>0?1:0,retryAction:'restart'});
 tree.props={...tree.props,bg:{custom:'linear-gradient(rgba(32,28,18,.88),rgba(32,28,18,.88))'}};
 tree.layout={...tree.layout,padding:12};const card=tree.children!.find(n=>n.id==='starter-res-card')!;card.layout={...card.layout,width:Math.min(420,innerWidth-24),padding:18};const title=card.children!.find(n=>n.id==='starter-res-title')!;title.props={...title.props,size:'xl'};issues.push(...validateLayoutNode(tree));return tree;
}
function openResult(s:TargetView){
 const tree=resultTree(s);resultWidth=innerWidth;
 resultHost.hidden=false;resultHost.setAttribute('aria-label','节庆挑战结果');resultHost.showModal();
 result=mountUI(resultHost,tree,{},FESTIVAL_THEME,actionSink);

 queueMicrotask(()=>document.getElementById('starter-res-retry')?.focus());
}
function closeResult(){result?.();result=undefined;if(resultHost.open)resultHost.close();resultHost.hidden=true;if(!disposed)field.focus({preventScroll:true});}
function resize(){const r=field.getBoundingClientRect();camera.orthoSize=Math.max(2.9,5.6/(r.width/r.height));renderer.resize(r.width,r.height);compact=r.width<1100;refresh();}
const onDown=(e:PointerEvent)=>{if(e.button!==0||!e.isPrimary||pointer!==undefined||game.read().phase!=='ready'||(e.target as Element).closest('#result'))return;pointer=e.pointerId;drawing=true;aim({...latestAim,power:0});pointerKind=e.pointerType;down={x:e.clientX,y:e.clientY};field.focus();field.setPointerCapture(e.pointerId);field.dataset.drawing='true';note({kind:'pointerdown',pointerType:e.pointerType,x:e.clientX,y:e.clientY,tick:game.read().tick});};
const onMove=(e:PointerEvent)=>{if(e.pointerId!==pointer||!drawing)return;const dx=down.x-e.clientX,dy=e.clientY-down.y,length=Math.sqrt(dx*dx+dy*dy);if(length<5)return;aim({power:length/Math.min(190,field.clientWidth*.33),angle:Math.atan2(dy,Math.max(dx,1))*180/Math.PI});};
const onUp=(e:PointerEvent)=>{if(e.pointerId!==pointer)return;if(Math.abs(e.clientX-down.x)+Math.abs(e.clientY-down.y)<5){cancel();if(field.hasPointerCapture(e.pointerId))field.releasePointerCapture(e.pointerId);return;}onMove(e);pointer=undefined;drawing=false;field.dataset.drawing='false';release();if(field.hasPointerCapture(e.pointerId))field.releasePointerCapture(e.pointerId);};
const onCancel=()=>cancel();
const onKey=(e:KeyboardEvent)=>{if((e.target as Element)?.closest('button,input,select,textarea')||game.read().phase==='result')return;if(e.code==='Escape'){cancel();return;}if(e.code==='ArrowUp'||e.code==='ArrowDown'){e.preventDefault();aim({...latestAim,angle:latestAim.angle+(e.code==='ArrowUp'?5:-5)});}if(e.code==='Space'){e.preventDefault();if(!e.repeat&&game.read().phase==='ready'){keyCharging=true;keyCharge=performance.now();pointerKind='keyboard';}}};
const onKeyUp=(e:KeyboardEvent)=>{if(e.code==='Space'&&keyCharging){e.preventDefault();keyCharging=false;release();}};
field.addEventListener('pointerdown',onDown);field.addEventListener('pointermove',onMove);field.addEventListener('pointerup',onUp);field.addEventListener('pointercancel',onCancel);field.addEventListener('lostpointercapture',()=>{if(pointer!==undefined)cancel();});field.addEventListener('keydown',onKey);field.addEventListener('keyup',onKeyUp);window.addEventListener('blur',onCancel);
resultHost.addEventListener('cancel',e=>{e.preventDefault();restart();});
const observer=new ResizeObserver(resize);observer.observe(field);
await Promise.all(index.assets.filter(a=>a.status==='filled'&&(a.type==='mesh'||a.type==='texture')).map(a=>assets.load(a.id)));
renderer.init(field);resize();
game.engine.attachService({sync(){if(keyCharging&&game.read().phase==='ready')aim({...latestAim,power:(performance.now()-keyCharge)/1100});project(game.read());}});
const loop=createRunLoop({create:()=>game,engineOf:g=>g.engine,read:g=>g.read(),sig:s=>JSON.stringify([s.phase,s.score,s.shotsUsed,s.power,s.angle,profile,feedback]),paint,over:s=>s.phase==='result',freezeOnOver:false,overlay:{open:openResult,close:closeResult,update:s=>{if(result&&resultWidth!==innerWidth){resultWidth=innerWidth;result.update(resultTree(s),FESTIVAL_THEME);}}}});refresh=()=>{loop.invalidate();loop.refresh();};loop.start();
Object.assign(window,{festivalTargetEvidence:Object.freeze({build:BUILD,read:()=>game.read(),inspect:()=>({profile,stats:renderer.readStats(),fxCounts:{line:renderWorld.query('Line3D').length,trail:renderWorld.query('Trail3D').length,burst:renderWorld.query('Vfx3D').length},arrowPoses:renderWorld.query('Model3D').filter(([id])=>id.startsWith('arrow-')).map(([id])=>({id,pose:{...renderWorld.getComponent<Transform3D>(id,'Transform3D')!}})),input:structuredClone(inputs),fxEvents:structuredClone(fxEvents),uiIssues:[...issues],camera:{...camera},entities:renderWorld.getAllEntities().length,modelKeys:[...new Set([...renderWorld.query('Model3D')].map(([id])=>renderWorld.getComponent<Model3D>(id,'Model3D')!.modelKey))]}),grip:()=>({pose:{...renderWorld.getComponent<Transform3D>('festival-bow','Transform3D')!},launch:game.read().launchPoint})})});
window.addEventListener('pagehide',()=>{if(disposed)return;disposed=true;loop.stop();game.dispose();observer.disconnect();fx.clear();renderer.destroy();top?.();bottom?.();closeResult();},{once:true});

}
void main().catch(error=>{console.error(error);mountUI(document.getElementById('top')!,{id:'festival-load-error',type:'Label',props:{text:'场景加载失败，请刷新重试。',color:'danger'}},{},FESTIVAL_THEME);});
