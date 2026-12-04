import {Quaternion,Vector3,Box3} from 'three';
import {solveTwoBone} from '../game628-cat-turn-20261121/apollo-two-bone.mjs';
import {bindShoe} from '../game628-player-foot-ik-v1/transition-candidate/heel-contact.mjs';

const up=new Vector3(0,1,0);
const point=node=>node.getWorldPosition(new Vector3());
const rotation=node=>node.getWorldQuaternion(new Quaternion());
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
const box=new Box3();
const zero=new Vector3();
function setWorld(node,q){
  node.quaternion.copy(rotation(node.parent).invert().multiply(q));
  node.updateWorldMatrix(false,true);
}
function aim(node,child,to){
  const origin=point(node);
  const q=new Quaternion().setFromUnitVectors(point(child).sub(origin).normalize(),to.clone().sub(origin).normalize());
  setWorld(node,q.multiply(rotation(node)));
}
function applyChains(hip,legs,goals){
  let drop=0;
  for(const [i,leg] of legs.entries()){
    const pivot=point(leg.upper), mid=point(leg.lower), ankle=point(leg.foot);
    const target=goals[i].ankle;
    const reach=pivot.distanceTo(mid)+mid.distanceTo(ankle)-.003;
    const planar=(target.x-pivot.x)**2+(target.z-pivot.z)**2;
    drop=Math.max(drop,pivot.y-target.y-Math.sqrt(Math.max(.03,reach*reach-planar)));
  }
  if(drop>0){
    const center=point(hip);center.y-=Math.min(.075,drop);
    hip.position.copy(hip.parent.worldToLocal(center));
    hip.updateWorldMatrix(false,true);
  }
  return legs.map((leg,i)=>{
    const {upper,lower,foot}=leg, {ankle,q}=goals[i];
    const mid=point(lower);
    const result=solveTwoBone(point(upper),mid,point(foot),ankle,mid);
    if(!result)return false;
    aim(upper,lower,result.mid);
    aim(lower,foot,result.end);
    setWorld(foot,q);
    return result.reachable;
  });
}

