import type {IWorld} from '../../src/engine/core/types.js';
import type {Mesh3D,Transform3D} from '../../src/engine/protocol/components/render.js';
import type {BugView} from './bugs-contract.js';
import {bugMotionSample,type BugMotionOptions} from './net-motion.js';
import motion from './motion/net-motion-v2.json';
import gardenAnchors from './art/anchors.json';
const beetleYaw=Math.atan2(gardenAnchors.beetleNormal.x,gardenAnchors.beetleNormal.z);

type Entities=Record<string,Record<string,unknown>>;
type Point=[number,number,number];
const body=(shape:Mesh3D['shape'],size:Point,color:number,at:Point,extra:Partial<Transform3D>={})=>({
 Transform3D:{x:at[0],y:at[1],z:at[2],...extra},
 Mesh3D:{shape,width:size[0],height:size[1],depth:size[2],frontTint:color},
 Material3D:{preset:'wood',color,roughness:.78,shading:'toon',toonSteps:4},
});
const parts=(id:string)=>id==='flower-butterfly'
 ?['body','head','antenna-left','antenna-right',...[-1,1].flatMap(s=>[`wing-${s}`,`lower-${s}`,`spot-${s}`])]
 :['body','head','seam','horn',...[-1,1].flatMap(s=>[0,1,2].map(i=>`leg-${s}-${i}`))];
const key=(id:string,part:string)=>`bug-${id}-${part}`;

/** Only creatures, flowers on the host's new planter, and transient native feedback. No park replacement. */
export function bugSceneEntities():Entities{
 const out:Entities={};
 for(let i=0;i<4;i++)out[`bug-result-pollen-${i}`]={...body('sphere',[.036,.036,.036],[0xe4c978,0xead9a3][i%2]!,[0,0,0]),Visibility:{visible:false,active:true}};
 out['bug-result-empty-arc']={Transform3D:{x:0,y:0,z:0},Line3D:{points:[[0,0,0],[.01,0,0]],width:.014,color:0xc6bda5,opacity:0},Visibility:{visible:false,active:true}};
 for(let i=0;i<4;i++){
  const x=303+(i%2-.5)*.24,z=21.55+(Math.floor(i/2)-.5)*.22;
  out[`bug-flower-stem-${i}`]=body('cylinder',[.012,.17,.012],0x566c36,[x,.98,z]);
  for(let p=0;p<4;p++)out[`bug-flower-petal-${i}-${p}`]=body('sphere',[.074,.074,.074],i%2?0xe6c57c:0xd99c98,
   [x+Math.cos(p*Math.PI/2)*.041,1.06,z+Math.sin(p*Math.PI/2)*.041],{scaleY:.36});
  out[`bug-flower-heart-${i}`]=body('sphere',[.036,.036,.036],0xcda04f,[x,1.071,z],{scaleY:.6});
 }
 for(const id of['flower-butterfly','trunk-beetle']){
  const butterfly=id==='flower-butterfly';
  out[key(id,'body')]=body('sphere',[butterfly?.047:.135,.1,.08],butterfly?0x433e35:0x45523c,[0,0,0],{scaleY:butterfly?2.7:1.28,scaleZ:butterfly?.8:.48});
  out[key(id,'head')]=body('sphere',[butterfly?.048:.07,.07,.07],0x34382d,[0,butterfly?.105:.112,.015]);
  if(butterfly){
   for(const side of[-1,1]){
    out[key(id,`wing-${side}`)]=body('sphere',[.28,.28,.28],0xe7bd62,[side*.13,.04,0],{scaleY:.8,scaleZ:.065,rotZ:side*-.22});
    out[key(id,`lower-${side}`)]=body('sphere',[.20,.2,.2],0xcb895c,[side*.10,-.07,0],{scaleY:.85,scaleZ:.07,rotZ:side*.36});
    out[key(id,`spot-${side}`)]=body('sphere',[.082,.082,.082],0x67513e,[side*.175,.06,.012],{scaleY:1.2,scaleZ:.06});
    out[key(id,side<0?'antenna-left':'antenna-right')]=body('cylinder',[.008,.10,.008],0x443a2b,[side*.021,.158,0],{rotZ:-side*.35});
   }
  }else{
   out[key(id,'seam')]=body('box',[.007,.16,.009],0xa88f5e,[0,-.006,.038]);
   out[key(id,'horn')]=body('cone',[.033,.095,.033],0x353c2e,[0,.169,.027],{rotX:.28});
   for(const side of[-1,1])for(let i=0;i<3;i++)out[key(id,`leg-${side}-${i}`)]=body('box',[.095,.012,.013],0x343c2d,[side*.086,.064-i*.057,.006],{rotZ:side*(.45-i*.4)});
  }
  out[`bug-${id}-root`]={Transform3D:{x:0,y:0,z:0},Pivot3D:{children:parts(id).map(p=>key(id,p))}};
  out[`bug-${id}-alert`]=body('cone',[.055,.13,.055],0xe3a046,[0,0,0],{rotZ:Math.PI});
  out[`bug-${id}-glow`]={Transform3D:{x:0,y:0,z:0},Glow3D:{color:0xeeb454,scale:.34,opacity:0}};
 }
 return out;
}

