import {beforeAll,afterAll,it,expect} from 'vitest';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const repoRoot=fileURLToPath(new URL('../../../',import.meta.url));
import {createRequire} from 'node:module';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {World} from '@engine/core/world.js';
import {ModelPool} from '@renderer/three/models.js';
import {ClothSystem,preloadCloth} from '@renderer/three/cloth.js';
import {sampleClothFrame} from '@renderer/three/cloth-attachments.js';
import {turnModelYaw} from '@renderer/three/model-motion.js';
const profileFile=process.env.LATERAL_PROFILE??'baseline-profile.json';
const profileBytes=fs.readFileSync(new URL(profileFile,import.meta.url));
const profile=JSON.parse(profileBytes.toString());
const assets=new URL('../../game628-cape-fit-preview-20261122/public/art/face-studio-20261120/',import.meta.url);
const variants:any={baseline:{},candidate:{},iterations8:{iterations:8},iterations8soft:{iterations:8,bendCompliance:.003},iterations8stiff:{iterations:8,bendCompliance:.00003,damping:10},clearance4:{collisionClearance:true},clearance8:{iterations:8,collisionClearance:true},defaultBend8:{iterations:8,bendCompliance:.028},softBend8:{iterations:8,bendCompliance:1}};
const fps=Number(process.env.LATERAL_FPS??60),repeats=Number(process.env.LATERAL_REPEATS??6);
if(![30,60,120].includes(fps)||!Number.isInteger(repeats)||repeats<1||repeats>120)throw Error('Invalid replay bounds');
const results:any[]=[];
const sha=(b:Buffer)=>crypto.createHash('sha256').update(b).digest('hex');
const require=createRequire(import.meta.url);
const frozenPaths=[...['cloth.ts','cloth-data.ts','cloth-attachments.ts','models.ts','model-motion.ts'].map(p=>fileURLToPath(new URL('../../game628-cape-fit-preview-20261122/runtime/src/renderer/three/'+p,import.meta.url))),
 ...['avatar-0000.gltf','avatar-0100.gltf','avatar-0200.gltf','shared-body.bin'].map(p=>fileURLToPath(new URL(p,assets))),
 require.resolve('jolt-physics/wasm-compat'),fileURLToPath(new URL('./lateral.replay.ts',import.meta.url))];