export function bindTransitionSteps(contact){
  const {model,hips,shoes}=contact;
  const legs=['Left','Right'].map((side,i)=>{
    const foot=model.getObjectByName(side+'Foot');
    const lower=foot.parent,upper=lower.parent;
    return {foot,upper,lower,shoe:bindShoe(foot,shoes[i])};
  });
  const nodes=[hips,...legs.flatMap(({upper,lower,foot})=>[upper,lower,foot])];
  let saved,last,active,velocity,rest;
  const gait=clip=>clip==='walk'||clip==='run';
  const sampleFeet=()=>legs.map(({foot},i)=>({
    ankle:point(foot),q:rotation(foot),low:box.setFromObject(shoes[i],true).min.y
  }));
  function restTargets(root,heading,speed){
    const yaw=new Quaternion().setFromAxisAngle(up,heading);
    return legs.map((leg,i)=>{
      const offset=rest[i].offset.clone();
      offset.z+=speed*(i===active.swing ? .17 : -.10);
      const ankle=offset.applyQuaternion(yaw).add(root);
      const q=yaw.clone().multiply(rest[i].q);
      const scale=leg.foot.getWorldScale(new Vector3()).x;
      const low=Math.min(...leg.shoe.points.map(p=>p.clone().multiplyScalar(scale).applyQuaternion(q).y));
      ankle.y=root.y-low;
      return {ankle,q};
    });
  }
  return {
    restore(){
      if(!saved)return;
      nodes.forEach((node,i)=>{node.position.copy(saved[i].p);node.quaternion.copy(saved[i].q);});
      hips.updateWorldMatrix(false,true);
      saved=undefined;
    },
    apply(clip,dt,earlyStart=false){
      model.updateWorldMatrix(true,true);
      const root=point(model),yaw=model.rotation.y,source=sampleFeet();
      const eligible=(clip==='idle'||gait(clip))&&Math.abs(root.y)<.025;
      let movement;
      if(last&&dt>0){movement=root.clone().sub(last.root).setY(0);}
      if(!eligible||movement?.length()>.23){last=undefined;active=undefined;velocity=undefined;return;}
      if(clip==='idle'&&!active){
        const inverse=new Quaternion().setFromAxisAngle(up,-yaw);
        rest=source.map(({ankle,q})=>({offset:ankle.clone().sub(root).applyQuaternion(inverse),q:inverse.clone().multiply(q)}));
      }
      if(last&&rest){
        const direction=movement?.length()>.003?movement.clone().normalize():undefined;
        const heading=direction?Math.atan2(direction.x,direction.z):yaw;
        const turning=direction&&velocity&&direction.dot(velocity)<.28;
        const acceptedStart=earlyStart&&clip==='idle'&&last.clip==='idle'&&!active
          &&(movement?.length()??0)>.008&&(movement?.length()??0)<.031&&(last.step??0)<.004;
        const alreadyStarting=earlyStart&&last.clip==='idle'&&(active?.mode==='start'||active?.mode==='turn');
        const starts=acceptedStart||(gait(clip)&&last.clip==='idle'&&!alreadyStarting);
        const mode=clip==='idle'&&gait(last.clip)?'stop'
          :clip==='walk'&&last.clip==='run'?'run-walk'
          :(gait(clip)||acceptedStart)&&turning&&!alreadyStarting?'turn'
          :starts?'start':undefined;
        if(mode){
          const from=last.feet;
          const swing=Math.abs(from[0].low-from[1].low)>.008?Number(from[1].low>from[0].low)
            :Number(from[1].ankle.clone().sub(from[0].ankle).dot(direction??zero)<0);
          active={mode,age:0,from,heading,swing,landings:[],duration:mode==='stop'?.53:mode==='turn'?.34:.29,root:root.clone()};
        }
        if(direction)velocity=direction;
      }
      let result;
      if(active){
        const {mode,from,swing,heading,duration}=active;
        active.age+=dt;
        if(active.age>=duration){active=undefined;}
        else {
          const time=active.age/duration;
          const speed=mode==='stop'?0:Math.min(1.3,(movement?.length()??0)/Math.max(.01,dt));
          // Step toward the final support pose, with time to transfer weight before the second foot moves.
          const targetRoot=mode==='stop'?root:active.root.clone().lerp(root,.6);
          const home=restTargets(targetRoot,heading,speed);
          if(mode==='stop'){
            // Once idle has taken over the mixer, freeze the landing targets.
            // A planted foot must not chase subsequent idle animation.
            const settled=smooth((active.age-.15)/.10);
            if(active.age>=.25&&!active.idleTargets)active.idleTargets=source;
            for(const [i,target] of home.entries()){
              const idle=active.idleTargets?.[i]??source[i];
              target.ankle.lerp(idle.ankle,settled);
              target.q.slerp(idle.q,settled);
            }
          }
          const goals=from.map((foot,i)=>{
            const lift=i===swing?.066:.056;
            const age=i===swing?time/.57:(time-.40)/.58;
            const step=Math.max(0,Math.min(1,age));
            const progress=smooth((step-.16)/.66);
            // Once swing is nearly complete, the landing no longer follows the moving root.
            // For stops the idle pose already supplies its separately frozen endpoint.
            if(earlyStart&&mode!=='stop'&&step>=.82)active.landings[i]??=home[i];
            const target=active.landings[i]??home[i];
            const ankle=foot.ankle.clone().lerp(target.ankle,progress);
            const clearance=Math.sin(step*Math.PI)*lift;
            const q=foot.q.clone().slerp(target.q,progress);
            // Crossfade the rendered joints back only after the recovery step touched down.
            const blend=smooth((time-.89)/.11);
            ankle.lerp(source[i].ankle,blend);
            q.slerp(source[i].q,blend);
            const leg=legs[i],scale=leg.foot.getWorldScale(new Vector3()).x;
            const lowest=Math.min(...leg.shoe.points.map(p=>p.clone().multiplyScalar(scale).applyQuaternion(q).y));
            ankle.y=Math.max(ankle.y,root.y-lowest+clearance*(1-blend));
            return {ankle,q};
          });
          saved=nodes.map(node=>({p:node.position.clone(),q:node.quaternion.clone()}));
          const reach=applyChains(hips,legs,goals);
          result={mode,reach};
        }
      }
      last={root,clip,feet:sampleFeet(),step:movement?.length()??0};
      return result;
    },
  };
}
