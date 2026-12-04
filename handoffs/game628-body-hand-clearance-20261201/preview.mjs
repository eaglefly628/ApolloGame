import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AppearancePresentation} from '../game628-unified-appearance-20261126/appearance-presentation.ts';
import catalog from '../game628-unified-appearance-20261126/appearance-catalog.json';
import {bindBodyArmIK} from './hand-ik.mjs';
import envelopeData from '../game628-switch-12-face-20261201/body-envelopes.json';

const root='/art/face-studio-20261120/';
const loader=new GLTFLoader();
const scene=new T.Scene();
scene.background=new T.Color('#c9d6d3');
scene.add(new T.HemisphereLight(0xfff6ed,0x99a9b1,2.5));
const sun=new T.DirectionalLight(0xffe5d0,2);sun.position.set(4,6,5);scene.add(sun);
const camera=new T.PerspectiveCamera(33,1,.01,50);
camera.position.set(7.6,3.6,8.9);camera.lookAt(0,1.05,0);
const renderer=new T.WebGLRenderer({antialias:true});
document.querySelector('#stage').append(renderer.domElement);
function resize(){
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
resize();addEventListener('resize',resize);
const assetCache=new Map();
function load(url){
  if(!assetCache.has(url))assetCache.set(url,loader.loadAsync(url));
  return assetCache.get(url);
}
const [traveler,sit,stand]=await Promise.all(['traveler','stand-to-sit-123430901','sit-to-stand-123390901'].map(id=>load('/clips/'+id+'.glb')));
const fixtures=await Promise.all([0,1,2].map(build=>load(root+'contact-handoff-'+build+'0.gltf')));
const profiles=await Promise.all([0,1].flatMap(starter=>[0,1,2].map(async build=>{
  const envelope=envelopeData.bodies[build];
  const id=envelope.body;
  // A fresh load keeps presentation material edits isolated between starters.
  const {scene:model,animations}=await loader.loadAsync(root+'avatar-'+id+'.gltf');
  const defaults=Object.fromEntries(Object.keys(catalog.fields).map(key=>[key,0]));
  const look={...defaults,...catalog.starterDefaults[starter],starter};
  if(starter===1)Object.assign(look,{hair:32,hairColor:3,headShape:1});
  const appearance=new AppearancePresentation();
  appearance.setLook(look);appearance.paint('avatar-'+id,model);
  model.position.set((build-1)*1.3,0,starter===0?.85:-.85);
  scene.add(model);
  const fixture=fixtures[build];
  const prop=fixture.scene.getObjectByName('ContactProp').clone(true);
  model.add(prop);
  const clips=[...animations,traveler.animations.find(x=>x.name==='run'),
    sit.animations[0].clone(),stand.animations[0].clone(),fixture.animations.find(x=>x.name==='handoff')];
  clips[4].name='sit';clips[5].name='stand';
  const handoff=clips.at(-1);
  const driven=new Set(handoff.tracks.map(track=>track.name));
  clips.push(new T.AnimationClip('handoff-base',-1,animations.find(x=>x.name==='idle').tracks.filter(track=>!driven.has(track.name))));
  const mixer=new T.AnimationMixer(model);
  const actions=Object.fromEntries(clips.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const joints=['Left','Right'].flatMap(side=>['Shoulder','UpperArm','LowerArm','Hand'].map(name=>model.getObjectByName(side+name)));
  const rest=joints.map(joint=>joint.quaternion.clone());
  const envelopeBox=new T.Box3();
  for(const name of ['shirt-body','apron-front']){
    envelopeBox.union(new T.Box3().setFromObject(model.getObjectByName(name),true));
  }
  const restEnvelope=envelopeBox.getSize(new T.Vector3()).toArray();
  const walkEnvelope=envelope.samples.find(sample=>sample.clip==='walk').size;
  return {id,model,build,starter,restEnvelope,walkEnvelope,mixer,actions,joints,rest,prop,
    solve:bindBodyArmIK(model,{envelopeWidth:walkEnvelope[0]})};
})));
const tracks={idle:1.6,walk:4,run:4,sit:1.6,stand:1.6,handoff:2.5};
function pose(profile,mode,t,enabled,reset){
  const {model,mixer,joints,rest,actions,prop,solve}=profile;
  mixer.stopAllAction();
  joints.forEach((joint,i)=>joint.quaternion.copy(rest[i]));
  const action=actions[mode],duration=action.getClip().duration,end=tracks[mode];
  prop.visible=mode==='handoff';
  const moving=mode==='walk'||mode==='run';
  if(moving){
    const gaitWeight=Math.max(0,Math.min(1,t/.42,(end-t)/.55));
    actions.idle.reset().setEffectiveWeight(1-gaitWeight).play();
    action.reset().setEffectiveWeight(gaitWeight).play();
    mixer.setTime(t);
  }else{
    action.reset().setEffectiveWeight(1).play();
    if(mode==='handoff')actions['handoff-base'].reset().setEffectiveWeight(1).play();
    mixer.setTime(Math.min(duration-.00001,duration*t/end));
  }
  model.updateMatrixWorld(true);
  const start=performance.now();
  const result=solve({enabled,reset,held:mode==='handoff'?['Left','Right']:[]});
  const ms=performance.now()-start;
  const soles=['Left-sole','Right-sole'].map(name=>model.getObjectByName(name).matrixWorld.toArray());
  return {arms:result,ms,soles,prop:prop.visible?prop.getWorldPosition(new T.Vector3()).toArray():null};
}
let mode='idle',enabled=true,tick=0;
const flags=new URLSearchParams(location.search);
if(flags.get('test')!=='1'){
  const keys=['idle','walk','run','sit','stand','handoff'];
  const legend=document.createElement('div');
  legend.style.cssText='position:fixed;top:12px;left:12px;background:#253239;padding:8px 12px';
  document.body.append(legend);
  function frame(){
    const t=(tick++/60)%tracks[mode];
    for(const profile of profiles)pose(profile,mode,t,enabled,t===0);
    legend.textContent='1 站立・2 走路・3 跑步・4 坐下・5 起身・6 双手交接・I 切换补偿　'+mode+' / IK '+(enabled?'开':'关');
    renderer.render(scene,camera);
    requestAnimationFrame(frame);
  }
  addEventListener('keydown',event=>{
    if(keys[Number(event.key)-1]){mode=keys[Number(event.key)-1];tick=0;}
    if(event.key.toLowerCase()==='i'){enabled=!enabled;tick=0;}
  });
  frame();
}
window.armReview={
  tracks,
  profiles:profiles.map(({id,build,starter,restEnvelope,walkEnvelope})=>({id,build,starter,restEnvelope,walkEnvelope})),
  sample(mode,t,enabled=true,reset=false){
    return profiles.map(profile=>pose(profile,mode,t,enabled,reset));
  },
  picture(mode,t,enabled,starter){
    for(const profile of profiles){profile.model.visible=profile.starter===starter;}
    camera.position.set(2.9,2.25,6.3+(starter===0?.85:-.85));
    camera.lookAt(0,.98,starter===0?.85:-.85);
    for(let i=0;i<=Math.round(t*60);i++)for(const profile of profiles)pose(profile,mode,i/60,enabled,i===0);
    renderer.render(scene,camera);
  },
};
