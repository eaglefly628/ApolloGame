import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {solveTwoBone} from './apollo-two-bone.mjs';
import {initial,boarding,exit,durations} from './route.mjs';
import {bindArmClearance} from './arm-clearance.mjs';
import {makePassengers,animatePassengers} from './passengers.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const yaw=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const pos=o=>o.getWorldPosition(new T.Vector3());
const rot=o=>o.getWorldQuaternion(new T.Quaternion());
const up=new T.Vector3(0,1,0);
const makeBox=(x,y,z,w,h,d,color)=>{
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.88}));
  o.position.set(x,y,z);return o;
};
const loader=new GLTFLoader();
const names=['town-bus','traveler','stand-to-sit-123430901','sit-to-stand-123390901','ascending-stairs-123470901','descending-stairs-123460901'];
const [bus,avatar,...library]=await Promise.all(names.map(n=>loader.loadAsync(import.meta.env.BASE_URL+'art/'+n+'.glb')));
const scene=new T.Scene();
scene.background=new T.Color(0xd5e4df);
scene.add(new T.HemisphereLight(0xfff9e8,0x91a69e,2.1));
const sun=new T.DirectionalLight(0xfff3dc,2.35);
sun.position.set(4,9,5);scene.add(sun);
scene.add(makeBox(-5.775,-.10,0,14.45,.2,50,0x899b9d));
scene.add(makeBox(7.45,-.075,0,12,.15,50,0xe9d8ad));
for(let i=-22;i<25;i+=2)scene.add(makeBox(1.48,.003,i,.035,.006,1.2,0xf4ecca));
const vehicle=new T.Group();
scene.add(vehicle);vehicle.add(bus.scene,avatar.scene);
const camera=new T.PerspectiveCamera(46,1,.033,80);
const stage=document.querySelector('#stage');
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.07;
stage.appendChild(renderer.domElement);

function player(loaded,name){
  const mixer=new T.AnimationMixer(loaded.scene);
  const clip=name?loaded.animations.find(c=>c.name===name):loaded.animations[0];
  const action=mixer.clipAction(clip);
  action.play();
  return {mixer,action,clip,model:loaded.scene};
}
const idle=player(avatar,'idle'),walk=idle.mixer.clipAction(avatar.animations.find(c=>c.name==='walk'));
const lib=library.map(g=>player(g));
const doorMixer=new T.AnimationMixer(bus.scene);
const door=Object.fromEntries(bus.animations.map(c=>[c.name,doorMixer.clipAction(c)]));
const model=avatar.scene;
idle.mixer.setTime(.2);model.updateMatrixWorld(true);
const byName=name=>model.getObjectByName(name);
function bindFeet(character,reuseSole=false){
  return ['Left','Right'].map((side,i)=>{
    const ankle=character.getObjectByName(side+'Foot');
    const chain=[ankle.parent.parent,ankle.parent,ankle];
    if(reuseSole)return {...foots[i],ankle,chain};
    const sole=character.getObjectByName(side+'-sole');
    const inverse=ankle.matrixWorld.clone().invert();
    const positions=sole.geometry.getAttribute('position');
    const points=Array.from({length:positions.count},(_,j)=>
      new T.Vector3().fromBufferAttribute(positions,j).applyMatrix4(sole.matrixWorld).applyMatrix4(inverse));
    return {ankle,chain,rotation:rot(ankle),points};
  });
}
const foots=bindFeet(model);
const clearArms=bindArmClearance(model);
const shirt=byName('shirt-body'), shirtWidth=shirt.scale.x;
const links=lib.map(({model:source,clip})=>clip.tracks.filter(x=>x.name.endsWith('.quaternion')).map(x=>{
  const name=x.name.split('.')[0];return [byName(name),source.getObjectByName(name)];
}).filter(([a,b])=>a&&b));
const hips=byName('Hips'), hipRest=hips.position.clone();
const seat=bus.scene.getObjectByName('seat_cushion008');
const axle=bus.scene.getObjectByName('axle001');
const proxyNames=['head','shirt-body','trouser-seat','Left-shoe','Right-shoe'];
function objectBox(name){return new T.Box3().setFromObject(byName(name),true);}
function aim(node,child,target){
  const root=pos(node);
  const q=new T.Quaternion().setFromUnitVectors(pos(child).sub(root).normalize(),target.clone().sub(root).normalize());
  node.quaternion.copy(rot(node.parent).invert().multiply(q).multiply(rot(node)));node.updateWorldMatrix(false,true);
}
function targetFor(spec,foot,pitch){
  const [x,y,z,heading]=spec;
  const turn=new T.Quaternion().setFromAxisAngle(up,heading);
  const q=turn.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pitch)).multiply(foot.rotation);
  const scale=foot.ankle.getWorldScale(new T.Vector3()).x;
  const shape=new T.Box3().setFromPoints(foot.points.map(p=>p.clone().multiplyScalar(scale).applyQuaternion(q)));
  const center=shape.getCenter(new T.Vector3());center.y=shape.min.y;
  return {q,point:new T.Vector3(x,y,z).sub(center)};
}
function groundLeg(foot,target,heading){
  const [upper,knee,ankle]=foot.chain;
  const guide=pos(upper).add(new T.Vector3(Math.sin(heading),-.35,Math.cos(heading)));
  const solution=solveTwoBone(pos(upper),pos(knee),pos(ankle),target.point,guide);
  if(!solution)return false;
  aim(upper,knee,solution.mid);aim(knee,ankle,solution.end);
  ankle.quaternion.copy(rot(ankle.parent).invert().multiply(target.q));ankle.updateWorldMatrix(false,true);
  return solution.reachable;
}
const track=[];
let duration=0,base=initial;
function hold(name,seconds,extra={}){track.push({name,at:duration,seconds,from:base,to:base,...extra});duration+=seconds;}
function stepList(rows){
  for(const [name,seconds,side,foot,root] of rows){
    const feet=base.feet.slice();feet[side]=foot;
    const to={root,feet};track.push({name,at:duration,seconds,from:base,to,side});duration+=seconds;base=to;
  }
}
hold('前门打开',durations.open,{door:'Doors_Open'});
stepList(boarding);
const standing=base;
hold('屈髋坐下',durations.sit,{seat:'sit'});
hold('坐稳 · 行车',durations.ride,{seat:'ride',door:'Doors_Closed'});
hold('停车 · 开门',durations.stop,{seat:'ride',door:'Doors_Open'});
hold('重心前移 · 起身',durations.stand,{seat:'stand'});
base=standing;
stepList(exit);
hold('离开门区 · 关门',durations.close,{door:'Doors_Close'});
export {track,duration};