function netMouthWorld(view:Pick<BugView,'tick'|'swing'|'equipped'|'player'>,options:BugMotionOptions):Point{
 const sample=bugMotionSample(view,options),trajectories=motion.trajectories as Record<string,{mouthM:number[]}[]>;
 const path=trajectories[sample.clip]??trajectories['net-ready'],mouth=path[Math.min(path.length-1,sample.tick)]!.mouthM,p=view.player;
 return[p.x+p.fz*mouth[0]!+p.fx*mouth[2]!,p.y+mouth[1]!,p.z-p.fx*mouth[0]!+p.fz*mouth[2]!];
}
export function bugResultFx(view:BugView,options:BugMotionOptions){
 const age=view.swing.tick-view.swing.impactTick,outcome=view.swing.outcome;
 return{visible:age>=0&&age<18&&outcome!=='pending',outcome,age,center:netMouthWorld(view,options)};
}

export function bugVisualPose(view:BugView,bug:BugView['bugs'][number],options:BugMotionOptions){
 let x=bug.x,y=bug.y,z=bug.z,scale=1;
 const fleeing=bug.phase==='flee',age=bug.phaseTick;
 const storedInThisSwing=bug.phase==='stored'&&view.swing.outcome==='caught'&&view.swing.speciesId===bug.id
  &&view.swing.tick>=view.swing.impactTick&&view.swing.tick<=view.swing.duration;
 const inNet=storedInThisSwing||(bug.phase==='held'&&view.held?.speciesId===bug.id);
 // A short projection finishes and becomes invisible; never leave a terminal dot at the spawn point.
 const visible=['fly','perch','still','alert'].includes(bug.phase)||(fleeing&&bug.progress<1)||inNet;
 // DTO already contains the authoritative fly-away/climb position. phaseTick is elapsed, not an epoch.
 // Stored is only a temporary echo of the current recovery animation, never another inventory item.
 if(inNet){
  [x,y,z]=netMouthWorld(view,options);y-=.08;scale=.52;
 }
 return{x,y,z,scale,visible,alert:bug.phase==='alert',rotY:bug.species==='beetle'?beetleYaw:0,age};
}

