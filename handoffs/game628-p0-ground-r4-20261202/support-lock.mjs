import {Quaternion,Vector3} from 'three';
import {solveTwoBone} from '../game628-cat-turn-20261121/apollo-two-bone.mjs';
import {bindShoe} from '../game628-player-foot-ik-v1/transition-candidate/heel-contact.mjs';

const position=node=>node.getWorldPosition(new Vector3());
const rotation=node=>node.getWorldQuaternion(new Quaternion());
const up=new Vector3(0,1,0);
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function stanceRemaining(clip,phase,side){
  if(clip==='idle')return Infinity;
  if(!Number.isFinite(phase))return 0;
  if(clip==='walk'){
    if(side===0)return phase>=.607?Math.max(0,1.078-phase):0;
    return phase>=1.307?1.4-phase+.378:Math.max(0,.378-phase);
  }
  const duration=.8333333134651184;
  const strike=side===0?.52:.03;
  return Math.max(0,.37-(phase/duration-strike+1)%1)*duration;
}
function setRotation(node,q){
  node.quaternion.copy(rotation(node.parent).invert().multiply(q));
  node.updateWorldMatrix(false,true);
}
function aim(node,child,goal){
  const pivot=position(node);
  const from=position(child).sub(pivot).normalize();
  const to=goal.clone().sub(pivot).normalize();
  setRotation(node,new Quaternion().setFromUnitVectors(from,to).multiply(rotation(node)));
}

function fixedPoint(points,foot){
  const ranked=points.map(local=>({local,y:local.clone().applyMatrix4(foot.matrixWorld).y}));
  ranked.sort((a,b)=>a.y-b.y);
  const bank=ranked.filter(p=>p.y<=ranked[0].y+.002);
  const center=bank.reduce((sum,p)=>sum.add(p.local),new Vector3()).multiplyScalar(1/bank.length);
  return bank.reduce((best,p)=>p.local.distanceToSquared(center)<best.local.distanceToSquared(center)?p:best).local;
}

