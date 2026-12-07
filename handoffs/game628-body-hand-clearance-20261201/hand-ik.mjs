import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { solveTwoBone } from '../../src/renderer/three/two-bone-ik.ts';

const margin = .003;
const rad = Math.PI / 180;
const shifts = [0, .025, .05, .075, .1, .13, .17, .21];
const elbows = [0, .5, 1];
const shoulders = [0, 6, 12];
const optimum = {shift:0, elbow:0, shoulder:0};
const position = node => node.getWorldPosition(new Vector3());
const rotation = node => node.getWorldQuaternion(new Quaternion());
const toward = (from, to, amount) => from + Math.sign(to - from) * Math.min(amount, Math.abs(to - from));

function setRotation(node, desired) {
  node.quaternion.copy(rotation(node.parent).invert().multiply(desired));
  node.updateWorldMatrix(false, true);
}

function aim(node, child, target) {
  const root = position(node);
  const from = position(child).sub(root).normalize();
  const to = target.clone().sub(root).normalize();
  setRotation(node, new Quaternion().setFromUnitVectors(from, to).multiply(rotation(node)));
}

export function bindBodyArmIK(model) {
  const find = name => model.getObjectByName(name);
  const torso = find('shirt-body');
  const hulls = ['shirt-body', 'apron-front'].map(find).filter(node => node?.isMesh);
  const arms = ['Left', 'Right'].map(side => {
    const joints = ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'].map(name => find(side + name));
    const regions = ['forearm','wrist','hand'].map(name => find(side + '-' + name));
    if (regions.some(mesh => !mesh?.isMesh) || joints.some((node, index) => !node || (index > 0 && node.parent !== joints[index - 1]))) {
      throw Error('Unsupported Game 628 arm: ' + side);
    }
    return {side, joints, regions, last: {shift:0, elbow:0, shoulder:0}};
  });
  if (!torso?.isMesh) throw Error('Missing Game 628 torso');
  const hullSpace = hulls.map(hull => {
    const vertices=hull.geometry.attributes.position;
    const points=Array.from({length:vertices.count},(_,i)=>new Vector3().fromBufferAttribute(vertices,i));
    const planes=[];
    for (const {normal,constant} of new ConvexHull().setFromPoints(points).faces) {
      if(planes.some(plane=>plane.normal.dot(normal)>.999 && Math.abs(plane.constant-constant)<.0001))continue;
      planes.push({normal,constant,world:normal.clone(),factor:1});
    }
    return {inverse:new Matrix4(), planes};
  });
  const point = new Vector3(), transform = new Matrix4(), normalMatrix=new Matrix3();
  let animatedPose;

  const restore = () => {
    if (!animatedPose) return;
    for (const [i, arm] of arms.entries()) {
      for (const [j, joint] of arm.joints.entries()) joint.quaternion.copy(animatedPose[i][j]);
      arm.joints[0].updateWorldMatrix(false, true);
    }
    animatedPose = undefined;
  };

  function gap(regions) {
    let result = .03;
    for (const [i, hull] of hulls.entries()) {
      if (!hull.visible) continue;
      const {inverse,planes} = hullSpace[i];
      for (const mesh of regions) {
        transform.multiplyMatrices(inverse, mesh.matrixWorld);
        const vertices = mesh.geometry.attributes.position;
        for (let j = 0; j < vertices.count; j++) {
          point.fromBufferAttribute(vertices, j).applyMatrix4(transform);
          let signed=-Infinity;
          for (const plane of planes) {
            signed = Math.max(signed, (plane.normal.dot(point) - plane.constant) * plane.factor);
            if (signed >= result) break;
          }
          result = Math.min(result, signed);
        }
      }
    }
    return result;
  }

  function apply({enabled = true, dt = 1 / 60, reset = false, held = []} = {}) {
    model.updateWorldMatrix(true, true);
    animatedPose = arms.map(arm => arm.joints.map(joint => joint.quaternion.clone()));
    hulls.forEach((hull, i) => {
      hullSpace[i].inverse.copy(hull.matrixWorld).invert();
      normalMatrix.getNormalMatrix(hull.matrixWorld);
      for (const plane of hullSpace[i].planes) {
        plane.world.copy(plane.normal).applyMatrix3(normalMatrix);
        plane.factor=1/plane.world.length();
      }
    });
    const chest = rotation(torso);
    const lateral = position(arms[0].joints[1]).sub(position(arms[1].joints[1]));
    const axis = new Vector3(1,0,0).applyQuaternion(chest);
    if (lateral.dot(axis)<0) axis.negate();
    return arms.map((arm,i) => {
      const {side, joints, regions} = arm;
      const [shoulder, upper, elbow, hand] = joints;
      const [,,palm] = regions;
      const rest = animatedPose[i];
      const baseWrist = position(hand), baseElbow = position(elbow);
      const baseWristRotation = rotation(hand), baseShoulderRotation = rotation(shoulder);
      const outward = axis.clone().multiplyScalar(i === 0 ? 1 : -1);
      const baseGap = gap(regions), basePalm = gap([palm]);
      const nil = optimum;
      if (reset || !enabled || held.includes(side)) arm.last = nil;

      function resetArm() {
        joints.forEach((node, j) => node.quaternion.copy(rest[j]));
        shoulder.updateWorldMatrix(false, true);
      }

      function pose(params) {
        resetArm();
        if (!params.shift && !params.elbow && !params.shoulder) return {whole:baseGap,palm:basePalm};
        if (params.shoulder) {
          const spin = new Vector3(0,0,1).applyQuaternion(chest);
          const drop = position(upper).sub(position(shoulder));
          const direction = spin.clone().cross(drop).dot(outward);
          const turn = new Quaternion().setFromAxisAngle(spin, Math.sign(direction || 1)*params.shoulder*rad);
          setRotation(shoulder, turn.multiply(baseShoulderRotation));
        }
        const start = position(upper);
        const target = baseWrist.clone().addScaledVector(outward,params.shift);
        const line = target.clone().sub(start).normalize();
        const native = baseElbow.clone().sub(start);
        native.addScaledVector(line,-native.dot(line));
        const outer = outward.clone().addScaledVector(line,-outward.dot(line));
        if (native.lengthSq()>1e-8 && outer.lengthSq()>1e-8 && params.elbow) {
          native.normalize(); outer.normalize();
          const angle = Math.atan2(line.dot(native.clone().cross(outer)),native.dot(outer));
          native.applyAxisAngle(line,Math.max(-1.35,Math.min(1.35,angle))*params.elbow);
        }
        const solved = solveTwoBone(start, position(elbow), position(hand), target, start.clone().add(native));
        if (!solved) return;
        aim(upper,elbow,solved.mid);
        aim(elbow,hand,solved.end);
        setRotation(hand,baseWristRotation);
        return {whole:gap(regions),palm:gap([palm])};
      }

      let candidate = nil;
      let best = {whole:baseGap,palm:basePalm};
      const free=enabled && !held.includes(side);
      const score=result=>Math.min(margin,result.whole)+3*Math.min(margin,result.palm);
      if (free && baseGap<margin) {
        findClearance: for (const shift of shifts) {
          for (const angle of shoulders) for (const pole of elbows) {
            const params = {shift,elbow:pole,shoulder:angle};
            const result = pose(params);
            if (!result) continue;
            if (result.whole>=baseGap-.0002 && score(result)>score(best)+.0002) {candidate=params;best=result;}
            if (result.whole>=margin) break findClearance;
          }
        }
      }
      const requested = reset?{...candidate}:{
        shift:toward(arm.last.shift,candidate.shift,.85*dt),
        elbow:toward(arm.last.elbow,candidate.elbow,6*dt),
        shoulder:toward(arm.last.shoulder,candidate.shoulder,70*dt),
      };
      const last = arm.last;
      let current = pose(requested);
      if (free && current && current.palm<margin && best.palm>current.palm+.001) {
        current=pose(candidate);
        Object.assign(requested,candidate);
      }
      if (!current || current.whole<baseGap-.0002) {
        arm.last=nil; current=pose(nil);
      } else arm.last=requested;
      return {side,before:baseGap,after:current.whole,handBefore:basePalm,handAfter:current.palm,
        wristMm:position(hand).distanceTo(baseWrist)*1000,wristDeg:rotation(hand).angleTo(baseWristRotation)/rad,
        elbowMm:position(elbow).distanceTo(baseElbow)*1000,shoulderDeg:arm.last.shoulder,
        shift:arm.last.shift,stepMm:Math.abs(last.shift-arm.last.shift)*1000};
    });
  }
  return Object.assign(apply,{restore});
}
