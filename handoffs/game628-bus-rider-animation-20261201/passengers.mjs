import { Box3, Euler, Quaternion } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Low-floor seats with room for shoes ahead of the cushion. The player's seat 008 stays free.
const seats = ['seat_cushion003','seat_cushion002',
  'seat_cushion007','seat_cushion005','seat_cushion'];
const looks = [
  {coat:0x945542,trousers:0x302936,hair:0x462a25,skin:0xc28159,cap:false},
  {coat:0x346c79,trousers:0x2c3747,hair:0x2a2321,skin:0x94573e,cap:true},
  {coat:0x82659e,trousers:0x302842,hair:0x594031,skin:0xe2a477,cap:false},
  {coat:0xc89453,trousers:0x345359,hair:0x3a2e28,skin:0xb6724e,cap:true},
  {coat:0x517894,trousers:0x43433a,hair:0x817469,skin:0xd18a61,cap:false},
  {coat:0x99677b,trousers:0x35404a,hair:0x322323,skin:0xb67c53,cap:true},
];

function randomFrom(seed){
  return ()=>{
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/0x100000000;
  };
}

function shuffle(values,random){
  const ordered=values.slice();
  for(let i=ordered.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [ordered[i],ordered[j]]=[ordered[j],ordered[i]];
  }
  return ordered;
}

function stylePassenger(model,look){
  const materials = new Map();
  model.traverse(node=>{
    if(!node.isMesh)return;
    const {name}=node;
    if(/^(backpack|strap)/.test(name)||(!look.cap&&name.startsWith('cap-'))){
      node.visible=false;
      return;
    }
    const color=/shirt|sleeve|forearm|^cap-/.test(name)?look.coat
      : /trouser|thigh|knee|calf/.test(name)?look.trousers
      : /hair|fringe|brow/.test(name)?look.hair
      : /head|^ear|nose|arm-upper|wrist|hand/.test(name)?look.skin
      : null;
    if(color===null)return;
    if(!materials.has(node.material))materials.set(node.material,new Map());
    const variants=materials.get(node.material);
    if(!variants.has(color)){
      const material=node.material.clone();
      material.color.setHex(color);
      variants.set(color,material);
    }
    node.material=variants.get(color);
  });
}

export function makePassengers({vehicle,bus,source,bindFeet,placeFeet,solveArms,seed}){
  const random=randomFrom(seed);
  const chosen=shuffle(seats,random).slice(0,3+Math.floor(random()*3));
  const outfits=shuffle(looks,random);
  return chosen.map((id,i)=>{
    const cushion=new Box3().setFromObject(bus.getObjectByName(id),true);
    const x=(cushion.min.x+cushion.max.x)/2,z=(cushion.min.z+cushion.max.z)/2;
    const rider=clone(source);
    rider.name='bus-passenger-'+id;
    stylePassenger(rider,outfits[i]);
    const width=.90+random()*.10, height=.91+random()*.07;
    // Keep the rig uniformly scaled for the leg solve; vary torso cut separately.
    rider.scale.multiplyScalar(height);
    rider.getObjectByName('shirt-body').scale.x*=width;
    rider.position.set(x,source.position.y*height,z+.04);
    rider.rotation.set(0,0,0);
    vehicle.add(rider);
    rider.updateMatrixWorld(true);
    rider.position.y+=cushion.max.y-new Box3().setFromObject(rider.getObjectByName('trouser-seat'),true).min.y;
    rider.updateMatrixWorld(true);
    const feet=bindFeet(rider,true);
    const reached=placeFeet(feet,[[x+.103,.40,z+.37,0],[x-.103,.40,z+.37,0]]);
    const arms=solveArms(rider)();
    const head=rider.getObjectByName('Head');
    return {id,reached,arms,head,start:head.quaternion.clone(),
      phase:random()*Math.PI*2,turn:new Quaternion(),euler:new Euler()};
  });
}

export function animatePassengers(passengers,t){
  for(const {head,start,phase,turn,euler} of passengers){
    euler.set(.024*Math.sin(t*.93+phase),.14*Math.sin(t*.64+phase),0);
    head.quaternion.copy(start).multiply(turn.setFromEuler(euler));
  }
}
