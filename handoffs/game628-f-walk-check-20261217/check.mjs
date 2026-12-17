import assert from 'node:assert/strict';
import {createStepDriver} from './step-driver.mjs';

const movement=dx=>({dx,dy:0});
const near=(actual,expected,epsilon=.003)=>assert(Math.abs(actual-expected)<=epsilon,
  `expected ${expected} within ${epsilon}, got ${actual}`);

function playback(pulses,{startFacing=1,cadence=1,ticks=400}={}){
  const events=[],frames=[],pose={x:0,y:0};
  const driver=createStepDriver(e=>events.push(e));
  let yaw=startFacing*Math.PI/2, desired=yaw;
  for(let at=0;at<ticks;at++){
    const edge=pulses.find(p=>p[0]===at);
    const active=pulses.find(([down,up])=>down<=at&&at<up);
    const r=driver.advance({at,pose,held:movement(active?.[2]??0),
      edge:edge&&movement(edge[2]),enabled:true,running:false,speed:.02,yaw});
    if(r.facing) desired=Math.atan2(r.facing.dx,r.facing.dy);
    else if(r.dx) desired=Math.atan2(r.dx,r.dy);
    pose.x+=r.dx*r.speed;
    if(at%cadence===cadence-1){
      const delta=((desired-yaw+3*Math.PI)%(2*Math.PI))-Math.PI;
      yaw+=Math.sign(delta)*Math.min(Math.abs(delta),.155*cadence);
      driver.observe(pose);
    }
    frames.push({x:pose.x,yaw,...driver.pose()});
  }
  return{events,frames};
}
for(const cadence of [1,2]){
  for(const sign of [1,-1]){
    const one=playback([[2,2,sign]],{startFacing:-sign,cadence});
    near(one.frames.at(-1).x,sign*.6445);
    assert.equal(one.events.filter(e=>e.event==='commit').length,1);
    near(Math.sin(one.frames.at(-1).yaw),sign);

    for(const [on,off,count] of [[3,4,12],[11,2,10],[25,1,8],[5,2,7]]){
      const pulses=Array.from({length:count},(_,i)=>[2+i*(on+off),2+i*(on+off)+on,sign*(i%2?-1:1)]);
      const end=pulses.at(-1)[1],last=pulses.at(-1)[2];
      const {events,frames}=playback(pulses,{startFacing:sign,cadence});
      near(Math.sin(frames.at(-1).yaw),last,.02);
      assert(events.every(e=>e.event!=='commit'||e.tick<end));
      assert(events.filter(e=>e.event==='brake').every(e=>e.newRemaining<=.085));
      const drift=frames.slice(end).reduce((total,row,i,all)=>total+(i?Math.abs(row.x-all[i-1].x):0),0);
      assert(drift<=.11,`unexpected tail ${drift} at ${on}/${off}`);
    }
  }
}
const continuous=playback([[2,200,1]]);
near(continuous.frames[199].x,198*.02);
console.log('PASS mirrored 30/60, isolated tap after stationary turn, 4 alternating cadences, no post-release commit, max 85mm conflicting old target and full held speed');

for (const gain of [.12,.5,.75,1,Math.SQRT2]) {
  const model={x:0,y:0};
  const driver=createStepDriver();
  for (let at=1;at<=170;at++) {
    const result=driver.advance({at,pose:model,held:{dx:gain,dy:0},
      enabled:true,running:false,speed:.02,yaw:Math.PI/2,inputGain:gain});
    model.x+=result.dx*result.speed;
    driver.observe(model);
  }
  near(model.x,170*.02*gain,.001);
}
const root={x:0,y:0};
let landings=0;
const registered=createStepDriver(event=>{if(event.event==='land')landings++;});
for(let at=1;at<=160;at++){
  const edge=at===1||at===43?{dx:1,dy:0}:undefined;
  const result=registered.advance({at,pose:root,held:{dx:0,dy:0},edge,
    enabled:true,running:false,speed:.02,inputGain:1,yaw:Math.PI/2});
  root.x+=result.dx*result.speed;registered.observe(root);
}
assert.equal(landings,2);
console.log('PASS input gain, fixed distance at sustained analog speed, and fresh isolated press during settle');