// Give adjoining strides a shared root velocity, with zero velocity at a hold.
const slope=(step,axis)=>step?.side===undefined?0:(step.to.root[axis]-step.from.root[axis])/step.seconds;
const tangent=(a,b)=>a*b>0?Math.sign(a)*Math.min(Math.abs(a),Math.abs(b))*.78:0;
function strideRoot(segment,index,u){
  return segment.from.root.slice(0,3).map((a,axis)=>{
    const b=segment.to.root[axis],v=slope(segment,axis);
    const start=tangent(slope(track[index-1],axis),v)*segment.seconds;
    const end=tangent(v,slope(track[index+1],axis))*segment.seconds;
    return mix(a,b,smooth(u))+u*(1-u)*((1-u)*start-u*end);
  });
}

let cachedDoor;
function animateDoor(clip,time){
  if(cachedDoor!==clip){doorMixer.stopAllAction();door[clip].reset().setLoop(T.LoopOnce,0).play();door[clip].clampWhenFinished=true;cachedDoor=clip;}
  // setTime() resets actions to zero, including clamped actions from a scrub.
  door[clip].paused=false;door[clip].enabled=true;
  doorMixer.setTime(Math.min(time,door[clip].getClip().duration-.0001));
  bus.scene.updateMatrixWorld(true);
}
const entryAt=track[1].at, entryEnd=track.find(x=>x.seat==='sit').at;
const exitAt=track.find(x=>x.name==='转回过道').at, exitEnd=track.at(-1).at;
const neutralPose=new Map();
for(const name of ['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','RightShoulder',
  'LeftUpperArm','RightUpperArm','LeftLowerArm','RightLowerArm','LeftHand','RightHand',
  'LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot']){
  const bone=byName(name);if(bone)neutralPose.set(bone,bone.quaternion.clone());
}
function sourcePose(t,segment,u,gaitWeight){
  idle.action.stop();walk.stop();
  const action=segment.side===undefined?idle.action:walk;
  action.reset().play();
  idle.mixer.setTime(segment.side===undefined?.26:t);
  if(segment.side!==undefined){
    const from=t<entryEnd?entryAt:exitAt,to=t<entryEnd?entryEnd:exitEnd;
    const rest=1-smooth(Math.min(t-from,to-t)/.24);
    for(const [bone,neutral] of neutralPose)bone.quaternion.slerp(neutral,rest);
  }
  const libIndex=segment.seat==='stand'?1:segment.seat?0:segment.side!==undefined&&segment.to.root[1]!==segment.from.root[1]?(segment.to.root[1]>segment.from.root[1]?2:3):-1;
  if(libIndex>=0){
    const {mixer,clip}=lib[libIndex];
    const phase=segment.seat==='ride'?.88:segment.seat==='sit'?mix(.14,.86,smooth(u)):segment.seat==='stand'?mix(.03,.84,smooth(u)):mix(.10,.89,u);
    mixer.setTime(clip.duration*phase);
    const amount=segment.seat?(segment.seat==='sit'?smooth(u/.24):segment.seat==='stand'?1-smooth((u-.74)/.25):1):gaitWeight*.45;
    if(segment.seat==='stand'){
      lib[0].mixer.setTime(lib[0].clip.duration*.88);
      const weight=smooth(u/.18);
      for(const [bone,source] of links[0])bone.quaternion.slerp(source.quaternion,1-weight);
      for(const [bone,source] of links[1])bone.quaternion.slerp(source.quaternion,amount*weight);
    }else{
      for(const [bone,source] of links[libIndex])bone.quaternion.slerp(source.quaternion,amount);
    }
  }
  hips.position.copy(hipRest);
}
let time=0,playing=false,view=0,last;
let passengers=[];
const params=new URLSearchParams(location.search);
const requestedSeed=params.get('passengers');
const seed=requestedSeed===null?crypto.getRandomValues(new Uint32Array(1))[0]:Number(requestedSeed)>>>0;
const rideAt=track.find(s=>s.name.includes('行车')).at;
function draw(t,render=true,{armClearance=true,bodyWidth=1}={}){

  const index=track.findIndex(x=>t<x.at+x.seconds);
  const segment=track.at(index);
  const u=clamp((t-segment.at)/segment.seconds), move=smooth(u);
  vehicle.position.z=0;vehicle.updateMatrixWorld(true);
  const [{root:a,feet:f},{root:b,feet:g}]=[segment.from,segment.to];
  const root=strideRoot(segment,index,u);const heading=yaw(a[3],b[3],move);
  const swing=smooth((u-.07)/.84);
  const feet=f.map((from,i)=>{
    const to=g[i];if(i!==segment.side)return from.slice();
    const pitch=Math.sin(Math.PI*swing)*(.10-.26*swing);
    const z=mix(from[2],to[2],swing);
    const axleLift=segment.name==='跨前轴罩'?.205*smooth((.345-Math.abs(z-3.25))/.095):0;
    const lift=(from[1]!==to[1]?.22:.108)*Math.sin(Math.PI*swing)**1.3;
    return [mix(from[0],to[0],swing),mix(from[1],to[1],swing)+Math.max(lift,axleLift),z,yaw(from[3],to[3],swing),pitch];
  });
  const sit=segment.seat==='sit'?smooth((u-.08)/.82):segment.seat==='stand'?1-smooth((u-.19)/.76):segment.seat?1:0;
  sourcePose(t,segment,u,Math.sin(Math.PI*u));
  model.rotation.set(0,heading,0);
  model.position.set(root[0],root[1]+.014*Math.sin(Math.PI*u),mix(root[2],1.34,sit));
  model.updateMatrixWorld(true);
  if(sit>.001){
    const seatTop=new T.Box3().setFromObject(seat,true).max.y;
    const pelvisBottom=objectBox('trouser-seat').min.y;
    model.position.y+=Math.min(0,seatTop-pelvisBottom)*sit;model.updateMatrixWorld(true);
  }
  const targets=foots.map((foot,i)=>targetFor(feet[i],foot,feet[i][4]??0));
  let dip=0;
  for(const [i,foot] of foots.entries()){
    const [thigh,knee,ankle]=foot.chain,hip=pos(thigh),delta=targets[i].point.clone().sub(hip);
    const reach=hip.distanceTo(pos(knee))+pos(knee).distanceTo(pos(ankle))-.006;
    if(delta.y<0)dip=Math.max(dip,-delta.y-Math.sqrt(Math.max(.0225,reach**2-delta.x**2-delta.z**2)));
  }
  if(sit<.98)model.position.y-=Math.min(.19,dip);
  model.updateMatrixWorld(true);
  const reachable=foots.map((foot,i)=>groundLeg(foot,targets[i],heading));
  shirt.scale.x=shirtWidth*bodyWidth;
  shirt.updateWorldMatrix(false,true);
  const arms=clearArms(armClearance);
  const lateral=(l,r)=>(l[0]-r[0])*Math.cos(heading)-(l[2]-r[2])*Math.sin(heading);
  const ankles=foots.map(f=>pos(f.ankle).toArray());
  const knees=foots.map(f=>pos(f.chain[1]).toArray());
  const separation={sole:lateral(feet[0],feet[1]),ankle:lateral(ankles[0],ankles[1]),knee:lateral(knees[0],knees[1])};
  const boxes=Object.fromEntries(proxyNames.map(n=>[n,objectBox(n)]));
  const shoeHeights=['Left-sole','Right-sole'].map(n=>objectBox(n).min.y);
  const soleErrors=shoeHeights.map((h,i)=>h-feet[i][1]);
  const axleBox=new T.Box3().setFromObject(axle,true);
  const axleClearance=['Left-shoe','Right-shoe'].map(n=>{
    const box=boxes[n];
    return box.max.z>axleBox.min.z&&box.min.z<axleBox.max.z ? box.min.y-axleBox.max.y : null;
  });
  const seatTop=new T.Box3().setFromObject(seat,true).max.y;
  const pelvisSeatGap=boxes['trouser-seat'].min.y-seatTop;
  const inside=model.position.x<1.28;
  const crossing=model.position.x>1.03&&model.position.x<1.55&&Math.abs(model.position.z-4.56)<.32;
  const doorMargin=crossing?Math.min(Math.min(boxes.head.min.z,boxes['shirt-body'].min.z)-3.92,5.20-Math.max(boxes.head.max.z,boxes['shirt-body'].max.z)):null;
  const apertureGap=crossing?2.62-boxes.head.max.y:null;
  let doorClip=segment.door||'Doors_OpenHold',doorTime=segment.door?u*segment.seconds:.05;
  if(segment.seat==='sit'&&u>.34){doorClip='Doors_Close';doorTime=(u-.34)*segment.seconds*1.4;}
  if(segment.seat==='ride'&&segment.door==='Doors_Closed')doorTime=.05;
  animateDoor(doorClip,doorTime);
  const distance=5.2*smooth((t-rideAt)/durations.ride);
  animatePassengers(passengers,t);
  vehicle.position.z=distance;vehicle.updateMatrixWorld(true);
  const cabin=view===2||(view===0&&inside&&model.position.x<1.0);
  if(cabin){
    camera.position.set(-.39,1.76,Math.min(5.63,model.position.z+2.15)+distance);
    camera.lookAt(model.position.x,1.21,model.position.z+distance);
  }else{
    camera.position.set(5.15,2.85,6.55+distance);
    camera.lookAt(.78,1.13,3.90+distance);
  }
  document.querySelector('#phase').textContent=segment.name;
  if(render)renderer.render(scene,camera);
  const value={time:t,phase:segment.name,root:model.position.toArray(),feet,reachable,shoeHeights,soleErrors,
    arms,heading,separation,axleClearance,pelvisSeatGap,doorMargin,apertureGap,doorClip,swing:segment.side??null,move:u,seat:sit,cabin};
  return value;
}
function frame(now){
  if(playing&&last!==undefined)time=Math.min(duration,time+Math.min(.05,(now-last)/1000));
  last=now;
  if(playing){draw(time);if(time>=duration)playing=false;}
  requestAnimationFrame(frame);
}
document.addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();if(time>=duration)time=0;playing=!playing;}
  if(e.code==='KeyR'){time=0;playing=true;}
  if(['Digit0','Digit1','Digit2'].includes(e.code)){view=Number(e.key);draw(time);}
  if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();playing=false;time=Math.max(0,Math.min(duration,time+(e.code==='ArrowRight'?1:-1)/60));draw(time);}
});
draw(rideAt,false,{armClearance:false});
passengers=makePassengers({
  vehicle,bus:bus.scene,source:model,seed,bindFeet,solveArms:bindArmClearance,
  placeFeet:(feet,targets)=>feet.map((foot,i)=>groundLeg(foot,targetFor(targets[i],foot,0),0)),
});
window.busReview={
  duration,track:track.map(({name,at,seconds})=>({name,at,seconds})),
  passengers:passengers.map(({id,reached,arms})=>({id,reached,arms})),
  sample(t,camera=0,render=true,options){playing=false;time=t;view=camera;return draw(t,render,options);},
};
function resizePreview(){
  const {clientWidth:width,clientHeight:height}=stage;
  if(!width||!height)return;
  renderer.setSize(width,height);
  camera.aspect=width/height;
  camera.updateProjectionMatrix();
  draw(time);
}
resizePreview();
new ResizeObserver(resizePreview).observe(stage);
requestAnimationFrame(frame);
