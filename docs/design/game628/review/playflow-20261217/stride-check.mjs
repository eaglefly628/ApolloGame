import assert from 'node:assert/strict';
import {AnimationMixer,AnimationClip,Object3D,LoopRepeat} from 'three';
import {retargetGroundBlend,tickGroundBlend} from './dist/G628-TAP-R3-ecfa1ea9d989e509/assets/locomotion-contact.mjs';
for (const rate of [15,30,60,120]) {
 const mixer=new AnimationMixer(new Object3D()),walk=mixer.clipAction(new AnimationClip('walk',1,[])),idle=mixer.clipAction(new AnimationClip('idle',2,[]));
 const state={action:walk.play(),clip:'walk'};
 const tick=n=>{for(let i=0;i<n;i++){tickGroundBlend(state,1/rate);mixer.update(1/rate)}};
 function change(clip,action){assert(retargetGroundBlend(state,'player',clip,action,LoopRepeat));Object.assign(state,{clip,action})}
 tick(Math.round(.33*rate));const phase=walk.time;
 change('idle',idle);tick(Math.round(.33*rate));change('walk',walk);assert.equal(walk.time,phase);
 tick(2);change('idle',idle);tick(rate);change('walk',walk);assert.equal(walk.time,0);
 console.log('PASS',rate,phase);
}
