import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const measures={};
for(const kind of ['ebike','scooter']){
  const buffer=await readFile(new URL('./art/'+kind+'.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(buffer).buffer,'');
  scene.updateMatrixWorld(true);
  const shell=new Box3().setFromObject(scene,true);
  const steering=scene.getObjectByName('steering');
  const front=scene.getObjectByName('frontWheel'),rear=scene.getObjectByName('rearWheel');
  assert.equal(front.parent,steering);
  assert.ok(scene.getObjectByName('grip0')?.parent===steering&&scene.getObjectByName('grip1')?.parent===steering);
  let triangles=0;
  scene.traverse(node=>{
    if(node.isMesh)triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;
  });
  const renderExtents=shell.getSize(new Vector3()).toArray();
  const clearances=[-.32,0,.32].map(yaw=>{
    steering.rotation.y=yaw;
    scene.updateMatrixWorld(true);
    const wheels=[front,rear].map(wheel=>new Box3().setFromObject(wheel,true).min.y);
    assert.ok(wheels.every(y=>Math.abs(y)<.0001));
    return {yaw,wheelBottoms:wheels};
  });
  measures[kind]={bytes:buffer.length,triangles,renderExtents,clearances};
}
await writeFile(new URL('./evidence/model-geometry.json',import.meta.url),JSON.stringify(measures,null,2)+'\n');
console.log(measures);
