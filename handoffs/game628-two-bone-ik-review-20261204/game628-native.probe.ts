import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {expect,it,vi} from 'vitest';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {InverseKinematics} from '../../src/renderer/three/inverse-kinematics.js';
import {BoneSocketPool} from '../../src/renderer/three/bone-sockets.js';
import {captureSkeletonRest} from '../../src/renderer/three/skeletal-clips.js';

const repo=process.env.APOLLO_REVIEW_INPUT_ROOT!;
const prefix='handoffs/game628-unified-appearance-20261126/';
const data=JSON.parse(readFileSync(prefix+'runtime-inputs.json','utf8'));
const records=(data.files??data.inputs??Object.values(data).find(Array.isArray)) as {path:string,sha256:string}[];
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const anchor=(n:THREE.Object3D)=>n.getWorldPosition(new THREE.Vector3());
const handNames=['RightUpperArm','RightLowerArm','RightHand','RightHandMiddle1','RightHandIndex1','RightHandPinky1'];
const keys=['site/art/street-performers/traveler-martial-preview.glb','site/appearance-preview/art/face-studio-20261120/avatar-0000.gltf','site/appearance-preview/art/face-studio-20261120/avatar-0100.gltf','site/appearance-preview/art/face-studio-20261120/avatar-0210.gltf'];
function asset(relative:string){
  const row=records.find(r=>r.path===prefix+relative)!;
  const f=resolve(repo,row.path),bytes=readFileSync(f);
  expect(hash(bytes)).toBe(row.sha256);
  return {f,bytes,relative};
}
function ensureProgressEvent(){
  if(!globalThis.ProgressEvent) Object.defineProperty(globalThis,'ProgressEvent',{configurable:true,value:class ProgressEvent extends Event{}});
}
it.skipIf(!process.env.APOLLO_REVIEW_INPUT_ROOT)('confirms native load, clip playback and missing Bone contract on frozen Game 628 assets',async()=>{
  ensureProgressEvent();
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const gltfLoader=new GLTFLoader(),evidence=[];
  const variants=records.filter(r=>r.path.startsWith(prefix)&&/\/avatar-\d{4}\.gltf$/.test(r.path));
  const metaChecks={listed:variants.length,matching:0,withSkin:0};
  for(const row of variants){
    const bytes=readFileSync(resolve(repo,row.path));
    if(hash(bytes)===row.sha256)metaChecks.matching++;
    if(JSON.parse(bytes.toString()).skins?.length)metaChecks.withSkin++;
  }
  for(const key of keys){
    const {f,bytes,relative}=asset(key);
    const modelBytes=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    const doc=f.endsWith('.gltf')?JSON.parse(bytes.toString()):JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    if(f.endsWith('.gltf'))for(const buf of doc.buffers){
      if(buf.uri.startsWith('data:'))continue;
      const bin=buf.uri.startsWith('/')?resolve(repo,prefix+'site'+buf.uri):resolve(dirname(f),buf.uri);
      const payload=readFileSync(bin);
      const entry=records.find(r=>resolve(repo,r.path)===bin);
      expect(entry,buf.uri).toBeDefined();expect(hash(payload)).toBe(entry!.sha256);
      buf.uri='data:application/octet-stream;base64,'+payload.toString('base64');
    }
    const native=await gltfLoader.parseAsync(f.endsWith('.gltf')?JSON.stringify(doc):modelBytes,'');
    const model=native.scene,tag=doc.skins?.length??0;
    const skeleton=captureSkeletonRest(model,native.parser);
    const named=handNames.map(n=>model.getObjectByName(n)!);
    expect(named.every(n=>!!n)).toBe(true);
    const walk=native.animations.find(c=>c.name==='walk')!,mixer=new THREE.AnimationMixer(model);mixer.clipAction(walk).play();mixer.setTime(walk.duration*.1);const p0=anchor(named[2]);mixer.setTime(walk.duration*.4);const p1=anchor(named[2]);
    const chain={kind:'two-bone',root:handNames[0],mid:handNames[1],end:handNames[2],target:{entity:'goal',offset:[0,0,0]},effectorSocket:'grip',weight:1};
    const sockets=new BoneSocketPool();sockets.sync([{id:'actor',model,rest:skeleton,config:{version:1,sockets:{grip:{bone:handNames[2],frame:'humanoid-hand-v1',side:'right',offset:[0,0,0],rotation:[0,0,0]}}}}]);
    const ik=new InverseKinematics(),signature=ik.sync([{id:'actor',model,config:{chains:[chain]},params:{}}],{resolveEffector:sockets.resolve,resolveTarget:()=>({position:p1,orientation:new THREE.Quaternion(),dependencies:[]}),refreshAttachments(){}},0).signature;
    evidence.push({asset:relative,skins:tag,classes:named.slice(0,3).map(n=>n.type),nativeBonesInRest:skeleton.bones.size,walkMovesHandM:p0.distanceTo(p1),armLengthsM:[anchor(named[0]).distanceTo(anchor(named[1])),anchor(named[1]).distanceTo(anchor(named[2]))],socket:!!sockets.resolve('actor','grip'),status:JSON.parse(signature)[0][2][0][1]});
    expect(signature).toContain('rejected');expect(p0.distanceTo(p1)).toBeGreaterThan(.01);
  }
  expect(metaChecks.matching).toBe(36);expect(metaChecks.withSkin).toBe(0);
  console.log('APOLLO_628_NATIVE',JSON.stringify({metaChecks,evidence,warnings:warn.mock.calls.map(([s])=>s)}));warn.mockRestore();
},30000);

it.skipIf(!process.env.APOLLO_REVIEW_INPUT_ROOT)('finds no runtime IK, socket or attachments in either frozen street manifest',()=>{
  const scenes=['site/scenes/crowd-street.json','site/weather-cases/alternate/scenes/crowd-street.json'];
  for(const scene of scenes){
    const {bytes}=asset(scene);
    const {entities}=JSON.parse(bytes.toString()).manifest;
    const counts: Record<string,number>={};
    for(const type of ['IK3D','BoneSockets3D','Attach3D','AnimState3D']){
      counts[type]=Object.values(entities).filter(entity=>Object.hasOwn(entity as object,type)).length;
    }
    expect(Object.keys(entities)).toHaveLength(3248);
    expect(counts).toEqual({IK3D:0,BoneSockets3D:0,Attach3D:0,AnimState3D:13});
    expect(entities.player.AnimState3D.clip).toBe('walk');
    console.log('APOLLO_628_SCENE',JSON.stringify({scene,counts}));
  }
});
