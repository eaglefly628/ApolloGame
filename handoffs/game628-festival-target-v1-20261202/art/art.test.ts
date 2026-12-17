import{it,expect}from'vitest';
import{readFileSync}from'node:fs';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
import{Box3,Vector3,Raycaster}from'three';import{GLTFLoader}from'three/addons/loaders/GLTFLoader.js';
import{parseAssetIndex,buildMaterialCatalog}from'../../../src/assets/asset-index.js';
const dir=fileURLToPath(new URL('./',import.meta.url));const json=(name:string)=>JSON.parse(readFileSync(dir+name,'utf8'));const hash=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex');
const manifest=json('manifest.json');
async function load(key:string){const record=manifest.models.find((m:any)=>m.modelKey===key),raw=readFileSync(dir+'../'+record.localPath);const gltf=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)as ArrayBuffer,'');gltf.scene.updateMatrixWorld(true);return gltf.scene;}
it('registers a standard local AssetIndex and resolves every scene model/material',()=>{
 const index=parseAssetIndex(json('index.json')),keys=new Set(index.assets.map(a=>a.id)),materials=buildMaterialCatalog(index);expect(materials.size).toBe(5);expect(json('index.json')).toEqual(JSON.parse(readFileSync(dir+'../public/art/index.json','utf8')));
 for(const components of Object.values(json('scene.json').entities)as any[]){if(components.Model3D)expect(keys.has(components.Model3D.modelKey)).toBe(true);if(components.Material3D)expect(materials.has(components.Material3D.materialRef)).toBe(true);}
});
it('keeps every vendored model byte-identical to its source and includes exactly the original five heroes',()=>{
 expect(manifest.models.filter((m:any)=>m.role==='final-protagonist')).toHaveLength(5);let bytes=0;
 for(const model of manifest.models){const path=dir+'../'+model.localPath;expect(hash(path)).toBe(model.sha256);expect(model.sourcePath).toBe(model.localPath);expect(readFileSync(path).length).toBe(model.bytes);bytes+=model.bytes;}expect(bytes).toBeLessThan(2_000_000);
});
it('finds the actual named GLB anchor nodes, not just matching metadata',async()=>{
 for(const model of manifest.models.filter((m:any)=>m.role==='final-protagonist')){const scene=await load(model.modelKey);for(const[name,expected]of Object.entries(model.anchors)){const node=scene.getObjectByName(name);expect(node,name).toBeTruthy();const position=node!.getWorldPosition(new Vector3()).toArray();for(let i=0;i<3;i++)expect(position[i]).toBeCloseTo((expected as number[])[i],6);}}
});
it('ray-hits actual raised target surfaces and excludes the whole-model bounding-box fiction',async()=>{
 const scene=await load('festival/target'),ray=new Raycaster();
 for(const[radius,name,z]of[[0,'cream_target_center',.068],[.08,'closed_straw_disk',.055],[.15,'clay_target_band',.064],[.27,'cream_target_band',.062]]as const){for(let i=0;i<8;i++){ray.set(new Vector3(radius*Math.cos(i*Math.PI/4),.72+radius*Math.sin(i*Math.PI/4),1),new Vector3(0,0,-1));const hit=ray.intersectObject(scene,true)[0];expect(hit?.object.name).toBe(name);expect(hit.point.z).toBeCloseTo(z,6);}}
 ray.set(new Vector3(.39,.72,1),new Vector3(0,0,-1));expect(ray.intersectObject(scene,true)).toHaveLength(0);
});
it('uses actual low/high deck heights at scale1 and keeps host-owned bow/arrow/targets out of background data',async()=>{
 for(const[key,top]of[['festival/stage-low',.24],['festival/stage-high',.48]]as const){const bounds=new Box3().setFromObject(await load(key));expect(bounds.min.y).toBeCloseTo(0,6);expect(bounds.max.y).toBeCloseTo(top,6);}
 for(const components of Object.values(json('scene.json').entities)as any[]){expect(components.Transform).toBeUndefined();expect(components.Shape).toBeUndefined();expect(components.RigidBody3D).toBeUndefined();if(components.Model3D){expect(['festival/bow','festival/arrow','festival/target']).not.toContain(components.Model3D.modelKey);expect(components.Model3D.scale).toBe(1);}}
});
it('aligns the actual fixed cradle with the core grip and separates the courtyard/outer ground surfaces',()=>{
 const scene=json('scene.json').entities,anchors=json('anchors.json'),core=JSON.parse(readFileSync(dir+'../game-config.json','utf8'));
 expect(anchors.fixedGrip).toEqual([core.grip.x,core.grip.y,0]);expect(scene['festival-stand-grip-ring'].Transform3D.x).toBe(core.grip.x);expect(scene['festival-stand-grip-ring'].Transform3D.y).toBe(core.grip.y);
 const outer=scene['festival-outer-ground'],paving=scene['festival-courtyard'];expect(outer.Transform3D.y+outer.Mesh3D.height/2).toBeCloseTo(-.012,6);expect(paving.Transform3D.y+paving.Mesh3D.height/2).toBe(0);
});
