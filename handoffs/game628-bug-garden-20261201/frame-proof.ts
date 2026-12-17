import {Frustum,Matrix4,Raycaster,Sphere,Vector3,type Camera,type Mesh,type Object3D,type Scene} from 'three';

export type Point={x:number;y:number;z:number};
const frustum=new Frustum(),matrix=new Matrix4(),sphere=new Sphere(),eye=new Vector3();
const ray=new Raycaster(),target=new Vector3(),direction=new Vector3();
const identities=['player',...Array.from({length:30},(_,i)=>'resident-'+String(i+1).padStart(2,'0'))];
let cameraReady=false;
let frame=0;
let last={frame:0,width:0,height:0,models:[] as string[],frustum:[] as string[],visible:[] as string[]};
let samples:typeof last[]=[];
let recording=false;
let fullVisibility=false;

export function inView(p:Point,extra=0){
  if(!cameraReady)return false;
  sphere.center.set(p.x,p.y+.82,p.z);sphere.radius=.98+extra;
  return frustum.intersectsSphere(sphere);
}
export function observeFrames(enabled:boolean){
  recording=enabled;fullVisibility=enabled;samples=[];
}
export const currentFrame=()=>last;
export const sampledFrames=()=>samples.slice();

function occluded(object:Object3D,scene:Scene){
  let solid=0;
  for(const y of [.39,.94,1.42]){
    target.setFromMatrixPosition(object.matrixWorld);target.y+=y;
    direction.subVectors(target,eye);
    ray.set(eye,direction.clone().normalize());ray.far=Math.max(0,direction.length()-.17);
    const hits=ray.intersectObjects(scene.children,true);
    const blocked=hits.some(hit=>{
      const mesh=hit.object as Mesh;
      if(!mesh.isMesh)return false;
      for(let part:Object3D|null=mesh;part;part=part.parent)
        if(part===object||!part.visible)return false;
      const material=Array.isArray(mesh.material)?mesh.material[hit.face?.materialIndex??0]:mesh.material;
      return !!material&&(!material.transparent||material.opacity>=.85)&&material.depthWrite;
    });
    if(blocked)solid++;
  }
  return solid===3;
}
/** Executed after the actual main render. The lease cap is checked from all mounted person bodies, even outside the lens. */
export function recordTownFrame(instance:(id:string)=>Object3D|undefined,cam:Camera,scene:Scene,width:number,height:number){
  matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(matrix);
  eye.setFromMatrixPosition(cam.matrixWorld);
  cameraReady=true;
  const models:string[]=[],projected:string[]=[],visible:string[]=[];
  for(const id of identities){
    const obj=instance(id);
    if(!obj?.visible)continue;
    models.push(id);
    target.setFromMatrixPosition(obj.matrixWorld);
    if(!inView(target))continue;
    projected.push(id);
    if(!fullVisibility||!occluded(obj,scene))visible.push(id);
  }
  last={frame:++frame,width,height,models,frustum:projected,visible};
  if(recording&&samples.length<12000)samples.push(last);
}