/** Presentation-only entities/animation. D1 clock and authoritative player/bug data are never written. */
export function syncBugPresentation(world:IWorld,view:BugView,options:BugMotionOptions):void{
 for(const bug of view.bugs){
  const pose=bugVisualPose(view,bug,options),id=bug.id,all=[`bug-${id}-root`,...parts(id).map(p=>key(id,p))];
  for(const entity of all)world.addComponent(entity,{type:'Visibility',visible:pose.visible,active:true});
  world.addComponent(`bug-${id}-root`,{type:'Transform3D',x:pose.x,y:pose.y,z:pose.z,rotY:pose.rotY,scale:pose.scale});
  for(const suffix of['alert','glow']){
   world.addComponent(`bug-${id}-${suffix}`,{type:'Visibility',visible:pose.alert,active:true});
   world.addComponent(`bug-${id}-${suffix}`,{type:'Transform3D',x:pose.x,y:pose.y+.33,z:pose.z,rotZ:Math.PI});
  }
  // Glow rendering does not consume Visibility: clear its own opacity on every non-alert frame.
  world.addComponent(`bug-${id}-glow`,{type:'Glow3D',color:0xeeb454,scale:.34,opacity:pose.alert?.2:0});
  world.addComponent(key(id,'head'),{type:'Transform3D',x:0,y:bug.species==='butterfly'?.105:.112+(pose.alert?.024:0),z:.015,rotX:pose.alert?-.4:0});
  if(bug.species==='butterfly'){
   const flying=bug.phase==='fly'||bug.phase==='flee'||pose.alert;
   const flap=(flying?.70:.12)*Math.sin(view.tick*(flying?.65:.13));
   for(const side of[-1,1]){
    for(const [name,baseX,baseY]of [[`wing-${side}`,.13,.04],[`lower-${side}`,.10,-.07],[`spot-${side}`,.175,.06]] as const){
     const fold=(flying?.30:1.03)+flap;
     world.addComponent(key(id,name),{type:'Transform3D',x:side*baseX*Math.cos(fold),y:baseY,z:Math.abs(baseX*Math.sin(fold)),
      scaleY:name.startsWith('wing')?.8:name.startsWith('spot')?1.2:.85,scaleZ:name.startsWith('spot')?.06:.07,rotY:-side*fold,rotZ:side*-.22});
    }
   }
  }else{
   for(const side of[-1,1])for(let i=0;i<3;i++)world.addComponent(key(id,`leg-${side}-${i}`),{type:'Transform3D',x:side*.086,y:.064-i*.057,z:.006,rotZ:side*(.45-i*.4)+(bug.phase==='flee'?.3*Math.sin(view.tick*.5+i):0)});
  }
 }
 const fx=bugResultFx(view,options),p=Math.max(0,Math.min(1,fx.age/18));
 for(let i=0;i<4;i++){
  const id=`bug-result-pollen-${i}`,a=i*Math.PI/2+.4,r=.025+p*.20;
  world.addComponent(id,{type:'Visibility',visible:fx.visible&&fx.outcome==='caught',active:true});
  world.addComponent(id,{type:'Transform3D',x:fx.center[0]+Math.cos(a)*r,y:fx.center[1]+.035+Math.sin(p*Math.PI)*.15+i*.013,z:fx.center[2]+Math.sin(a)*r,scale:1-p*.8});
 }
 const arcVisible=fx.visible&&fx.outcome==='empty';
 world.addComponent('bug-result-empty-arc',{type:'Visibility',visible:arcVisible,active:true});
 world.addComponent('bug-result-empty-arc',{type:'Line3D',points:Array.from({length:9},(_,i)=>{
  const a=-.9+i*.225,r=.20+p*.10;return[fx.center[0]+Math.sin(a)*r,fx.center[1]+.025,fx.center[2]+Math.cos(a)*r] as Point;
 }),width:.014,color:0xc6bda5,opacity:arcVisible?.55*(1-p):0});
 // Legacy-only fallback; when D1 exists, it owns all character sampling without render-side clock writes.
 if(!world.getComponent(options.playerId,'AnimationDriver3D')){
  const sample=bugMotionSample(view,options);world.addComponent(options.playerId,{type:'AnimState3D',clip:sample.clip,loop:!['net-swing','net-recover','net-caught','net-empty'].includes(sample.clip),speed:1});
 }
}
