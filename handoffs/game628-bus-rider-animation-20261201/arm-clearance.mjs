import { Matrix4, Quaternion, Vector3 } from 'three';

const LEAD = .008;
const MAX_SWING = Math.PI * 22 / 180;
const MAX_ELBOW_SWING = Math.PI / 12;
const lateral = new Vector3(1,0,0);
const clampUnit = x => Math.max(0,Math.min(1,x));

export function bindArmClearance(model) {
  const torso = model.getObjectByName('shirt-body');
  torso.geometry.computeBoundingBox();
  const hull = torso.geometry.boundingBox;
  const inverse = new Matrix4();
  const local = new Matrix4();
  const point = new Vector3();
  const axis = new Vector3();
  const outward = new Vector3();
  const lever = new Vector3();
  const jointPoint = new Vector3();
  const contact = new Vector3();
  const rotation = new Quaternion();
  const parent = new Quaternion();
  const turn = new Quaternion();
  const world = new Quaternion();
  const arms = ['Left','Right'].map((side,i) => ({
    sign:1-i*2,
    upper:model.getObjectByName(side+'UpperArm'),
    lower:model.getObjectByName(side+'LowerArm'),
    meshes:['forearm','wrist','hand'].map(part=>model.getObjectByName(side+'-'+part)),
  }));

  return function resolve(enabled = true) {
    inverse.copy(torso.matrixWorld).invert();
    torso.getWorldQuaternion(rotation);

    function gap({sign,meshes}) {
      const edge = sign === 1 ? hull.max.x : -hull.min.x;
      let margin = LEAD;
      for (const mesh of meshes){
        local.multiplyMatrices(inverse,mesh.matrixWorld);
        const points = mesh.geometry.attributes.position;
        for(let i=0;i<points.count;i++){
          point.fromBufferAttribute(points,i).applyMatrix4(local);
          const trim = Math.max(hull.min.y-point.y,point.y-hull.max.y,hull.min.z-point.z,point.z-hull.max.z,0);
          const influence = clampUnit(1-trim/.018);
          const separation = (point.x*sign-edge)*influence + LEAD*(1-influence);
          if(separation<margin){
            margin=separation;
            contact.copy(point).applyMatrix4(torso.matrixWorld);
          }
        }
      }
      return margin;
    }
    return arms.map(arm=>{
      const before = gap(arm);
      let after = before, swing = 0, elbowSwing = 0;
      if(enabled){
        const {upper,lower,sign}=arm;
        function rotateOut(joint,angle){
          joint.parent.getWorldQuaternion(parent).invert();
          joint.getWorldQuaternion(world);
          outward.copy(lateral).multiplyScalar(sign).applyQuaternion(rotation);
          lever.copy(contact).sub(joint.getWorldPosition(jointPoint));
          axis.crossVectors(lever,outward);
          if(axis.lengthSq()<1e-8)return false;
          turn.setFromAxisAngle(axis.normalize(),angle);
          joint.quaternion.copy(parent.multiply(turn).multiply(world));
          joint.updateWorldMatrix(false,true);
          return true;
        }
        for(let pass=0;pass<3&&after<LEAD-.0005;pass++){
          const angle=Math.min(MAX_SWING-swing,(LEAD-after)/.24);
          if(angle<=.00001)break;
          const original=upper.quaternion.clone();
          if(!rotateOut(upper,angle))break;
          const corrected=gap(arm);
          if(corrected<after){
            upper.quaternion.copy(original);
            upper.updateWorldMatrix(false,true);
            break;
          }
          swing+=angle;
          after=corrected;
        }
        if(after<-.001){
          elbowSwing=Math.min(MAX_ELBOW_SWING,(LEAD-after)/.16);
          const original=lower.quaternion.clone();
          const adjusted=rotateOut(lower,elbowSwing);
          const corrected=gap(arm);
          if(!adjusted||corrected<after){
            lower.quaternion.copy(original);
            lower.updateWorldMatrix(false,true);
            elbowSwing=0;
          }else{
            after=corrected;
          }
        }
      }
      return {before,after,swing,elbowSwing};
    });
  };
}