export function bindSupportLock({model,shoes}){
  const legs=['Left','Right'].map((side,i)=>{
    const foot=model.getObjectByName(side+'Foot');
    const lower=foot.parent,upper=lower.parent;
    const shoe=bindShoe(foot,shoes[i]);
    return {shoe,upper,lower,foot,points:[fixedPoint(shoe.heel,foot),fixedPoint(shoe.front,foot)],
      anchor:null,saved:null,lastContact:null,carryAge:null};
  });
  let previousRoot,previousClip;
  return {
    restore(){
      for(const leg of legs){
        if(!leg.saved)continue;
        [leg.upper,leg.lower,leg.foot].forEach((node,i)=>node.quaternion.copy(leg.saved[i]));
        leg.upper.updateWorldMatrix(false,true);
        leg.saved=null;
      }
    },
    sample(clip,phase,enabled,{continueContact=false,dt=0}={}){
      model.updateWorldMatrix(true,true);
      const root=position(model),ground=root.y;
      const move=previousRoot?root.distanceTo(previousRoot):0;
      previousRoot=root.clone();
      const valid=/^(idle|walk|run)$/.test(clip)&&Math.abs(ground)<.025;
      const reset=!valid||move>.28;
      const intoRun=previousClip==='walk'&&clip==='run';
      previousClip=clip;
      const info=legs.map((leg,side)=>{
        const {shoe,foot,upper,lower,points}=leg;
        const measure=()=>points.map(p=>p.clone().applyMatrix4(foot.matrixWorld));
        const before=measure();
        const heights=[shoe.heel,shoe.front].map(group=>Math.min(...group.map(p=>p.clone().applyMatrix4(foot.matrixWorld).y))-ground);
        const remaining=stanceRemaining(clip,phase,side);
        const authored=remaining>0;
        const flat=authored&&heights.every(y=>y>=-.006&&y<=.012)&&Math.abs(heights[0]-heights[1])<.010;
        const lowest=heights[0]<=heights[1]?0:1;
        if(intoRun&&continueContact&&!reset&&leg.lastContact){
          leg.anchor=leg.lastContact;
          leg.carryAge=0;
        }else if(leg.carryAge!==null&&(!continueContact||clip!=='run'||reset)){
          leg.carryAge=null;
        }
        const pointHeights=before.map(p=>p.y-ground);
        if(leg.carryAge!==null){
          leg.carryAge+=dt;
          if(!leg.anchor||leg.carryAge>.18||heights[leg.anchor.index]>.025
              ||pointHeights[leg.anchor.index]>.044)leg.carryAge=null;
        }
        const inherited=leg.carryAge!==null;
        if(reset||(!authored&&!inherited))leg.anchor=null;
        // Only the outgoing world-space pivot can carry into the jog blend.
        // For regular walk retain the rolling edge until it leaves the pavement.
        let index=leg.anchor?.index;
        if(index!==undefined&&!inherited&&heights[index]>.018){leg.anchor=null;index=undefined;}
        if(index===undefined&&authored&&!reset&&heights[lowest]>=-.006&&heights[lowest]<=.008){
          index=lowest;
          leg.anchor={index,point:before[index].clone(),yaw:model.rotation.y};
        }
        let reachLimited=false;
        if((enabled||inherited)&&leg.anchor){
          const weight=inherited?Math.max(0,Math.min(1,(.025-heights[index])/.013, (.044-pointHeights[index])/.023))
            :Math.max(0,Math.min(1,(.018-heights[index])/.010,remaining/.055));
          const ankle=position(foot), hip=position(upper), knee=position(lower), q=rotation(foot);
          // Keep planted yaw when the body changes direction, preserving the animated pitch.
          const yawCorrection=Math.max(-.95,Math.min(.95,angle(leg.anchor.yaw,model.rotation.y)))*weight;
          const maxReach=hip.distanceTo(knee)+knee.distanceTo(ankle);
          function targetAt(amount){
            const yawDelta=new Quaternion().setFromAxisAngle(up,yawCorrection*amount);
            const pivot=before[index].clone().sub(ankle).applyQuaternion(yawDelta).add(ankle);
            const slide=leg.anchor.point.clone().sub(pivot);
            slide.y=0;
            slide.clampLength(0,.19).multiplyScalar(weight*amount);
            return {target:ankle.clone().add(slide),yawDelta};
          }
          let {target,yawDelta}=targetAt(1);
          if(hip.distanceTo(target)>maxReach){
            reachLimited=true;
            let low=0,high=1;
            for(let i=0;i<8;i++){
              const mid=(low+high)*.5;
              if(hip.distanceTo(targetAt(mid).target)<=maxReach-.00005)low=mid;
              else high=mid;
            }
            ({target,yawDelta}=targetAt(low));
          }
          if(target.distanceToSquared(ankle)>1e-8||Math.abs(yawDelta.y)>1e-5){
            const result=solveTwoBone(hip,knee,ankle,target,knee);
            if(result?.reachable){
              leg.saved=[upper,lower,foot].map(node=>node.quaternion.clone());
              aim(upper,lower,result.mid);
              aim(lower,foot,result.end);
              setRotation(foot,yawDelta.multiply(q));
            }
          }
        }
        const after=measure();
        leg.lastContact=clip==='walk'&&authored&&index!==undefined&&heights[index]<=.012
          &&pointHeights[index]<=.021?{index,point:after[index].clone(),yaw:model.rotation.y}:null;
        return {before:before.map(p=>p.toArray()),after:after.map(p=>p.toArray()),
          edgeHeight:heights,pointHeight:pointHeights,authored,flat,edge:index??null,reachLimited,inherited};
      });
      return {root:root.toArray(),ground,yaw:model.rotation.y,feet:info};
    },
  };
}
