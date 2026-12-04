import {receiveAt,showAt,lowerAt,dropAt,settleAt,bucketBase,bucketRim,bucketSurface} from './landing.mjs';
import {
  BufferGeometry,CylinderGeometry,Float32BufferAttribute,Group,Line,LineBasicMaterial,Mesh,MeshStandardMaterial,Matrix4,
  RingGeometry,SphereGeometry,Vector3,ConeGeometry,TorusGeometry,DoubleSide,
} from 'three';

const presenters=new WeakMap();
const traces=new WeakMap();
const up=new Vector3(0,1,0);
const releaseAt=.84;
const touchAt=1.38;
const impactDepth=.085;
const impactTime=.065;
const glideDecay=8;
const rodLength=1.50;
const segments=12;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const equipmentMaterial=color=>new MeshStandardMaterial({color,roughness:.68});
function item(parent,geometry,material,position=[0,0,0]) {
  const mesh=new Mesh(geometry,material);
  mesh.position.fromArray(position);
  parent.add(mesh);
  return mesh;
}
function rig(scene) {
  const root=new Group(), rod=new Group();
  scene.add(root); root.add(rod);
  const lacquer=equipmentMaterial(0xbd9756), grip=equipmentMaterial(0x302b26), metal=equipmentMaterial(0x576e67);
  item(rod,new CylinderGeometry(.015,.017,.22,10),grip,[0,-.066,0]);
  const diameter = u => .011*(1-u)**1.2+.0022;
  const sections=Array.from({length:segments},(_,i)=>item(rod,
    new CylinderGeometry(diameter((i+1)/segments),diameter(i/segments),1,10),
    i<9 ? lacquer : grip));
  const reel=item(rod,new CylinderGeometry(.037,.037,.031,16),metal,[.043,-.076,0]);
  reel.rotation.z=Math.PI/2;
  const guides=[2,5,8,12].map(index=>({index,ring:item(rod,new RingGeometry(.006,.010,12),metal)}));
  for (const {ring} of guides) ring.rotation.x=Math.PI/2;
  const lineGeometry=new BufferGeometry();
  const linePoints=new Float32BufferAttribute(new Float32Array(3*(guides.length+26)),3);
  lineGeometry.setAttribute('position',linePoints);
  const line=new Line(lineGeometry,new LineBasicMaterial({color:0xf2dfb9,transparent:true,opacity:.96}));
  line.frustumCulled=false; root.add(line);
  const bob=new Group(); root.add(bob);
  item(bob,new SphereGeometry(.052,14,10),equipmentMaterial(0xf9ecce));
  item(bob,new SphereGeometry(.044,14,10),equipmentMaterial(0xcf4b31),[0,.032,0]);
  const ripple=item(root,new RingGeometry(.16,.173,40),new MeshStandardMaterial({color:0xe9f6e8,transparent:true,opacity:.75,depthWrite:false}));
  ripple.rotation.x=-Math.PI/2;
  const fish=new Group(); root.add(fish);
  const fishMat=equipmentMaterial(0x87a48c);
  const body=item(fish,new SphereGeometry(.09,16,10),fishMat);body.scale.set(.8,2.05,.6);
  item(fish,new ConeGeometry(.085,.125,4),fishMat,[0,-.205,0]).rotation.z=Math.PI;
  item(fish,new SphereGeometry(.013,8,6),grip,[.055,.092,0]);
  item(fish,new SphereGeometry(.013,8,6),grip,[-.055,.092,0]);
  const storedFish=fish.clone();
  storedFish.scale.setScalar(.74);
  root.add(storedFish);
  const bucket=new Group();
  root.add(bucket);
  const walls=equipmentMaterial(0x6a8c85);
  walls.side=DoubleSide;
  item(bucket,new CylinderGeometry(.235,.178,bucketRim,32,1,true),walls,[0,bucketRim/2,0]);
  item(bucket,new CylinderGeometry(.18,.178,.027,32),walls,[0,.014,0]);
  for(const [radius,y] of [[.235,bucketRim],[.197,.14]]){
    item(bucket,new TorusGeometry(radius,.014,8,32),metal,[0,y,0]).rotation.x=Math.PI/2;
  }
  const bucketWater=new MeshStandardMaterial({color:0x4d9c98,roughness:.44,transparent:true,opacity:.78,depthWrite:false});
  item(bucket,new CylinderGeometry(.216,.216,.008,32),bucketWater,[0,bucketSurface,0]);
  const splash=item(bucket,new RingGeometry(.065,.075,32),new MeshStandardMaterial({
    color:0xe5fff7,transparent:true,opacity:.8,depthWrite:false,
  }),[0,bucketSurface+.01,0]);
  splash.rotation.x=-Math.PI/2;
  return {rod,reel,sections,guides,line,linePoints,bob,ripple,fish,storedFish,bucket,splash,release:null,drop:null};

}
export function readFishingView(world) {return traces.get(world.root ?? world);}

