import {bindTransitionSteps} from './transition-steps.mjs';
import {bindSupportLock} from './support-lock.mjs';
import {Box3,Vector3} from 'three';
import {bindSoles,restoreSolePose,groundMixedPose} from '../game628-backstreet-camera-20261127/sole-contact.ts';
import {FootTransition} from '../game628-player-foot-ik-v1/transition-candidate/transition.mjs';
import {lowerVisibleSoleEdges} from '../game628-player-foot-ik-v1/transition-candidate/sole-edge.mjs';
import {keepRunAboveGround} from '../game628-player-run-20261126/run-ground.mjs';

export const isP0Model = key => /^street-player-performances-martial(?:\.face-v1-[0-2]{4}|\.v2\.[0-2][0-2][01][01](?:\.[0-9a-z]{1,2})+)?$/.test(key??'');
const flags=new URLSearchParams(location.search);
const parent=window.parent===window||!document.referrer?undefined:new URL(document.referrer);
const flag=name=>flags.get(name)==='1'||(parent?.origin===location.origin&&parent.searchParams.get(name)==='1');
const observe=flag('sole-probe');
const probe=flag('ground-r3-probe');
const enabled=!flag('ground-r3-off');
const r4=!flag('ground-r4-off');
const flatStreet=(point,key)=>key?.startsWith('street-player-performances-martial.v2.0110.')
  && Math.abs(point.y)<.025 && ((point.z>=.2&&point.z<=3.7)||(point.z>=-17.5&&point.z<=-11.7));
const baseline=flag('sole-baseline');
const box=new Box3(), center=new Vector3();

export function attachP0(model){
  const contact=bindSoles(model);
  if(!contact)return null;
  model.updateWorldMatrix(true,true);
  const planner=bindTransitionSteps(contact);
  const support=bindSupportLock(contact);
  let previous;
  const transition=new FootTransition(contact,'balanced-stop');
  const restoreSoleEdges=baseline?undefined:lowerVisibleSoleEdges(contact);
  return {
    restore(){support.restore();planner.restore();transition.restore();restoreSolePose(contact);},
    advance(clip,action,mixer,dt,key){
      const current=model.getWorldPosition(new Vector3());
      const step=previous?Math.hypot(current.x-previous.x,current.z-previous.z):0;
      previous=current;
      if(!enabled||!action||!flatStreet(current,key)||!(clip==='walk'||clip==='run')||step>.23){
        mixer.update(dt);return;
      }
      const duration=action.getClip().duration;
      const stride=clip==='run'?1.777065664841465:.015369101474231043*60*duration;
      action.time=(action.time+step/stride*duration)%duration;
      const previousRate=action.timeScale;
      action.timeScale=0;
      mixer.update(dt);
      action.timeScale=previousRate;
    },
    dispose(){this.restore();restoreSoleEdges?.();},
    apply(clip,dt,phase,modelKey){
      if(!baseline){
        groundMixedPose(contact,clip,true,false);
        if(clip==='run'){
          model.updateWorldMatrix(true,true);
          keepRunAboveGround(contact);
        }
      }
      const active=enabled&&!baseline&&flatStreet(model.getWorldPosition(new Vector3()),modelKey);
      const recovery=planner.apply(active?clip:'outside',dt,r4);
      const trace=baseline||active?undefined:transition.apply(clip,dt,observe,phase);
      const row=support.sample(clip,phase,active&&!recovery&&clip==='walk',
        {continueContact:r4&&active&&!recovery,dt});
      if(probe)window.dispatchEvent(new CustomEvent('game628:support-r2',{
        detail:{...row,clip,phase,modelKey,recovery,time:performance.now(),enabled,r4},
      }));
      if(!observe)return;
      model.updateWorldMatrix(true,true);
      const ground=model.matrixWorld.elements[13];
      const feet=contact.shoes.map(shoe=>{
        box.setFromObject(shoe,true);
        box.getCenter(center);
        return [center.x,box.min.y-ground,center.z];
      });
      window.dispatchEvent(new CustomEvent('game628:p0-contact',{
        detail:{modelKey,clip,phase,mode:trace?.mode,feet,yaw:model.rotation.y,time:performance.now()},
      }));
    },
  };
}