const frozenSources=Object.fromEntries(frozenPaths.map(p=>[p,sha(fs.readFileSync(p))]));
beforeAll(preloadCloth,20000);
afterAll(()=>{expect(sha(fs.readFileSync(new URL(profileFile,import.meta.url)))).toBe(sha(profileBytes));for(const [p,hash]of Object.entries(frozenSources))expect(sha(fs.readFileSync(p))).toBe(hash);
 fs.mkdirSync(new URL('./evidence/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('./evidence/'+(process.env.LATERAL_LABEL??'lateral')+'.json',import.meta.url),JSON.stringify({profileFile,profileSha256:sha(profileBytes),frozenSources:Object.fromEntries(Object.entries(frozenSources).map(([p,h])=>[path.relative(repoRoot,p).split(path.sep).join('/'),h])),scope:'actual frozen Jolt/ModelPool; no browser/GPU timing; zero sampled noncoplanar crossings does not certify all self-contact',results},null,2));});
function crossing(a:T.Vector3[],b:T.Vector3[]){
 const ray=new T.Ray(),hit=new T.Vector3(),dir=new T.Vector3();
 for(const [one,two] of [[a,b],[b,a]])for(let e=0;e<3;e++){
  const start=one[e],end=one[(e+1)%3],length=start.distanceTo(end);if(length<1e-8)continue;
  ray.set(start,dir.subVectors(end,start).normalize());
  if(ray.intersectTriangle(two[0],two[1],two[2],false,hit)){
   const d=hit.distanceTo(start);if(d>1e-5&&d<length-1e-5)return hit.clone();
  }
 }
}
const bodies=process.env.LATERAL_BODY?[process.env.LATERAL_BODY]:['slim','regular','full'];
const tiers=process.env.LATERAL_TIER?[process.env.LATERAL_TIER]:['normal','low'];
for(const variant of (process.env.LATERAL_VARIANTS??'baseline').split(','))for(const body of bodies)for(const tier of tiers)it(`${variant}/${body}/${tier} repeated reversal geometry diagnostic`,async()=>{
 globalThis.ProgressEvent??=class{} as any;
 const shared=fs.readFileSync(new URL('shared-body.bin',assets)).toString('base64');
 const loader=new GLTFLoader(new T.LoadingManager().setURLModifier(()=>`data:application/octet-stream;base64,${shared}`));
 const gltf=await loader.parseAsync(fs.readFileSync(new URL(`avatar-0${({slim:0,regular:1,full:2} as any)[body]}00.gltf`,assets),'utf8'),'');
 const scene=new T.Scene(),pool=new ModelPool();(pool as any).cache.set('fixture',{scene:gltf.scene,clips:gltf.animations});
 const avatar=pool.ensure(scene,'avatar',{type:'Model3D',modelKey:'fixture'})!,sources=pool.clothSources(new Set(['avatar'])),world=new World(),system=new ClothSystem(),p=profile.body[body];
 const {collisionClearance,...solverOverrides}=variants[variant];
 const data:any={type:'Cloth3D',width:p.widthM,height:p.heightM,pins:'topCorners',...profile.cloth,...p.qualityByTier[tier],...solverOverrides,attachment:{avatarId:'avatar',generation:1,...p.attachment}};
 world.createEntity('cape');world.addComponent('cape',data);
 for(const c of p.proxyBindings){const attachment=structuredClone(c.attachment);
  if(collisionClearance){const gap=attachment.offsetM[2]-c.radius-p.attachment.left.offsetM[2];const particleRadius=Math.min(p.widthM,p.heightM)*.045;attachment.offsetM[2]+=Math.max(0,particleRadius-gap+.002);}
  world.createEntity(c.id);world.addComponent(c.id,{type:'ClothCollider3D',shape:c.shape,radius:c.radius,halfHeight:c.halfHeight,attachment:{avatarId:'avatar',...attachment}} as any);}
 let frame=0,x=0,yaw=0,firstBody:number|undefined,indexSignature='',baselineAreas:number[]=[],edges:any[]=[],selfIntersectionFrames=0,degenerateFrames=0,foldedNeighborFrames=0,maxEdgeRatio=0,minAreaRatio=Infinity,maxDistanceM=0,maxPinErrorM=0;
 let firstSelfIntersection:any,peakEdge:any,peakDegenerate:any;
 const settleMotion:number[]=[],cpu:number[]=[];let previous:T.Vector3[]|undefined;
 const samplePeriod=Math.round(fps/30);
 const phases:any[]=[{name:'warmup',frames:Math.round(fps*1.5),dx:0,target:0}];
 for(let repeat=0;repeat<repeats;repeat++){phases.push({name:`left-${repeat}`,frames:Math.round(fps*(repeat%2?.3:.9)),dx:-.92,target:-Math.PI/2});phases.push({name:`right-${repeat}`,frames:Math.round(fps*(repeat%2?.3:.9)),dx:.92,target:Math.PI/2});}
 phases.push({name:'settle',frames:fps*3,dx:0,target:Math.PI});
 try{
 for(const phase of phases){pool.applyAnim('avatar',{type:'AnimState3D',clip:phase.dx?'walk':'idle',loop:true});
  for(let i=0;i<phase.frames;i++,frame++){
   x+=phase.dx/fps;yaw=turnModelYaw(yaw,phase.target,9*Math.min(1/fps,.05));avatar.position.set(x,0,0);avatar.rotation.y=yaw;
   pool.update(1000+frame*1000/fps);avatar.updateMatrixWorld(true);
   const start=performance.now();system.sync(scene,world,frame*1000/fps,sources);if(frame>=fps*1.5)cpu.push(performance.now()-start);
   const panel=(system as any).panels.get('cape');expect(panel).toBeDefined();const bodyId=panel.body.GetID().GetIndexAndSequenceNumber();firstBody??=bodyId;expect(bodyId).toBe(firstBody);
   const points:T.Vector3[]=panel.vertices.map((v:any)=>new T.Vector3(v.mPosition.GetX(),v.mPosition.GetY(),v.mPosition.GetZ()));
   for(const point of points)expect(point.toArray().every(Number.isFinite)).toBe(true);
   const index=Array.from(panel.mesh.geometry.index.array) as number[],signature=JSON.stringify(index);
   if(!indexSignature)indexSignature=signature;expect(signature).toBe(indexSignature);
   const pins=sampleClothFrame(sources,data.attachment)!;maxPinErrorM=Math.max(maxPinErrorM,points[0].distanceTo(pins.right),points[panel.columns-1].distanceTo(pins.left));
   const triangles:T.Vector3[][]=[];const boxes:T.Box3[]=[],normals:T.Vector3[]=[];let degenerate=false;
   for(let j=0;j<index.length;j+=3){const a=points[index[j]],b=points[index[j+1]],c=points[index[j+2]],cross=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a));
    const area=cross.length()/2;if(frame===0)baselineAreas.push(area);const ratio=area/baselineAreas[j/3];minAreaRatio=Math.min(minAreaRatio,ratio);if(ratio<.02){degenerate=true;peakDegenerate??={frame,phase:phase.name,triangle:j/3,ratio};}
    triangles.push([a,b,c]);boxes.push(new T.Box3().setFromPoints([a,b,c]));normals.push(cross.normalize());
   }
   if(frame===0){const map=new Map<string,any>();for(let j=0;j<index.length;j+=3)for(let e=0;e<3;e++){const a=index[j+e],b=index[j+(e+1)%3],key=[a,b].sort((a,b)=>a-b).join(',');const entry=map.get(key)??{a,b,length:points[a].distanceTo(points[b]),faces:[]};entry.faces.push(j/3);map.set(key,entry);}edges=[...map.values()];}
   let opposite=false;for(const edge of edges){const ratio=points[edge.a].distanceTo(points[edge.b])/edge.length;if(ratio>maxEdgeRatio){maxEdgeRatio=ratio;peakEdge={frame,phase:phase.name,ratio,edge:[edge.a,edge.b]};}
    if(edge.faces.length===2&&normals[edge.faces[0]].dot(normals[edge.faces[1]])<-.8)opposite=true;}
   if(opposite)foldedNeighborFrames++;if(degenerate)degenerateFrames++;
   if(frame%samplePeriod===0){let intersect=false;
    outer:for(let a=0;a<triangles.length;a++)for(let b=a+1;b<triangles.length;b++){
     if([index[a*3],index[a*3+1],index[a*3+2]].some(v=>[index[b*3],index[b*3+1],index[b*3+2]].includes(v))||!boxes[a].intersectsBox(boxes[b]))continue;
     const point=crossing(triangles[a],triangles[b]);if(point){intersect=true;firstSelfIntersection??={frame,phase:phase.name,triangles:[a,b],point:point.toArray()};break outer;}}
    if(intersect)selfIntersectionFrames++;
   }
   const inverse=avatar.quaternion.clone().invert(),local=points.map(v=>v.clone().sub(avatar.position).applyQuaternion(inverse));
   for(const point of local)maxDistanceM=Math.max(maxDistanceM,point.distanceTo(pins.rootLocalLeft.clone().add(pins.rootLocalRight).multiplyScalar(.5)));
   if(frame%samplePeriod===0){if(previous&&phase.name==='settle'&&i>=fps*2.5)settleMotion.push(Math.max(...local.map((v,j)=>v.distanceTo(previous![j])))/(samplePeriod/fps));previous=local;}
  }
 }
 expect(system.diagnostics().created).toBe(1);expect(maxPinErrorM).toBeLessThan(.001);
 cpu.sort((a,b)=>a-b);const result={variant,body,tier,fps,repeats,frames:frame,indicesChanged:false,allPositionsFinite:true,selfIntersectionSamplePeriodFrames:samplePeriod,selfIntersectionFrames,firstSelfIntersection,degenerateFrames,peakDegenerate,foldedNeighborFrames,minAreaRatio,maxEdgeRatio,peakEdge,maxDistanceM,maxPinErrorM,settleMaxVertexSpeedMps:Math.max(...settleMotion),cpuP95Ms:cpu[Math.floor(cpu.length*.95)],diagnostics:system.diagnostics(),stabilityPassed:maxEdgeRatio<3&&maxDistanceM<1&&Math.max(...settleMotion)<.3,foldQualityPassed:selfIntersectionFrames===0&&degenerateFrames===0&&minAreaRatio>.1&&maxEdgeRatio<2};results.push(result);console.log(JSON.stringify(result));
 if(process.env.LATERAL_STRICT==='1'){
  expect(result.stabilityPassed).toBe(true);
 }
 if(process.env.LATERAL_REQUIRE_NO_FOLDS==='1')expect(result.foldQualityPassed).toBe(true);
 }finally{system.dispose();pool.dispose(scene);}
});
