import {
  BufferGeometry,CylinderGeometry,Float32BufferAttribute,Group,Line,LineBasicMaterial,Mesh,MeshStandardMaterial,Matrix4,
  RingGeometry,SphereGeometry,Vector3,ConeGeometry,
} from 'three';

const presenters=new WeakMap();
const traces=new WeakMap();
const up=new Vector3(0,1,0);
const releaseAt=.84;
const touchAt=1.38;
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
  return {rod,reel,sections,guides,line,linePoints,bob,ripple,fish,release:null};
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
  if (!hand||!index||!middle||!pinky) return;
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
  const land=phase==='catch' ? ease(t/.85) : 0;
  const water=new Vector3(-.20,-.083,-1.10);
  const shore=new Vector3(-1.29,-.083,.57);
  const endpoint=water.clone().lerp(shore,Math.min(.85,progress*.19));
  endpoint.y += Math.sin(clock*4)*.013;
  const floating=phase==='waiting'||phase==='bite';
  const wave=floating ? (phase==='waiting' ? ease(t/.24) : 1) : 0;
  endpoint.x+=wave*.062*Math.sin(clock*3.1);
  endpoint.z+=wave*.044*Math.cos(clock*2.5);
  endpoint.y+=wave*.046*Math.sin(clock*4.6);
  // Give the float a distinct pull, a moment under water, and a visible return.
  const tugTime=t%.79;
  const tug=phase==='bite' ? ease(tugTime/.15)*(1-ease((tugTime-.26)/.24)) : 0;
  endpoint.y-=.16*tug;
  endpoint.z-=.077*tug;
  if (phase==='fight-struggle'||phase==='strain') endpoint.x += .13*Math.sin(18*clock);
  let payout=1;
  if (cast) {
    // The rig hangs below the tip until release. From that frame on, its flight is independent.
    const carried=tip.clone().add(new Vector3(.07*load,-.28,-.06*load));
    if(t>=releaseAt&&!parts.release) parts.release={point:carried,time:t};
    const launch=parts.release;
    if(launch){
      payout=clamp((t-launch.time)/Math.max(.12,touchAt-launch.time));
      const surface=endpoint.y;
      const flight=payout*(2-payout);
      endpoint.lerpVectors(launch.point,endpoint.clone(),flight);
      const height=launch.point.y-surface;
      // Carry a small upward tangent out of release and settle to the water height.
      endpoint.y=surface+height*(1-ease(payout))+.38*4*payout*(1-payout)**2;
    }else endpoint.copy(carried);
  } else {
    parts.release=null;
  }
  if(phase==='idle') endpoint.copy(tip).y-=.28;
  if (phase==='catch') endpoint.lerp(tip.clone().add(new Vector3(0,-.47,0)),land);
  const active=phase!=='escape';
  parts.line.visible=parts.bob.visible=active;
  parts.fish.visible=phase==='catch'&&land>.12;
  parts.bob.position.copy(endpoint);
  parts.bob.rotation.set(wave*.14*Math.sin(clock*3.8)+.24*tug,0,wave*.16*Math.cos(clock*3.3));
  parts.fish.position.copy(endpoint).add(new Vector3(0,-.17,0));
  parts.fish.rotation.z=Math.sin(t*12)*.14;
  const surfaceContact=phase==='waiting'||phase==='fight-struggle'||(cast&&payout>=1);
  parts.ripple.visible=active && (phase==='bite'||(surfaceContact&&Math.abs(endpoint.y+.083)<.065));
  parts.ripple.position.set(endpoint.x,-.088,endpoint.z);
  parts.ripple.scale.setScalar(1+(t*2%1)*1.0);
  const exit=parts.rod.localToWorld(parts.reel.position.clone());
  [exit,...guidePoints].forEach((point,i)=>parts.linePoints.setXYZ(i,...point.toArray()));
  const tangent=tip.clone().sub(guidePoints.at(-2)).normalize();
  const length=tip.distanceTo(endpoint);
  const slack=cast ? .30*Math.sin(Math.PI*payout) : phase==='fight-struggle' ? .024 : .085;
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
    wrist:wrist.toArray(),knuckle:knuckle.toArray(),bend,payout,float:endpoint.toArray(),line:parts.line.visible,fish:parts.fish.visible});
}
