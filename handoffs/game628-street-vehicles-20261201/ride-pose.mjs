import { Group, Quaternion, Vector3, Box3 } from 'three';
import { solveTwoBone } from '../game628-cat-turn-20261121/apollo-two-bone.mjs';
import { vehiclesFor } from './bicycle.ts';

const bikes = new WeakMap();
const riders = new WeakMap();
const saved = new WeakMap();
const pos = node => node.getWorldPosition(new Vector3());
const quat = node => node.getWorldQuaternion(new Quaternion());
const point = (x, y, z) => new Vector3(x, y, z);
const footRest = [
  new Quaternion(-.01345989, .51986014, .85385918, -.02210779),
  new Quaternion(.01346063, .51986003, .85385922, .02210841),
];

function pivot(parent, center, meshes) {
  const group = new Group();
  group.position.copy(center);
  parent.add(group);
  group.updateWorldMatrix(true, false);
  for (const mesh of meshes) group.attach(mesh);
  return group;
}

function bindBike(model) {
  const node = name => model.getObjectByName('bicycle' + name);
  const parts = Array.from(model.children);
  const front = parts.filter(part => part.name.startsWith('bicyclefront_') || part === node('lug01'));
  const rear = parts.filter(part => part.name.startsWith('bicyclerear_'));
  if (!front.length || !rear.length || !node('pedal') || !node('grip1')) return;
  const fork = pivot(model, point(.36, .76, 0), [
    ...front, node('frame05'), node('handlebar'), node('handle_stem'), node('grip1'), node('grip-1'),
    ...parts.filter(part => part.name.startsWith('bicyclebasket')),
  ]);
  const frontWheel = pivot(fork, point(.17, -.45, 0), front);
  const rearWheel = pivot(model, point(-.53, .31, 0), rear);
  const pedal = node('pedal'), arm = node('crank_arm');
  const pedals = [pedal, pedal.clone(false)], arms = [arm, arm.clone(false)];
  model.add(pedals[1], arms[1]);
  const localCenter = mesh => model.worldToLocal(new Box3().setFromObject(mesh).getCenter(new Vector3()));
  const grips = [node('grip-1'), node('grip1')].map(mesh =>
    fork.worldToLocal(new Box3().setFromObject(mesh).getCenter(new Vector3())));
  const pedalOffset = localCenter(pedal).sub(pedal.position);
  const armOffset = localCenter(arm).sub(arm.position);
  const armRotation = arm.quaternion.clone();
  return { fork, frontWheel, rearWheel, pedals, arms, grips, pedalOffset, armOffset, armRotation };
}

function setRotation(node, desired) {
  node.quaternion.copy(quat(node.parent).invert().multiply(desired));
  node.updateWorldMatrix(false, true);
}

function aim(node, child, destination) {
  const origin = pos(node);
  const from = pos(child).sub(origin).normalize();
  const to = destination.clone().sub(origin).normalize();
  setRotation(node, new Quaternion().setFromUnitVectors(from, to).multiply(quat(node)));
}

function solve(chain, target, pole, orientation) {
  const [upper, lower, end] = chain;
  const result = solveTwoBone(pos(upper), pos(lower), pos(end), target, pole);
  if (!result) return Infinity;
  aim(upper, lower, result.mid);
  aim(lower, end, result.end);
  if (orientation) setRotation(end, orientation);
  return pos(end).distanceTo(target);
}

function bindRider(model) {
  const hip = model.getObjectByName('Hips'), spine = model.getObjectByName('Spine');
  const neck = model.getObjectByName('Neck');
  const legs = ['Left', 'Right'].map(side => {
    const end = model.getObjectByName(side + 'Foot');
    return [end.parent.parent, end.parent, end];
  });
  const arms = ['Left', 'Right'].map(side => {
    const end = model.getObjectByName(side + 'Hand');
    return [end.parent.parent, end.parent, end];
  });
  model.updateWorldMatrix(true,true);
  const solePoints=['Left','Right'].map((side,i)=>{
    const sole=model.getObjectByName(side+'-sole');
    if(!sole?.isMesh)return [];
    const inverse=legs[i][2].matrixWorld.clone().invert();
    const vertices=sole.geometry.getAttribute('position');
    return Array.from({length:vertices.count},(_,n)=>
      new Vector3().fromBufferAttribute(vertices,n).applyMatrix4(sole.matrixWorld).applyMatrix4(inverse));
  });
  return { hip, spine, neck, legs, arms, solePoints, nodes: [hip, spine, neck, ...legs.flat(), ...arms.flat()] };
}

