import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { installAudioAudit } from './audio-audit.mjs';

const origin=process.env.G628_BUS_URL??'http://127.0.0.1:22029/';
const background=process.argv.includes('--background');
const roundTrip=process.argv.includes('--round-trip');
const build=await (await fetch(new URL('build-info.json',origin))).json();
assert.equal(build.busCueParent,'G628-BUS-AUDIO-5d567113abf14a55');
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const browserContext=page.context();
const checks=[],errors=[],visibility=[];
let other;
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.url().includes('/games/game628/audio/')&&r.status()>=400)errors.push(r.url()+': '+r.status());});
await installAudioAudit(page);
let frame;
const state=()=>frame.evaluate(()=>window.townSlice());
const audio=()=>page.evaluate(()=>window.busAudioAudit);
const wait=(fn,arg,timeout=100000)=>frame.waitForFunction(fn,arg,{timeout});
async function mark(name){
  const s=await state();
  checks.push({name,x:s.x,z:s.z,wallet:s.morning.wallet,clock:s.clock,aboard:s.aboard,
    transport:s.events.filter(e=>/board|alight/.test(e.event)),evidence:await audio()});
  console.error(name,s.clock,s.x,s.z,s.morning.wallet);
}
async function walk(axis,target,run=false){
  await frame.evaluate(({axis,target,run})=>new Promise((resolve,reject)=>{
    const sign=Math.sign(target-window.townSlice()[axis]);
    if(!sign){resolve();return;}
    const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
    const key=(type,id)=>window.dispatchEvent(new KeyboardEvent(type,{code:id,bubbles:true}));
    if(run)key('keydown','ShiftLeft');
    key('keydown',code);
    const deadline=performance.now()+105000;
    function check(){
      const reached=(window.townSlice()[axis]-target)*sign>=0;
      if(reached||performance.now()>deadline){
        key('keyup',code);
        if(run)key('keyup','ShiftLeft');
        if(reached)resolve();else reject(Error('Walking stopped before '+axis+' '+target));
      }else requestAnimationFrame(check);
    }
    check();
  }),{axis,target,run});
}
async function aboard(stop,target){
  await frame.locator('#town-stage').focus();
  const attempts=await frame.evaluate(({stop,target})=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+250000;
    const attempts=[];
    function check(){
      const s=window.townSlice();
      if(s.aboard===target){resolve(attempts);return;}
      if(performance.now()>deadline){reject(Error('Did not board at '+stop+'; '+s.clock+' '+JSON.stringify(attempts)));return;}
      if(s.bus.boardable&&s.bus.station===stop&&!s.crossing){
        const button=document.getElementById('street-prompt-boarding')??document.getElementById('board');
        if(attempts.at(-1)?.clock!==s.clock)attempts.push({clock:s.clock,station:s.bus.station,near:s.near,label:button?.textContent});
        if(button&&!button.disabled&&button.getClientRects().length){
          button.click();
          button.click();
        }
        if(!window.townSlice().crossing&&s.near===stop){
          const stage=document.getElementById('town-stage')??window;
          for(const type of ['keydown','keyup'])stage.dispatchEvent(new KeyboardEvent(type,{key:'e',code:'KeyE',bubbles:true}));
        }
      }
      setTimeout(check,90);
    }
    check();
  }),{stop,target});
  console.error('boarding input',stop,JSON.stringify(attempts));
}
async function starts(asset,count){
  await page.waitForFunction(({asset,count})=>window.busAudioAudit.audio
    .filter(x=>x.asset===asset&&x.nativeStarted).length>=count,{asset,count},{timeout:20000});
}
async function replay(crossing){
  const event=(await audio()).messages.findLast(x=>x.crossing===crossing);
  assert.ok(event);
  await frame.evaluate(message=>{
    parent.postMessage(message,location.origin);
    parent.postMessage(message,location.origin);
  },event);
}

