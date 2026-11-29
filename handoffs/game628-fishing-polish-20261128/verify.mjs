import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{ if(msg.type()==='error') errors.push(msg.text()); });
  const front=process.argv.includes('--front');
  await page.clock.install({time:new Date('2026-11-28T12:00:00')});
  const baseUrl=process.env.APOLLO_FISHING_PREVIEW_URL ?? 'http://127.0.0.1:20874/';
  await page.goto(new URL(front?'?view=front':'',baseUrl).href);
  const ready=(id,viewPhase=id)=>page.waitForFunction(({id,viewPhase})=>{
    const result=window.fishingPreview?.();
    return result?.flow.current===id && result?.view?.phase===viewPhase;
  },{id,viewPhase},{timeout:10000});
  const read=()=>page.evaluate(()=>window.fishingPreview());
  const keep=async (name)=>{
    const sample=await read();
    await page.screenshot({path:new URL((front?'front-':'')+name+'.jpg',import.meta.url).pathname,quality:90});
    return sample;
  };
  await ready('idle');
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+50)));
  async function waitForPhase(phase,limit=800) {
    for(let i=0;i<limit;i++){
      const result=await read();
      if(result.flow.current===phase && result.view.phase===phase) return result;
      await page.clock.runFor(33);
    }
    throw new Error('Phase not reached: '+phase);
  }
  async function pressF(){
    await page.keyboard.press('KeyF');
    await page.clock.runFor(33);
  }
  const idle=await read();
  await pressF();
  await waitForPhase('casting');
  await page.clock.runFor(540);
  const casting=await keep('casting');
  assert.equal(casting.player.clip,'fish-cast');
  await waitForPhase('waiting');
  const waiting=await keep('waiting');
  assert.ok(waiting.view.line && Math.abs(waiting.view.float[1]+.083)<.03);
  const waitingHeights=[];
  const waitingPositions=[];
  for(let i=0;i<11;i++){
    const {view}=await read();
    waitingHeights.push(view.float[1]);
    waitingPositions.push(view.float);
    await page.clock.runFor(90);
  }
  await waitForPhase('bite');
  const biteHeights=[];
  for(let i=0;i<17;i++){
    biteHeights.push((await read()).view.float[1]);
    if(i===7) await keep('bite-dip');
    if(i===16) await keep('bite-resurface');
    await page.clock.runFor(32);
  }
  const waitingRange=Math.max(...waitingHeights)-Math.min(...waitingHeights);
  const waitingTravel=Math.max(...waitingPositions.map(([x,,z])=>
    Math.hypot(x-waitingPositions[0][0],z-waitingPositions[0][2])));
  const deepest=Math.min(...biteHeights);
  const bobber={waitingRange,waitingTravel,deepest,lastBiteHeight:biteHeights.at(-1)};
  console.log(bobber);
  assert.ok(waitingRange>.040 && waitingTravel>.045,'Waiting bobber motion is too small');
  assert.ok(deepest<-.194 && biteHeights.at(-1)>deepest+.095,'Bite should visibly dip and resurface');
  await pressF();
  await waitForPhase('hooked');
  const hook=await read();
  assert.equal(hook.player.clip,'fish-set');
  let pulls=0;
  for (let i=0;i<4;i++) {
    await waitForPhase('fight-ready');
    await pressF();
    pulls++;
    if (i===3) break; // The fourth pull immediately commits the catch phase.
    const state=await waitForPhase('pull');
    assert.equal(state.player.clip,'fish-reel');
  }
  await waitForPhase('catch');
  await page.clock.runFor(310);
  const caught=await keep('caught');
  assert.equal(caught.caught,1);
  assert.equal(caught.player.clip,'fish-land');
  assert.equal(pulls,4);
  for (const state of [idle,casting,waiting,hook,caught]) {
    assert.deepEqual(state.view.hand,state.view.grip);
    assert.ok(state.view.tipInFrame, 'Rod tip clipped during '+state.view.phase);
  }
  assert.deepEqual(errors,[]);
  const summary=Object.fromEntries(Object.entries({idle,casting,waiting,hook,caught}).map(([k,v])=>[k,{
    phase:v.flow.current,clip:v.player.clip,float:v.view.float,caught:v.caught,
  }]));
  await writeFile(new URL((front?'front-':'')+'browser-verification.json',import.meta.url),JSON.stringify({summary,pulls,bobber,errors},null,2)+'\n');
  console.log(summary);
} finally {
  await browser.close();
}