export function restoreRidePose(model) {
  const pose = saved.get(model);
  if (!pose) return;
  for (const { node, position, rotation } of pose) {
    node.position.copy(position);
    node.quaternion.copy(rotation);
  }
  saved.delete(model);
}

function bindNewBike(model){
  const get=name=>model.getObjectByName(name);
  const fork=get('steering'),frontWheel=get('frontWheel'),rearWheel=get('rearWheel');
  const grips=[get('grip0'),get('grip1')];
  if(!fork||!frontWheel||!rearWheel||grips.some(g=>!g))return;
  return {fork,frontWheel,rearWheel,grips};
}

export function drawBicycle(world, getModel, player) {
  for(const state of vehiclesFor(world.root??world)){
    const bikeModel=getModel(state.profile.id);
    if(bikeModel)drawVehicle(state,bikeModel,player);
  }
}
function drawVehicle(state,bikeModel,player){
  let rig = bikes.get(bikeModel);
  const isBike=state.profile.kind==='bicycle';
  if (!rig) {
    rig = isBike?bindBike(bikeModel):bindNewBike(bikeModel);
    if (!rig) return;
    bikes.set(bikeModel, rig);
  }
  if (state.mounted && player) {
    bikeModel.position.x = player.position.x;
    bikeModel.position.z = player.position.z;
    bikeModel.rotation.y = state.heading - Math.PI / 2;
  }
  if(!isBike){drawPoweredOrKick(state,bikeModel,player,rig);return;}
  rig.fork.rotation.y = state.steer;
  rig.frontWheel.rotation.z = rig.rearWheel.rotation.z = -state.wheelDistance / .31;
  const angle = -state.distance * 2 * Math.PI / 3.2 + .3;
  const pedals = [-1, 1].map((side, i) => {
    const phase = angle + i * Math.PI;
    const dx = Math.cos(phase) * .102, dy = Math.sin(phase) * .102;
    const pad = point(-.02 + dx, .34 + dy, side * .105);
    rig.pedals[i].position.copy(pad).sub(rig.pedalOffset);
    const q = new Quaternion().setFromAxisAngle(point(0, 0, 1), phase + .3985);
    rig.arms[i].quaternion.copy(q).multiply(rig.armRotation);
    const center = point(-.02 + dx / 2, .34 + dy / 2, side * .048);
    rig.arms[i].position.copy(center).sub(rig.armOffset.clone().applyQuaternion(q));
    return pad;
  });
  bikeModel.updateWorldMatrix(true, true);
  if (!state.mounted||!player) return;
  restoreRidePose(player);
  let rider = riders.get(player);
  if (!rider) {
    rider = bindRider(player);
    riders.set(player, rider);
  }
  saved.set(player, rider.nodes.map(node => ({
    node, position: node.position.clone(), rotation: node.quaternion.clone(),
  })));
  player.rotation.set(0, state.heading, 0);
  const seat = bikeModel.localToWorld(point(-.145, 1.004, 0));
  rider.hip.position.copy(rider.hip.parent.worldToLocal(seat));
  rider.hip.updateWorldMatrix(false, true);
  const sideAxis = point(1, 0, 0).applyQuaternion(quat(player));
  const forwardLean = new Quaternion().setFromAxisAngle(sideAxis, .99 + .24 * Math.abs(state.steer));
  setRotation(rider.spine, forwardLean.multiply(quat(rider.spine)));
  const keepHeadUp = new Quaternion().setFromAxisAngle(sideAxis, -.67);
  setRotation(rider.neck, keepHeadUp.multiply(quat(rider.neck)));
  const footErrors = rider.legs.map((chain, i) => {
    const pad = pedals[i].clone().add(point(-.075, .08, 0));
    const knee = bikeModel.localToWorld(point(.39, .74, pad.z * 1.45));
    return solve(chain, bikeModel.localToWorld(pad), knee, quat(player).multiply(footRest[i]));
  });
  const handErrors = rider.arms.map((chain, i) => {
    const grip = rig.fork.localToWorld(rig.grips[i].clone());
    const elbow = bikeModel.localToWorld(point(.04, .96, i === 0 ? -.37 : .37));
    return solve(chain, grip, elbow);
  });
  state.poseErrors = { feet: footErrors, hands: handErrors };
}