try {
  await page.goto(origin,{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click({timeout:90000});
  await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click({timeout:120000});
  frame=await (await page.waitForSelector('#preview')).contentFrame();
  await frame.waitForURL(/\/play\.html\?/,{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#entry-curtain')?.hidden,null,{timeout:120000});
  await wait(()=>window.townSlice?.().morning.place==='home');
  await walk('z',-59.72);
  await wait(()=>{
    if(window.townSlice().morning.place==='street')return true;
    const door=document.getElementById('leave-home');
    if(door instanceof HTMLButtonElement&&!door.disabled&&door.getClientRects().length)door.click();
    return false;
  });
  await walk('x',52.03);
  await walk('z',2.45);
  await walk('x',114.82,true);
  await walk('z',3.31);
  await wait(()=>window.townSlice().near==='wutong-east');
  await mark('waiting-east');
  assert.deepEqual((await audio()).audio,[]);

  const legs=[['wutong-east','riverside-park']];
  if(roundTrip)legs.push(['riverside-park','wutong-east']);
  for(const [index,[from,to]] of legs.entries()){
    await aboard(from,to);
    await starts('bus.stop-jingle.m4a',index+1);
    await starts('bus-cabin.flac',index+1);
    await mark('board-'+from);
    await replay('board');
    await page.keyboard.press('e');
    if(background&&index===0){
      await wait(()=>window.townSlice().bus.x>245&&window.townSlice().aboard==='riverside-park',null,140000);
      const created=browserContext.waitForEvent('page');
      await page.evaluate(()=>{window.open('about:blank');});
      other=await created;
      for(const tab of [page,other]){
        const cdp=await browserContext.newCDPSession(tab);
        await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
      }
      await other.bringToFront();
      await page.waitForFunction(()=>!document.hasFocus(),null,{polling:100,timeout:15000});
      const start=await state();
      const tab=await page.evaluate(()=>({visibility:document.visibilityState,focused:document.hasFocus(),at:performance.timeOrigin+performance.now()}));
      await page.waitForFunction(()=>window.busAudioAudit.pcm.some(row=>
        row.observedAt!==undefined&&performance.timeOrigin+performance.now()>=
          Math.max(row.observedAt,row.estimatedOutputAt??0)+50),
      null,{polling:100,timeout:50000}).catch(error=>{
        if(error.name!=='TimeoutError')throw error;
      });
      const end=await state();
      const captured=await audio();
      visibility.push({tab,start:{clock:start.clock,aboard:start.aboard,crossing:start.crossing},
        end:{clock:end.clock,aboard:end.aboard,crossing:end.crossing},
        alightsInactive:captured.messages.filter(x=>x.crossing==='alight'&&!x.focused).length,
        resumeRequestedAt:await page.evaluate(()=>performance.timeOrigin+performance.now())});
      await page.bringToFront();
      await page.waitForFunction(()=>document.hasFocus(),null,{polling:100,timeout:15000});
      await mark('focused-again');
    }
    await wait(({to,count})=>window.townSlice().events.filter(e=>e.event==='alight').length===count&&
      window.townSlice().events.some(e=>e.event==='alight'&&e.station===to),{to,count:index+1});
    await page.waitForFunction(count=>window.busAudioAudit.pcm.filter(row=>row.observedAt!==undefined).length>=count,index+1,{polling:100,timeout:20000});
    await mark('alight-'+to);
    await replay('alight');
    assert.equal((await state()).morning.wallet,40-2*(index+1));
  }
  await page.waitForFunction(count=>window.busAudioAudit.messages.length>=count,legs.length*6);
  const evidence=await audio();
  const legAudio=[['play','bus-cabin.flac'],['play','bus.stop-jingle.m4a'],['pause','bus-cabin.flac']];
  assert.deepEqual(evidence.audio.map(row=>[row.action,row.asset]),legs.flatMap(()=>legAudio));
  assert.ok(evidence.audio.filter(row=>row.action==='play').every(row=>row.nativeStarted&&row.volume>0));
  const cabin=evidence.audio.filter(row=>row.asset==='bus-cabin.flac');
  assert.ok(cabin.filter(row=>row.action==='pause').every(row=>row.playedSeconds>0));
  assert.ok(cabin.filter(row=>row.action==='play').every(row=>row.loop&&Math.abs(row.volume-.1495)<1e-8));
  assert.deepEqual(errors,[]);
  assert.deepEqual(evidence.errors,[]);
  assert.equal(evidence.pcm.length,legs.length);
  assert.equal(new Set(evidence.pcm.map(row=>row.sequence)).size,legs.length);
  for(const row of evidence.pcm){
    assert.ok(Number.isFinite(row.committedAt)&&row.observedAt>=row.scheduledAt&&row.scheduledAt>=row.committedAt);
  }
  if(background)assert.equal(evidence.pcm[0].focused,false);
  const name=background?'background':'foreground';
  await writeFile(new URL(name+(roundTrip?'-round-trip':'')+'.json',import.meta.url),
    JSON.stringify({build:build.buildId,origin,checks,evidence,visibility,errors},null,2)+'\n');
}catch(error){
  console.error(error.stack);
  console.error(JSON.stringify({checks,errors,audio:await audio().catch(()=>null),state:await state().catch(()=>null)},null,2));
  throw error;
}finally{
  await browser.close();
}
