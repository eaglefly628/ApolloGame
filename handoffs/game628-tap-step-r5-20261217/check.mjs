import assert from 'node:assert/strict';
import {createStepDriver} from './step-driver.mjs';

const east={dx:1,dy:0}, west={dx:-1,dy:0}, still={dx:0,dy:0};
const step=.6445;
function run(pulses,{yaw=Math.PI/2,wall=Infinity,renderStride=1,limit=200}={}) {
  const pose={x:0,y:0}, events=[], frames=[];
  const driver=createStepDriver(detail=>events.push(detail));
  for(let at=0;at<limit;at++){
    const press=pulses.find(p=>p[0]===at);
    const active=pulses.find(([down,up])=>down<=at&&at<up);
    const result=driver.advance({at,pose,held:active?.[2]??still,edge:press?.[2],
      enabled:true,running:false,speed:.02,yaw});
    if(result.facing){
      const target=Math.atan2(result.facing.dx,result.facing.dy);
      const delta=((target-yaw+3*Math.PI)%(2*Math.PI))-Math.PI;
      yaw+=Math.sign(delta)*Math.min(Math.abs(delta),.155);
    }
    pose.x=Math.min(wall,pose.x+result.dx*result.speed);
    if(at%renderStride===renderStride-1)driver.observe(pose);
    frames.push({x:pose.x,...driver.pose()});
  }
  return {events,frames,x:pose.x};
}
const count=(result,event)=>result.events.filter(row=>row.event===event).length;
const near=(value,target)=>assert(Math.abs(value-target)<.002,`actual ${value} expected ${target}`);
for(const renderStride of [1,2]) {
  const one=run([[2,2,west]],{renderStride});
  near(one.x,-step);
  assert.equal(count(one,'commit'),1);
  assert.equal(count(one,'land'),1);

  const dense=run(Array.from({length:24},(_,i)=>[2+i*7,5+i*7,east]),{renderStride,limit:255});
  assert.equal(count(dense,'input'),24);
  assert(count(dense,'land')>=4);
  assert(dense.x-dense.frames[165].x<=step+.02);
  assert(dense.frames.every((row,i)=>!i||row.x>=dense.frames[i-1].x));

  // R4 trace shape. The held D pulse spans the old landing on the rear street.
  for(const space of [6,7]){
    const pulses=[east,west,east,west,west,east,west,east]
      .map((direction,i)=>[2+i*space,5+i*space,direction]);
    const alternating=run(pulses,{renderStride});
    near(alternating.x,step);
    assert.equal(count(alternating,'commit'),1);
    assert.equal(alternating.events.filter(e=>e.event==='commit'&&e.tick>pulses.at(-1)[1]).length,0);
  }

  const releasedTurn=run([[2,5,east],[32,41,west]],{renderStride});
  near(releasedTurn.x,step);
  assert.equal(count(releasedTurn,'commit'),1);
  assert(releasedTurn.events.some(e=>e.event==='turn complete without a step'));

  const heldTurn=run([[2,5,east],[19,132,west]],{renderStride,limit:240});
  assert(heldTurn.x<-.3);
  assert(heldTurn.events.some(e=>e.origin==='held after turn'));

  const corrected=run([[1,1,west],[8,11,east]],{renderStride});
  assert(!corrected.events.some(e=>e.origin==='independent tap after turn'));
  const wall=run([[1,1,east]],{wall:.10,renderStride});
  near(wall.x,.10);
  assert.equal(count(wall,'land'),0);
  assert.equal(count(wall,'collision'),1);
}
const held=run([[1,180,east]]);
let previous;
for(const [index,row] of held.frames.entries()){
  if(index<4||index>175)continue;
  if(previous!==undefined) near(((row.phase-previous+1)%1),.02/1.289);
  previous=row.phase;
}
console.log('PASS edge-only tap, 24 same-direction pulses, rear/front alternating cadences, completed stationary turn on release, sustained turn, wall and fixed-distance phase continuity');