function drawPoweredOrKick(state,model,player,rig){
  const scooter=state.profile.kind==='scooter';
  rig.fork.rotation.y=state.steer;
  rig.frontWheel.rotation.z=rig.rearWheel.rotation.z=-state.wheelDistance/(scooter?.112:.27);
  model.updateWorldMatrix(true,true);
  if(!state.mounted||!player)return;
  restoreRidePose(player);
  let rider=riders.get(player);
  if(!rider){
    rider=bindRider(player);
    riders.set(player,rider);
  }
  saved.set(player,rider.nodes.map(node=>({
    node,position:node.position.clone(),rotation:node.quaternion.clone(),
  })));
  player.rotation.set(0,state.heading,0);
  player.updateWorldMatrix(true,true);
  const phase=state.pushing?state.kickPhase:0;
  const flex=scooter?Math.sin(Math.PI*phase)**2:0;
  const seat=model.localToWorld(scooter?point(.022,.97-.16*flex,-.013):point(-.12,1.00,0));
  rider.hip.position.copy(rider.hip.parent.worldToLocal(seat));
  rider.hip.updateWorldMatrix(false,true);
  const axis=point(1,0,0).applyQuaternion(quat(player));
  const lean=(scooter?.17+.18*flex:.70)+Math.abs(state.steer)*.16;
  setRotation(rider.spine,new Quaternion().setFromAxisAngle(axis,lean).multiply(quat(rider.spine)));
  setRotation(rider.neck,new Quaternion().setFromAxisAngle(axis,-lean*.48).multiply(quat(rider.neck)));
  const footErrors=rider.legs.map((chain,i)=>{
    const side=i===0?-1:1;
    let pad=scooter?point(i===0?.09:-.21,.184,side*.075):point(-.015,.3775,side*.16);
    if(scooter&&i===1&&phase>0){
      const smooth=t=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u);};
      const push=Math.max(0,Math.min(1,(phase-.13)/.39));
      const blend=smooth(phase/.13)*(1-smooth((phase-.52)/.48));
      const moving=point(.19-.59*push,.004,.255);
      if(phase<.13)moving.y+=.18*(1-smooth(phase/.13));
      if(phase>.52)moving.y+=.16*smooth((phase-.52)/.42);
      pad=pad.lerp(moving,blend);
    }
    const knee=model.localToWorld(point(pad.x+.24,scooter?.66:.76,side*.25));
    const orientation=quat(player).multiply(footRest[i]);
    const ankleScale=chain[2].getWorldScale(new Vector3()).x;
    const lower=rider.solePoints[i].length?Math.min(...rider.solePoints[i].map(local=>
      local.clone().multiplyScalar(ankleScale).applyQuaternion(orientation).y)):-.085;
    const target=model.localToWorld(pad);
    target.y-=lower;
    return solve(chain,target,knee,orientation);
  });
  const handErrors=rider.arms.map((chain,i)=>solve(chain,pos(rig.grips[i]),
    model.localToWorld(point(scooter?.08:.025,1.09,i===0?-.40:.40))));
  state.poseErrors={feet:footErrors,hands:handErrors};
}
