import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {World} from '../../src/engine/core/world.js';
import {solveTwoBone} from '../../src/renderer/three/two-bone-ik.js';
import {InverseKinematics} from '../../src/renderer/three/inverse-kinematics.js';
import {createIKTargetResolver} from '../../src/renderer/three/ik-targets.js';
import {SkeletalAttachments} from '../../src/renderer/three/skeletal-attachments.js';
import {BoneSocketPool,rigidFrame} from '../../src/renderer/three/bone-sockets.js';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const pos=(n:T.Object3D)=>n.getWorldPosition(v());
const degrees=T.MathUtils.radToDeg;
const zero=[0,0,0] as const;
const point=(entity:string)=>({entity,offset:zero});
function arm(model:T.Group,tag:string,a=.33,b=.27,y=0){
  const root=new T.Bone(),mid=new T.Bone(),end=new T.Bone();
  root.name=tag+'Root';mid.name=tag+'Mid';end.name=tag+'End';
  root.position.y=y;mid.position.x=a;end.position.x=b;
  model.add(root);root.add(mid);mid.add(end);
  return {root,mid,end};
}
function chain(armature:ReturnType<typeof arm>,entity='goal',weight:any=1,pole=[0,1,0],effectorSocket?:string){
  const {root,mid,end}=armature;
  return {kind:'two-bone',root:root.name,mid:mid.name,end:end.name,target:point(entity),weight,pole,...(effectorSocket?{effectorSocket}:{})};
}
function report(name:string,data:any){console.log('APOLLO_PROBE',name,JSON.stringify(data));}
function isolated(a=.33,b=.27){
  const model=new T.Group(),bones=arm(model,'',a,b),ik=new InverseKinematics();
  const state={target:v(.42,.12,.04) as T.Vector3|undefined};
  const run=(chains:unknown[],params={},dt=1/60,performanceWeights={})=>ik.sync([{id:'actor',model,config:{chains},params,performanceWeights}],{refreshAttachments(){},resolveTarget:()=>state.target?{position:state.target,orientation:new T.Quaternion(),dependencies:[]}:undefined},dt);
  return {...bones,model,ik,state,run};
}
it('pins annulus, full extension and singular pole behavior',()=>{
  const a=v(),b=v(.33),c=v(.6),pole=v(0,1);
  const s=[v(1.2),v(.01),v(.6),v(.599999),v(.6-1e-7),v(.6+1e-7)].map(goal=>{
    const solution=solveTwoBone(a,b,c,goal,pole)!;
    return {requested:goal.x,solved:solution.end.x,bend:solution.mid.y,reachable:solution.reachable};
  });
  const p=[1e-7,1e-11,0,-1e-11,-1e-7].map(z=>solveTwoBone(a,b,c,v(.42),v(.60,0,z))!.mid);
  const defaultRest=solveTwoBone(a,v(.33,0,.03),v(.6),v(.42),v(.6))!.mid;
  const rig=isolated();
  rig.state.target=v(.42);const nativeSteps=[1e-7,1e-11,0,-1e-11,-1e-7].map(z=>{
    rig.run([chain(rig,'goal',1,[.60,0,z])]);
    return {elbow:pos(rig.mid),wrist:pos(rig.end),root:rig.root.quaternion.clone()};
  });
  const nativeJumps=nativeSteps.slice(1).map((n,i)=>({elbow:n.elbow.distanceTo(nativeSteps[i].elbow),wrist:n.wrist.distanceTo(nativeSteps[i].wrist),degrees:degrees(n.root.angleTo(nativeSteps[i].root))}));
  report('geometry',{s,oppositeElbowDistance:p[0].distanceTo(p.at(-1)!),collinearFallback:p[2].toArray(),collinearWithBentRest:defaultRest.toArray(),nativeJumps});
  expect(s[0].solved).toBeCloseTo(.60,14);expect(s[1].solved).toBeCloseTo(.06,14);expect(s[2].bend).toBeLessThan(1e-7);
  expect(solveTwoBone(a,a,c,v(.42),pole)).toBeUndefined();
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const zeroRig=isolated(0,.27);expect(zeroRig.run([chain(zeroRig)]).signature).toContain('rejected');
  expect(zeroRig.root.quaternion.toArray()).toEqual([0,0,0,1]);warn.mockRestore();
  expect(p[0].distanceTo(p.at(-1)!)).toBeGreaterThan(.40);
  expect(nativeSteps.every(n=>n.wrist.distanceTo(v(.42))<1e-7)).toBe(true);
});
it('measures scale ratios, affine parent and socket transform prerequisites',()=>{
  const results=[];
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  for(const [a,b,scale,affine] of [[.24,.22,.65,false],[.33,.27,1,false],[.47,.23,1.35,false],[.33,.27,1,true]] as const){
    const r=isolated(a,b);
    r.model.position.set(3,1.4,-2);r.model.rotation.set(.4,1.1,.3);r.model.scale.setScalar(scale);
    if(affine){r.model.matrixAutoUpdate=false;r.model.matrix.set(2,.4,.1,3,.3,1.2,0,1.4,.1,.3,.7,-2,0,0,0,1);}
    r.model.updateMatrixWorld(true);r.state.target=v((a+b)*.68,.08,.06).applyMatrix4(r.model.matrixWorld);
    const pole=v(0,.5,1).applyMatrix4(r.model.matrixWorld).toArray();
    const sockets=new BoneSocketPool();sockets.sync([{id:'actor',model:r.model,config:{version:1,sockets:{grip:{bone:r.end.name,frame:'bone-local',offset:[.035,0,.012],rotation:[0,.3,.2]}}}}]);
    r.run([chain(r,'goal',1,pole)]);const pointError=pos(r.end).distanceTo(r.state.target);
    const spec=chain(r,'goal',1,pole,'grip');
    const sig=r.ik.sync([{id:'actor',model:r.model,config:{chains:[spec]},params:{}}],{refreshAttachments(){},resolveEffector:sockets.resolve,resolveTarget:()=>({position:r.state.target!,orientation:new T.Quaternion(),dependencies:[]})},0).signature;
    const socket=sockets.resolve('actor','grip')!;const rigid=rigidFrame(socket.matrix);
    const gripError=v().setFromMatrixPosition(socket.matrix).distanceTo(r.state.target), gripAngle=rigid?degrees(rigid.rotation.angleTo(new T.Quaternion())):null;
    results.push({a,b,scale,affine,pointError,gripError,gripAngle,result:JSON.parse(sig)[0][2][0][1]});
    expect(pointError).toBeLessThan(1e-7);expect(sig).toContain(affine?'rejected':'active-effector');
    if(!affine){expect(gripError).toBeLessThan(1e-7);expect(gripAngle).toBeLessThan(.001);}
  }
  warn.mockRestore();report('transforms',results);
});
it('distinguishes target loss from authored fade, tests native mixer blend order and static repetition',()=>{
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const r=isolated(),copy=isolated(),param=chain(r,'goal',{param:'hold',fade:.2});
  const mixer=(model:T.Group)=>{
    const m=new T.AnimationMixer(model);
    for(const [index,blend] of [.35,.65].entries()){
      const q=new T.Quaternion().setFromAxisAngle(v(0,0,1),.30+index*.3);
      const action=m.clipAction(new T.AnimationClip('clip'+index,1,[new T.QuaternionKeyframeTrack('Root.quaternion',[0,1],[0,0,0,1,...q.toArray()])]));
      action.setEffectiveWeight(blend).play();
    }
    return m;
  };
  const a=mixer(r.model),b=mixer(copy.model);
  const step=(hold:boolean,anim=0)=>{r.ik.beginFrame();a.update(anim);b.update(anim);copy.model.updateMatrixWorld(true);return r.run([param],{hold});};
  const target=r.state.target!;
  const entry=[step(true,.4)];for(let i=1;i<12;i++)entry.push(step(true));step(true);
  const locked=pos(r.end),lockedError=locked.distanceTo(target);
  r.state.target=undefined;const missing=step(true);
  const dropout=locked.distanceTo(pos(r.end)),zeroBoneExactly=r.root.quaternion.toArray().every((c,i)=>Object.is(c,copy.root.quaternion.toArray()[i]));
  r.state.target=target;const recovered=step(true),recoverStep=pos(r.end).distanceTo(pos(copy.end));const recoveryResidual=pos(r.end).distanceTo(target);
  for(let i=0;i<14;i++)step(true);
  step(false);const fadeOutFirst=locked.distanceTo(pos(r.end));
  for(let i=0;i<14;i++)step(false);
  const fadeZeroExact=r.root.quaternion.toArray().every((c,i)=>Object.is(c,copy.root.quaternion.toArray()[i]));
  const slot=chain(r,'goal',{source:'performance-slot',slot:'hold'});
  r.run([slot],{},1/60,{hold:1});r.state.target=undefined;
  const slotGone=r.run([slot],{},1/60,{hold:1});r.state.target=target;
  const slotBack=r.run([slot],{},1/60,{hold:1});const slotBackError=pos(r.end).distanceTo(target);
  const fixed=chain(r);const sig=r.run([fixed]).signature;const before=pos(r.end);let maxDrift=0;let signatureChanges=0;
  for(let i=0;i<10000;i++){if(r.run([fixed]).signature!==sig)signatureChanges++;maxDrift=Math.max(maxDrift,pos(r.end).distanceTo(before));}
  report('temporal',{lockedError,dropout,zeroBoneExactly,recoverStep,recoveryResidual,fadeOutFirst,fadeZeroExact,missing:missing.signature.includes('missing-target'),recovered:recovered.signature.includes('active'),slotGone:slotGone.signature.includes('missing-target'),slotBack:slotBack.signature.includes('active'),slotBackError,signatureChanges,maxDrift});
  expect(dropout).toBeGreaterThan(.1);expect(recoverStep).toBeGreaterThan(0);expect(recoveryResidual).toBeGreaterThan(.1);expect(zeroBoneExactly&&fadeZeroExact).toBe(true);expect(slotBackError).toBeLessThan(1e-7);expect(signatureChanges).toBe(0);expect(maxDrift).toBe(0);warn.mockRestore();
});
function propFixture(count:number,extraBones:number){
  const ik=new InverseKinematics(),attachments=new SkeletalAttachments(),pool=new BoneSocketPool();
  const modelMap=new Map<string,T.Object3D>(),world=new World(),inputs:any[]=[],bindings:any[]=[],socketInputs:any[]=[];
  let frame=attachments.sync([],modelMap,pool.resolve),refreshes=0,visits=0;
  const scene=new T.Scene();
  for(let i=0;i<count;i++){
    const id='actor'+i,propId='rod'+i,goalId='goal'+i,goal2='goalB'+i, model=new T.Group(),prop=new T.Group(),guide=new T.Group(),guideB=new T.Group();
    const right=arm(model,'R',.33,.27,.14),left=arm(model,'L',.31,.25,-.14);
    for(let j=0;j<extraBones;j++){const b=new T.Bone();b.name='extra'+j;model.add(b);}
    const traverse=model.traverse.bind(model);model.traverse=(visitor)=>traverse(n=>{visits++;visitor(n);});
    model.position.z=i*1.5;guide.position.set(.38,.19,i*1.5+.09);guideB.position.set(.32,.31,i*1.5-.07);
    scene.add(model,prop,guide,guideB);
    for(const [key,object] of [[id,model],[propId,prop],[goalId,guide],[goal2,guideB]] as const)modelMap.set(key,object);
    const socket=(bone:T.Bone)=>({bone:bone.name,frame:'bone-local',offset:[.03,0,0],rotation:[...zero]});
    socketInputs.push({id,model,config:{version:1,sockets:{primary:socket(right.end),support:socket(left.end)}}});
    const config={type:'Attach3D',parentId:id,socket:'primary',offset:[0,-.18,0],rot:zero};
    world.createEntity(propId);world.addComponent(propId,config);bindings.push({id:propId,object:prop,config});
    const driver=chain(right,goalId,1,[.2,.5,i*1.5],'primary'),support=chain(left,propId,1,[0,-1,i*1.5],'support');
    inputs.push({id,model,config:{chains:[driver,support]},params:{},driver,support,guide,guideB,goal2,right,left,prop});
  }
  const refreshAttachments=()=>{refreshes++;frame=attachments.sync(bindings,modelMap,pool.resolve);};
  const run=()=>{pool.sync(socketInputs);refreshAttachments();const sig=ik.sync(inputs,{refreshAttachments,resolveEffector:pool.resolve,resolveTarget:createIKTargetResolver(world,modelMap,new Map(),new Map(),()=>frame.hidden,pool.resolve)},1/60).signature;refreshAttachments();return sig;};
  return {inputs,pool,run,counts:()=>({refreshes,visits})};
}
it('measures rod socket order, overlap and self-chase through native attachments',()=>{
  const f=propFixture(1,0),r=f.inputs[0],warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const error=()=>({main:v().setFromMatrixPosition(f.pool.resolve(r.id,'primary')!.matrix).distanceTo(pos(r.guide)),support:v().setFromMatrixPosition(f.pool.resolve(r.id,'support')!.matrix).distanceTo(pos(r.prop)),supportDeg:degrees(rigidFrame(f.pool.resolve(r.id,'support')!.matrix)!.rotation.angleTo(rigidFrame(r.prop.matrixWorld)!.rotation))});
  const forwardSig=f.run(),forward=error();
  r.config.chains=[r.support,r.driver];const reverseSig=f.run(),reverse=error();
  r.config.chains=[r.driver,r.support,{...r.driver,target:point(r.goal2)}];const overlapSig=f.run(),overlap=error();
  r.config.chains=[r.driver,{...r.driver,target:r.support.target}];const selfSig=f.run(),self=error();
  report('ordered-rod',{forward,reverse,overlap,self,forwardStatuses:JSON.parse(forwardSig)[0][2],reverseStatuses:JSON.parse(reverseSig)[0][2],overlapStatuses:JSON.parse(overlapSig)[0][2],selfStatuses:JSON.parse(selfSig)[0][2]});
  expect(forward.main).toBeLessThan(1e-7);expect(forward.support).toBeLessThan(1e-7);expect(reverse.support).toBeGreaterThan(.1);
  expect(overlap.support).toBeGreaterThan(.1);expect(overlapSig.match(/active-effector/g)?.length).toBe(3);expect(selfSig).toContain('missing-target');warn.mockRestore();
});
it('profiles CPU only, 72 extra bones and two active socket chains plus one rod per actor',()=>{
  const out=[];
  for(const actors of [1,4,8,16]){
    const f=propFixture(actors,72);
    const warmSignature=f.run();
    expect((warmSignature.match(/active-effector/g)??[]).length).toBe(2*actors);
    for(let j=0;j<80;j++)f.run();
    const start=f.counts(),times=[];
    for(let j=0;j<150;j++){const t=performance.now();f.run();times.push(performance.now()-t);}
    const final=f.counts();times.sort((a,b)=>a-b);
    out.push({actors,p50:times[74],p95:times[142],refreshesPerFrame:(final.refreshes-start.refreshes)/150,traversalVisitsPerFrame:(final.visits-start.visits)/150});
  }
  report('cpu-ms',out);
  expect(out.map(r=>r.refreshesPerFrame)).toEqual([4,10,18,34]);
},120000);
it('measures strict grip rollback at reach boundary and an endpoint control',()=>{
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{}),r=isolated(.33,.27);
  const sockets=new BoneSocketPool();sockets.sync([{id:'actor',model:r.model,config:{version:1,sockets:{grip:{bone:r.end.name,frame:'bone-local',offset:[.03,0,0],rotation:[0,0,0]}}}}]);
  const goal=(reach:number)=>v(reach*Math.cos(.5)+.03,reach*Math.sin(.5),0);
  const config=chain(r,'goal',1,[0,0,1],'grip');
  const out=[.599,.600,.601].map(distance=>{
    const target=goal(distance);
    const signature=r.ik.sync([{id:'actor',model:r.model,params:{},config:{chains:[config]}}],{refreshAttachments(){},resolveTarget:()=>({position:target,orientation:new T.Quaternion(),dependencies:[]}),resolveEffector:sockets.resolve},1/60).signature;
    const hand=v().setFromMatrixPosition(sockets.resolve('actor','grip')!.matrix);
    return {distance,gripError:hand.distanceTo(target),hand:hand.toArray(),status:JSON.parse(signature)[0][2][0][1]};
  });
  const jump=v(...out[2].hand).distanceTo(v(...out[0].hand));
  report('grip-boundary',{out,jump});
  expect(out[0].status).toBe('active-effector');expect(out[2].status).toBe('rejected');expect(jump).toBeGreaterThan(.2);warn.mockRestore();
});
