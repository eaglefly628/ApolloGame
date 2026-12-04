import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {AnimationMixer,Box3,LoopOnce,Quaternion,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {solveTwoBone} from '../game628-cat-turn-20261121/apollo-two-bone.mjs';
import {receiveAt,showAt,lowerAt,dropAt,finishAt} from './landing.mjs';

const library = process.env.APOLLO_MOTION_LIBRARY ?? homedir()+'/ApolloAssets/motion-lib-full-frames';
const catalog = JSON.parse(await readFile(library+'/catalog.json'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const parse = bytes => new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
const base = await readFile(new URL('../game628-player-run-20261126/traveler-run.glb',import.meta.url));
const player = await parse(base);
async function source(id) {
  const meta = catalog.clips.find(clip=>clip.id===id);
  const bytes = await readFile(library+'/'+meta.file);
  assert.equal(hash(bytes),meta.sha256);
  const {scene,animations:[clip]} = await parse(bytes);
  const mixer = new AnimationMixer(scene);
  const action = mixer.clipAction(clip).setLoop(LoopOnce,0);
  action.clampWhenFinished = true;
  action.play();
  return {scene,clip,mixer,id,sha256:meta.sha256};
}
const [hold,cast] = await Promise.all([source('fishing-idle-112870901'),source('fishing-cast-112870902')]);
const size = base.readUInt32LE(12), doc = JSON.parse(base.subarray(20,20+size));
const chunks=[base.subarray(28+size)];
let offset=chunks[0].length;
function append(values,type,dimensions) {
  const bytes=Buffer.from(Float32Array.from(values).buffer);
  const bufferView=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1;
  chunks.push(bytes); offset+=bytes.length;
  return doc.accessors.push({bufferView,componentType:5126,count:values.length/dimensions,type,
    ...(dimensions===1 ? {min:[values[0]],max:[values.at(-1)]} : {})})-1;
}
const playerHip=player.scene.getObjectByName('Hips');
const hips=playerHip.position.clone(), box=new Box3(), world=new Vector3();
const bones=hold.clip.tracks.filter(track=>track.name.endsWith('.quaternion')).map(track=>{
  const name=track.name.split('.')[0];
  const nodes=[hold.scene.getObjectByName(name),cast.scene.getObjectByName(name),player.scene.getObjectByName(name)];
  assert.ok(nodes.every(Boolean),name);
  assert.ok(nodes.every(node=>node.parent.name===nodes[0].parent.name),name);
  if (name!=='Hips') assert.ok(nodes.every(node=>node.position.distanceTo(nodes[0].position)<.005),name);
  return {name,a:nodes[0],b:nodes[1],target:nodes[2]};
});
const soles=['Left-sole','Right-sole'].map(name=>player.scene.getObjectByName(name));
const smooth=t=>t*t*(3-2*t);
// Sample more of the wind-up and stretch the wrist turnover near release.
const castTiming=[[0,.30],[.34,1.10],[.50,1.49],[.59,1.70],[.84,2.00],[1.04,2.38],[1.28,2.84]];
function castSourceTime(t){
  const hi=castTiming.findIndex(([time])=>time>=t);
  if(hi<=0) return castTiming[hi===0?0:castTiming.length-1][1];
  const [a,x]=castTiming[hi-1], [b,y]=castTiming[hi], h=b-a, u=(t-a)/h;
  const [p,w]=castTiming[Math.max(0,hi-2)], [q,z]=castTiming[Math.min(castTiming.length-1,hi+1)];
  return x+(y-x)*smooth(u)+h*((y-w)/(b-p)*u*(1-u)**2-(z-x)/(q-a)*u*u*(1-u));
}
const handNode=player.scene.getObjectByName('RightHand');
const fingerNodes=['Middle','Index','Pinky'].map(finger=>player.scene.getObjectByName('RightHand'+finger+'1'));
function raiseBackswing(){
  const wrist=handNode.getWorldPosition(new Vector3());
  const [middle,index,pinky]=fingerNodes.map(node=>node.getWorldPosition(new Vector3()));
  const axis=middle.sub(wrist).normalize().addScaledVector(index.sub(pinky).normalize(),.44).normalize();
  const back=smooth(Math.max(0,-axis.z));
  const lifted=axis.clone().add(new Vector3(0,.60*back,0)).normalize();
  const correction=new Quaternion().setFromUnitVectors(axis,lifted);
  const parent=handNode.parent.getWorldQuaternion(new Quaternion());
  handNode.quaternion.premultiply(parent.clone().invert().multiply(correction).multiply(parent));
}
const leftWrist=player.scene.getObjectByName('LeftHand');
const leftForearm=leftWrist.parent, leftArm=leftForearm.parent;
const point=node=>node.getWorldPosition(new Vector3());
const rotation=node=>node.getWorldQuaternion(new Quaternion());
const ramp=t=>smooth(Math.max(0,Math.min(1,t)));
const catchTargets=[
  [.25,[.13,1.28,.42]], [receiveAt,[.06,1.32,.49]],
  [showAt,[.29,1.42,.48]], [lowerAt,[.29,1.42,.48]],
  [dropAt,[.64,.99,.09]], [finishAt,[.42,1.04,.24]],
];
function aimAt(node,child,target){
  const root=point(node);
  const q=new Quaternion().setFromUnitVectors(point(child).sub(root).normalize(),target.clone().sub(root).normalize());
  node.quaternion.copy(rotation(node.parent).invert().multiply(q).multiply(rotation(node)));
  node.updateWorldMatrix(false,true);
}
function poseLanding(t){
  const i=catchTargets.findIndex(([time])=>time>=t);
  if(i<=0) return;
  const [start,from]=catchTargets[i-1], [end,to]=catchTargets[i];
  const target=new Vector3(...from).lerp(new Vector3(...to),ramp((t-start)/(end-start)));
  const weight=ramp((t-.25)/.34)*(1-ramp((t-dropAt)/(finishAt-dropAt)));
  target.lerpVectors(point(leftWrist),target,weight);
  const solved=solveTwoBone(point(leftArm),point(leftForearm),point(leftWrist),target,new Vector3(.87,1.04,-.03));
  if(!solved) return;
  const wrist=rotation(leftWrist);
  aimAt(leftArm,leftForearm,solved.mid);
  aimAt(leftForearm,leftWrist,solved.end);
  leftWrist.quaternion.copy(rotation(leftForearm).invert().multiply(wrist));
}
const motions=[
  ['fish-hold',3.5,t=>[t,0,0]],
  ['fish-cast',1.28,t=>[
    0,castSourceTime(t),
    smooth(Math.min(1,t/.22))*(1-smooth(Math.max(0,(t-.96)/.32))),
  ]],
  ['fish-set',.48,t=>[0,1.02,smooth(Math.min(1,t/.15))*(1-smooth(Math.max(0,(t-.19)/.29)))]],
  ['fish-reel',.40,t=>[0,4.9+.52*t/.4,Math.sin(Math.PI*t/.4)**2*.64]],
  ['fish-land',finishAt,t=>[0,.94+.75*Math.min(1,t/.8),ramp(t/.38)*(1-ramp((t-.62)/.78))*.44]],
];
const checks=[];
for (const [name,duration,sample] of motions) {
  const frames=Math.ceil(duration*60), data=bones.map(bone=>({...bone,values:[]}));
  const times=[],translations=[], hand=[];
  for (let frame=0;frame<=frames;frame++) {
    const t=duration*frame/frames,[a,b,weight]=sample(t);
    hold.mixer.setTime(a); cast.mixer.setTime(b);
    for (const {a:sourceA,b:sourceB,target} of data) target.quaternion.copy(sourceA.quaternion).slerp(sourceB.quaternion,weight);
    playerHip.position.copy(hips);
    player.scene.updateMatrixWorld(true);
    if(name==='fish-cast') raiseBackswing();
    if(name==='fish-land') poseLanding(t);
    const floor=Math.min(...soles.map(sole=>box.setFromObject(sole,true).min.y));
    playerHip.getWorldPosition(world); world.y-=floor;
    playerHip.position.copy(playerHip.parent.worldToLocal(world));
    player.scene.updateMatrixWorld(true);
    hand.push(player.scene.getObjectByName('RightHand').getWorldPosition(new Vector3()));
    times.push(t); translations.push(...playerHip.position.toArray());
    for (const bone of data) bone.values.push(...bone.target.quaternion.toArray());
  }
  const animation={name,channels:[],samplers:[]}, input=append(times,'SCALAR',1);
  function track(nodeName,path,values,dim) {
    const node=doc.nodes.findIndex(n=>n.name===nodeName); assert.ok(node>=0);
    animation.channels.push({sampler:animation.samplers.length,target:{node,path}});
    animation.samplers.push({input,output:append(values,'VEC'+dim,dim),interpolation:'LINEAR'});
  }
  for (const b of data) track(b.name,'rotation',b.values,4);
  track('Hips','translation',translations,3);
  doc.animations.push(animation);
  checks.push({name,duration,wristTravelM:Math.max(...hand.map(point=>point.distanceTo(hand[0])))});
}
doc.buffers[0].byteLength=offset;
const j=Buffer.from(JSON.stringify(doc)), padded=Math.ceil(j.length/4)*4, header=Buffer.alloc(28+padded,32);
for (const [at,value] of [[0,0x46546c67],[4,2],[8,header.length+offset],[12,padded],
  [16,0x4e4f534a],[20+padded,offset],[24+padded,0x004e4942]]) header.writeUInt32LE(value,at);
j.copy(header,20);
const result=Buffer.concat([header,...chunks]);
const replay=await parse(result);
assert.deepEqual(replay.animations.slice(-5).map(clip=>clip.name),motions.map(row=>row[0]));
assert.ok(checks[1].wristTravelM>.28 && checks[2].wristTravelM>.18);
await writeFile(new URL('public/art/traveler-fishing.glb',import.meta.url),result);
await writeFile(new URL('motion.json',import.meta.url),JSON.stringify({
  status:'draft',baseSha256:hash(base),sources:[hold,cast].map(({id,sha256})=>({id,sha256})),
  outputSha256:hash(result),tracks:bones.length,checks,
},null,2)+'\n');
console.log(checks);