export function drawFishing(scene,world,model,camera) {
  if (!model) return;
  const flow=world.getComponent('fishing-flow','GameFlow');
  if (!flow) return;
  let parts=presenters.get(scene);
  if (!parts) {parts=rig(scene);presenters.set(scene,parts);}
  const phase=flow.current,t=(flow.elapsed ?? 0)/60, clock=world.getVersion()/60;
  const progress=world.getComponent('fishing-progress','Resource')?.current ?? 0;
  const hand=model.getObjectByName('RightHand');
  const index=model.getObjectByName('RightHandIndex1');
  const middle=model.getObjectByName('RightHandMiddle1');
  const pinky=model.getObjectByName('RightHandPinky1');
  const leftHand=model.getObjectByName('LeftHand');
  const leftKnuckle=model.getObjectByName('LeftHandMiddle1');
  if (!hand||!index||!middle||!pinky||!leftHand||!leftKnuckle) return;
  model.updateWorldMatrix(true,true);
  const wrist=hand.getWorldPosition(new Vector3());
  const knuckle=middle.getWorldPosition(new Vector3());
  const palmForward=knuckle.clone().sub(wrist).normalize();
  const thumbSide=index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
  const outward=new Vector3().crossVectors(palmForward,thumbSide).normalize();
  const grasp=wrist.clone().lerp(knuckle,.80).addScaledVector(outward,.013);
  const clockedHand=palmForward.clone().addScaledVector(thumbSide,.44).normalize();
  const side=outward.clone().negate();
  const normal=new Vector3().crossVectors(side,clockedHand).normalize();
  parts.rod.position.copy(grasp);
  parts.rod.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side,clockedHand,normal));
  parts.rod.updateMatrixWorld(true);

  const cast=phase==='casting', sinceRelease=t-releaseAt;
  const load=cast ? ease((t-.51)/.23)*(1-ease((t-.75)/.13)) : 0;
  const rebound=cast ? ease(sinceRelease/.035)*(1-ease(sinceRelease/.29))*Math.cos(sinceRelease*28) : 0;
  const strain=phase==='fight-struggle'||phase==='strain' ? .045*Math.sin(clock*20) : 0;
  const bend=-.135*load+.098*rebound+strain;
  const spine=u=>new Vector3(0,rodLength*u-Math.abs(bend)*.08*u**3,bend*u**2.4);
  for(let i=0;i<segments;i++){
    const a=spine(i/segments), b=spine((i+1)/segments);
    const section=parts.sections[i];
    section.position.copy(a).lerp(b,.5);
    section.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
    section.scale.y=a.distanceTo(b)+.001;
  }
  for(const {index,ring} of parts.guides) ring.position.copy(spine(index/segments)).x+=.017;
  const guidePoints=parts.guides.map(({ring})=>parts.rod.localToWorld(ring.position.clone()));
  const tip=guidePoints.at(-1);

  const water=new Vector3(-.20,-.083,-1.10);
  const shore=new Vector3(-1.29,-.083,.57);
  const endpoint=water.clone().lerp(shore,Math.min(.85,progress*.19));
  const floating=phase==='waiting'||phase==='bite';
  // Store the contact time on the cast's clock so the transition to waiting never restarts the float.
  if(cast && t<releaseAt) parts.release=null;
  if(!cast && !floating) parts.release=null;
  const carried=tip.clone().add(new Vector3(.07*load,-.28,-.06*load));
  if(cast && t>=releaseAt && !parts.release){
    const direction=water.clone().sub(carried);
    direction.y=0;
    const duration=Math.max(.12,touchAt-t);
    const glideSpeed=.72;
    parts.release={
      point:carried,time:t,contactClock:clock-t+touchAt,duration,
      drift:direction.clone().normalize().multiplyScalar(glideSpeed/glideDecay),
      landingSlope:Math.min(1,glideSpeed*duration/Math.max(.01,direction.length())),
    };
  }
  const launch=parts.release;
  const payout=cast && launch ? clamp((t-launch.time)/launch.duration) : cast ? 0 : 1;
  const surfaceContact=(cast&&payout>=1)||floating;
  const waterAge=launch&&surfaceContact ? Math.max(0,clock-launch.contactClock) : 0;
  const wave=surfaceContact ? (launch ? ease((waterAge-.12)/.24) : 1) : 0;
  endpoint.y+=Math.sin(clock*4)*.013;
  if(surfaceContact && launch){
    endpoint.addScaledVector(launch.drift,1-Math.exp(-glideDecay*waterAge));
    const impact=waterAge/impactTime;
    endpoint.y-=impactDepth*impact*Math.exp(1-impact);
  }
  endpoint.x+=wave*.062*Math.sin(clock*3.1);
  endpoint.z+=wave*.044*Math.cos(clock*2.5);
  endpoint.y+=wave*.046*Math.sin(clock*4.6);
  // Give the float a distinct bite, a moment under water, and a visible return.
  const tugTime=t%.79;
  const tug=phase==='bite' ? ease(tugTime/.15)*(1-ease((tugTime-.26)/.24)) : 0;
  endpoint.y-=.16*tug;
  endpoint.z-=.077*tug;
  if (phase==='fight-struggle'||phase==='strain') endpoint.x += .13*Math.sin(18*clock);
  if(cast && !launch) endpoint.copy(carried);
  if(cast && launch && payout<1){
    const surface=endpoint.y, air=1-payout;
    const flight=1-air*((1-launch.landingSlope)*air+launch.landingSlope);
    endpoint.lerpVectors(launch.point,endpoint.clone(),flight);
    const height=launch.point.y-surface;
    endpoint.y=surface+height*(1-ease(payout))+.38*4*payout*air**2
      +(impactDepth*Math.E/impactTime)*launch.duration*payout**2*air;
  }
  if(phase==='idle') endpoint.copy(tip).y-=.28;
  const catching=phase==='catch';
  const leftGrip=leftHand.getWorldPosition(new Vector3()).lerp(leftKnuckle.getWorldPosition(new Vector3()),.72);
  const bucket=parts.bucket;
  bucket.position.copy(model.localToWorld(new Vector3(...bucketBase)));
  const inBucket=bucket.position.clone().add(new Vector3(0,bucketSurface-.10,0));
  const caught=world.getComponent('fishing-caught','Resource')?.current ?? 0;
  const lift=catching ? ease(t/receiveAt) : 0;
  const handFish=leftGrip.clone().add(new Vector3(0,-.145,0));
  const hookFish=endpoint.clone().lerp(handFish,lift);
  const active=phase!=='escape';
  if(catching){
    // Once the left hand has the fish, the right-hand line hangs from its own tip.
    const freeBob=tip.clone().add(new Vector3(0,-.29,0));
    endpoint.copy(hookFish).y+=.145;
    endpoint.lerp(freeBob,ease((t-receiveAt)/.27));
  }
  parts.line.visible=parts.bob.visible=active;
  let landing='none';
  const fish=parts.fish;
  fish.visible=catching&&t>=.12&&t<settleAt;
  fish.rotation.set(0,Math.atan2(tip.x-grasp.x,tip.z-grasp.z),0);
  if(catching && t<dropAt){
    parts.drop=null;
    landing=t<receiveAt?'lift':t<showAt?'raise':t<lowerAt?'show':'lower';
    fish.position.copy(hookFish);
    fish.rotateZ(.24*ease((t-receiveAt)/.26)*(1-ease((t-lowerAt)/.55))+.045*Math.sin(t*17));
  }else if(catching){
    parts.drop??=handFish;
    const fall=clamp((t-dropAt)/(settleAt-dropAt));
    landing=fall>=1?'stored':'drop';
    fish.position.copy(parts.drop).lerp(inBucket,fall**2);
    fish.rotateZ(.55*fall);
  }else{
    parts.drop=null;
  }
  const storedCount=caught-(catching&&t<settleAt?1:0);
  parts.storedFish.visible=storedCount>0;
  parts.storedFish.position.copy(inBucket);
  parts.storedFish.rotation.set(.35,.45,Math.PI/2);
  const splashAge=t-settleAt;
  parts.splash.visible=catching&&splashAge>=0&&splashAge<.34;
  parts.splash.scale.setScalar(1+Math.max(0,splashAge)*5);
  parts.splash.material.opacity=.8*(1-clamp(splashAge/.34));
  parts.bob.position.copy(endpoint);
  parts.bob.rotation.set(wave*.14*Math.sin(clock*3.8)+.24*tug,0,wave*.16*Math.cos(clock*3.3));
  parts.ripple.visible=active && (surfaceContact||phase==='fight-struggle');
  parts.ripple.position.set(endpoint.x,-.088,endpoint.z);
  parts.ripple.scale.setScalar(1+((surfaceContact&&launch ? waterAge : t)*2%1));
  const exit=parts.rod.localToWorld(parts.reel.position.clone());
  [exit,...guidePoints].forEach((point,i)=>parts.linePoints.setXYZ(i,...point.toArray()));
  const tangent=tip.clone().sub(guidePoints.at(-2)).normalize();
  const length=tip.distanceTo(endpoint);
  const slack=surfaceContact&&launch ? .085*ease(waterAge/.18) : cast ? .30*Math.sin(Math.PI*payout) : phase==='fight-struggle' ? .024 : .085;
  for(let i=1;i<=25;i++){
    const u=i/25,p=tip.clone().lerp(endpoint,u);
    const lead=cast ? .30*length*Math.sin(Math.PI*payout)*u*(1-u)**2 : 0;
    p.addScaledVector(tangent,lead);
    p.y+= Math.sin(Math.PI*u)*(slack*2*Math.sin(Math.PI*payout)-slack);
    parts.linePoints.setXYZ(guidePoints.length+i,p.x,p.y,p.z);
  }
  parts.linePoints.needsUpdate=true;
  camera.updateMatrixWorld(true);
  const tipInFrame=tip.clone().project(camera);
  traces.set(world.root ?? world,{phase,hand:grasp.toArray(),grip:parts.rod.position.toArray(),tip:tip.toArray(),
    tipInFrame:Math.abs(tipInFrame.x)<1 && Math.abs(tipInFrame.y)<1,
    wrist:wrist.toArray(),knuckle:knuckle.toArray(),bend,payout,float:endpoint.toArray(),line:parts.line.visible,fish:parts.fish.visible,landing,
    leftGrip:leftGrip.toArray(),fishPosition:fish.position.toArray(),bucket:bucket.position.toArray(),storedCount});
}
