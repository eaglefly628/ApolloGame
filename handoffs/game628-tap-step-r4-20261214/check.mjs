import {strict as assert} from 'node:assert';
import {createStepDriver} from './step-driver.mjs';

const z = {dx:0,dy:0};
const left = {dx:-1,dy:0};
const right = {dx:1,dy:0};

function run(input, {wall, frames=1}={}) {
  const events=[], rows=[], point={x:0,y:0};
  const driver = createStepDriver(event=>events.push(event));
  let held=z;
  for (let at=0;at<220;at++) {
    const next = input(at);
    held = next?.held??held;
    const result = driver.advance({at,pose:point,held,edge:next?.edge,
      enabled:next?.enabled??true,running:next?.running??false,speed:.02});
    const x=point.x+(result?.dx??held.dx)*(result?.speed??.02);
    point.x=wall===undefined?x:Math.min(wall,x);
    if(at%frames===frames-1)driver.observe(point);
    rows.push({at,x:point.x,...driver.pose()});
  }
  return {rows,events};
}

const fraction = at=>at===1?{edge:{dx:1}}:undefined;
const single=run(fraction);
assert.equal(single.events.filter(e=>e.event==='input').length,1);
assert.equal(single.events.filter(e=>e.event==='land').length,1);
assert(Math.abs(single.rows.at(-1).x - .5*1.289)<.002);
assert.equal(single.rows.at(-1).state,'idle');
assert.deepEqual(run(fraction,{frames:2}).rows.map(r=>r.x),single.rows.map(r=>r.x));

const train=run(at=>{
  if(at>=167||at<2)return;
  if((at-2)%7===0)return {held:right,edge:right};
  if((at-2)%7===3)return {held:z};
});
assert.equal(train.events.filter(e=>e.event==='input').length,24);
assert(train.events.filter(e=>e.event==='land').length>=4);
assert(train.rows.at(-1).x-train.rows[166].x<.66);
assert(train.rows.every((r,i)=>i===0||r.x>=train.rows[i-1].x));

const reverse=run(at=>at===1?{held:right,edge:right}:
  at===4?{held:left,edge:left}:at===7?{held:z}:undefined);
const pivot = reverse.events.find(e=>e.event==='state'&&e.state==='turn');
assert(pivot);
assert(reverse.rows.slice(6,pivot.tick).every((r,i,a)=>i===0||r.x>=a[i-1].x));
assert(reverse.rows.at(-1).x<.05);

const wall=run(fraction,{wall:.10});
assert.equal(wall.rows.at(-1).x,.10);
assert(wall.events.some(e=>e.event==='collision'));
assert(!wall.events.some(e=>e.event==='land'));

const held=run(at=>at===1?{held:right,edge:right}:at===150?{held:z}:undefined);
assert(Math.abs(held.rows[149].x-2.98)<.04);

const interrupted=run(at=>at===1?{edge:right}:at===6?{enabled:false}:undefined);
assert(interrupted.rows.at(-1).x<.12);
assert(interrupted.events.some(e=>e.event==='reset'&&e.reason==='interrupted'));
console.log('PASS single edge, 30/60 observation match, 24 taps, one buffered reversal, wall, continuous walk and cancellation');

const turnEvents = [];
const facingDriver = createStepDriver(event=>turnEvents.push(event));
const facingPoint = {x:0,y:0};
for(let at=0;at<56;at++){
  const result = facingDriver.advance({at,pose:facingPoint,held:z,
    edge:at===2?{dx:-1,id:17,merged:2}:undefined,
    enabled:true,running:false,speed:.02,yaw:at<14?Math.PI/2:-Math.PI/2});
  if(at<14)assert.equal(result.speed,0);
  facingPoint.x+=result.dx*result.speed;
}
assert(turnEvents.find(e=>e.event==='input'&&e.id===17&&e.merged===2));
assert(turnEvents.find(e=>e.event==='land'));
console.log('PASS real yaw gate and one fixed-step edge with merged input accounting');

const mergedTurn=createStepDriver();
const mergePosition={x:0,y:0};
for(let at=0;at<120;at++){
  const result=mergedTurn.advance({at,pose:mergePosition,held:z,
    edge:[1,4,7,10].includes(at)?left:undefined,
    enabled:true,running:false,speed:.02,yaw:at<15?Math.PI/2:-Math.PI/2});
  mergePosition.x+=result.dx*result.speed;
}
assert(Math.abs(mergePosition.x + .6445) < .002, 'same-direction edges during a turn do not queue a second step');
console.log('PASS same-direction pulses coalesce while turning');

const runBypass=createStepDriver();
assert.equal(runBypass.advance({at:1,pose:{x:0,y:0},held:right,edge:right,
  enabled:true,running:true,speed:.02}),undefined);
assert.equal(runBypass.pose().state,'idle');
console.log('PASS existing run command bypass');
