import {Matrix4,Quaternion,Vector3} from 'three';
import {solveTwoBone} from './apollo-two-bone.mjs';

const rad = Math.PI / 180;
const clearance = .002;
const samples = [0, .15, .3, .45, .6, .75, .9, 1];
const worldPos = node => node.getWorldPosition(new Vector3());
const worldRot = node => node.getWorldQuaternion(new Quaternion());
function setWorld(node, rotation){
  node.quaternion.copy(worldRot(node.parent).invert().multiply(rotation));
  node.updateWorldMatrix(false,true);
}
function aim(node, child, target){
  const start = worldPos(node);
  const rotation = new Quaternion().setFromUnitVectors(
    worldPos(child).sub(start).normalize(), target.clone().sub(start).normalize());
  setWorld(node, rotation.multiply(worldRot(node)));
}

export function bindBodyArmIK(model,{envelopeWidth}={}){
  const byName = name => model.getObjectByName(name);
  const shirt = byName('shirt-body');
  const hulls = ['shirt-body','apron-front'].map(byName).filter(mesh=>mesh?.isMesh);
  const arms = ['Left','Right'].map(side=>{
    const joints = ['Shoulder','UpperArm','LowerArm','Hand'].map(name=>byName(side+name));
    const meshes = ['forearm','wrist','hand'].map(name=>byName(side+'-'+name));
    if(joints.some(node=>!node)||meshes.some(node=>!node?.isMesh))throw Error('Incomplete '+side+' arm rig');
    const [shoulder,upper,elbow,wrist]=joints;
    if(upper.parent!==shoulder||elbow.parent!==upper||wrist.parent!==elbow)throw Error('Invalid '+side+' arm parent chain');
    return {side,joints,meshes,previous:{pole:0,shoulder:0}};
  });
  if(!shirt?.isMesh)throw Error('Missing shirt-body envelope');
  for(const mesh of hulls)mesh.geometry.computeBoundingBox();
  const torsoWidth=shirt.geometry.boundingBox.getSize(new Vector3()).x*shirt.getWorldScale(new Vector3()).x;
  const poleLimit=((envelopeWidth??torsoWidth)<.40?30:65)*rad;
  const signedGap = meshes => {
    let gap = .02;
    const local = new Matrix4(), p = new Vector3(), dims = new Vector3();
    for(const hull of hulls){
      if(!hull.visible)continue;
      const inverse = hull.matrixWorld.clone().invert();
      const box = hull.geometry.boundingBox;
      hull.getWorldScale(dims);
      for(const mesh of meshes){
        local.multiplyMatrices(inverse,mesh.matrixWorld);
        const vertices = mesh.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++){
          p.fromBufferAttribute(vertices,i).applyMatrix4(local);
          const distance = Math.max(
            Math.max(box.min.x-p.x,p.x-box.max.x)*dims.x,
            Math.max(box.min.y-p.y,p.y-box.max.y)*dims.y,
            Math.max(box.min.z-p.z,p.z-box.max.z)*dims.z);
          gap=Math.min(gap,distance);
        }
      }
    }
    return gap;
  };
  return function apply({enabled=true,dt=1/60,reset=false}={}){
    const torsoRotation=worldRot(shirt);
    return arms.map(arm=>{
      const {side,joints,meshes}=arm;
      const [shoulder,upper,elbow,wrist]=joints;
      const rest=joints.map(node=>node.quaternion.clone());
      const baseShoulder=worldRot(shoulder), wristRotation=worldRot(wrist);
      const target=worldPos(wrist), baseElbow=worldPos(elbow), baseUpper=worldPos(upper);
      const outward=new Vector3(side==='Left'?1:-1,0,0).applyQuaternion(torsoRotation);
      const before=signedGap(meshes);
      const pinnedHandGap=signedGap([meshes[2]]);
      if(reset)arm.previous={pole:0,shoulder:0};
      function restore(){
        joints.forEach((node,i)=>node.quaternion.copy(rest[i]));
        shoulder.updateWorldMatrix(false,true);
      }
      function tryPose(pole, shoulderAngle){
        restore();
        if(!pole&&!shoulderAngle)return {gap:before,wristMm:0,wristDeg:0};
        if(shoulderAngle){
          const axis=new Vector3(0,0,1).applyQuaternion(torsoRotation);
          const q=new Quaternion().setFromAxisAngle(axis,shoulderAngle*rad*(side==='Left'?1:-1));
          setWorld(shoulder,q.multiply(baseShoulder));
        }
        const start=worldPos(upper), line=target.clone().sub(start).normalize();
        const radial=baseElbow.clone().sub(baseUpper);
        radial.addScaledVector(line,-radial.dot(line));
        const projected=outward.clone().addScaledVector(line,-outward.dot(line));
        if(projected.lengthSq()<1e-8)return null;
        if(radial.lengthSq()<1e-8)return null;
        radial.normalize();projected.normalize();
        const theta=Math.atan2(line.dot(radial.clone().cross(projected)),radial.dot(projected));
        const bounded=Math.max(-poleLimit,Math.min(poleLimit,theta))*pole;
        const guide=start.clone().add(radial.applyAxisAngle(line,bounded));
        const result=solveTwoBone(start,worldPos(elbow),worldPos(wrist),target,guide);
        if(!result?.reachable)return null;
        aim(upper,elbow,result.mid);
        aim(elbow,wrist,result.end);
        setWorld(wrist,wristRotation);
        return {gap:signedGap(meshes),wristMm:worldPos(wrist).distanceTo(target)*1000,
          wristDeg:worldRot(wrist).angleTo(wristRotation)/rad};
      }
      let preferred={pole:0,shoulder:0,gap:before};
      const achievable=Math.min(clearance,pinnedHandGap);
      if(enabled&&before<achievable-.0005){
        search: for(const shoulderAngle of [0,2,4,6]){
          for(const pole of samples){
            const result=tryPose(pole,shoulderAngle);
            if(!result)continue;
            if(result.gap>preferred.gap+.00015)preferred={pole,shoulder:shoulderAngle,gap:result.gap};
            if(result.gap>=achievable-.0005)break search;
          }
        }
      }
      const slew=(a,b,step)=>a+Math.max(-step,Math.min(step,b-a));
      const pole=enabled?slew(arm.previous.pole,preferred.pole,3*dt):0;
      const shoulderAngle=enabled?slew(arm.previous.shoulder,preferred.shoulder,24*dt):0;
      let result=tryPose(pole,shoulderAngle);
      if(!result || result.gap<before-.0002){
        restore();
        result={gap:before,wristMm:0,wristDeg:0};
        arm.previous={pole:0,shoulder:0};
      }else arm.previous={pole,shoulder:shoulderAngle};
      return {side,before,after:result.gap,wristMm:result.wristMm,wristDeg:result.wristDeg,
        pole:arm.previous.pole,shoulderDeg:arm.previous.shoulder,limited:enabled&&result.gap<0,pinnedHandGap,
        elbowMm:worldPos(elbow).distanceTo(baseElbow)*1000};
    });
  };
}
