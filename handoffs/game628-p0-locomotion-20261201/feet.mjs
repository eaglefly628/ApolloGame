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
const baseline=flag('sole-baseline');
const box=new Box3(), center=new Vector3();

export function attachP0(model){
  const contact=bindSoles(model);
  if(!contact)return null;
  model.updateWorldMatrix(true,true);
  const transition=new FootTransition(contact,'balanced-stop');
  const restoreSoleEdges=baseline?undefined:lowerVisibleSoleEdges(contact);
  return {
    restore(){transition.restore();restoreSolePose(contact);},
    dispose(){this.restore();restoreSoleEdges?.();},
    apply(clip,dt,phase,modelKey){
      if(!baseline){
        groundMixedPose(contact,clip,true,false);
        if(clip==='run'){
          model.updateWorldMatrix(true,true);
          keepRunAboveGround(contact);
        }
      }
      const trace=baseline?undefined:transition.apply(clip,dt,observe,phase);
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
