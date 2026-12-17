import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin=process.env.G628_BUS_URL??'http://127.0.0.1:22028/';
const build=await (await fetch(new URL('build-info.json',origin))).json();
assert.equal(build.busAudioParent,'G628-WALK-TRAVEL-8031d529a3a3ba2d');
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const checks=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.url().includes('/games/game628/audio/')&&r.status()>=400)errors.push(r.url()+': '+r.status());});
await page.addInitScript(()=>{
  const audit=window.busAudioAudit={messages:[],audio:[]};
  const asset=el=>el.src.split('/').at(-1);
  const tracked=el=>['bus-cabin.flac','bus.arrive.m4a','bus.stop-jingle.m4a'].includes(asset(el));
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){
    const ready=this.readyState;
    const result=play.apply(this,args);
    if(!tracked(this))return result;
    const row={action:'play',asset:asset(this),ready,volume:this.volume,loop:this.loop,at:performance.now(),nativeStarted:false};
    audit.audio.push(row);
    result.then(()=>{row.nativeStarted=true;row.startedAt=performance.now();},error=>{row.error=String(error);});
    return result;
  };
  const pause=HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause=function(...args){
    if(tracked(this))audit.audio.push({action:'pause',asset:asset(this),at:performance.now(),playedSeconds:this.currentTime});
    return pause.apply(this,args);
  };
  window.addEventListener('message',event=>{
    if(event.origin===location.origin&&event.data?.kind==='game628-bus-audio'){
      audit.messages.push({...event.data,at:performance.now()});
    }
  });
});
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
  await page.goto(origin);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click({timeout:90000});
  await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click({timeout:120000});
  frame=await (await page.waitForSelector('#preview')).contentFrame();
  await frame.waitForURL(/\/play\.html\?/,{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#entry-curtain')?.hidden,null,{timeout:120000});
  await wait(()=>window.townSlice?.().morning.place==='home');
  await walk('z',-59.72);
  await frame.getByRole('button',{name:'出门去后街',exact:true}).click();
  await wait(()=>window.townSlice().morning.place==='street');
  await walk('x',52.03);
  await walk('z',2.45);
  await walk('x',114.82,true);
  await walk('z',3.27);
  await wait(()=>window.townSlice().near==='wutong-east');
  await mark('waiting-east');
  assert.deepEqual((await audio()).audio,[]);

  for(const [index,[from,to]] of [['wutong-east','riverside-park'],['riverside-park','wutong-east']].entries()){
    await aboard(from,to);
    await starts('bus.stop-jingle.m4a',index+1);
    await starts('bus-cabin.flac',index+1);
    await mark('board-'+from);
    await replay('board');
    await page.keyboard.press('e');
    await wait(({to,count})=>window.townSlice().events.filter(e=>e.event==='alight').length===count&&
      window.townSlice().events.some(e=>e.event==='alight'&&e.station===to),{to,count:index+1});
    await starts('bus.arrive.m4a',index+1);
    await mark('alight-'+to);
    await replay('alight');
    assert.equal((await state()).morning.wallet,40-2*(index+1));
  }
  await page.waitForFunction(()=>window.busAudioAudit.messages.length>=12);
  const evidence=await audio();
  assert.deepEqual(evidence.audio.map(row=>[row.action,row.asset]),[
    ['play','bus-cabin.flac'],['play','bus.stop-jingle.m4a'],['pause','bus-cabin.flac'],['play','bus.arrive.m4a'],
    ['play','bus-cabin.flac'],['play','bus.stop-jingle.m4a'],['pause','bus-cabin.flac'],['play','bus.arrive.m4a'],
  ]);
  assert.ok(evidence.audio.filter(row=>row.action==='play').every(row=>row.nativeStarted&&row.volume>0));
  const cabin=evidence.audio.filter(row=>row.asset==='bus-cabin.flac');
  assert.ok(cabin.filter(row=>row.action==='pause').every(row=>row.playedSeconds>0));
  assert.ok(cabin.filter(row=>row.action==='play').every(row=>row.loop&&Math.abs(row.volume-.1495)<1e-8));
  assert.deepEqual(errors,[]);
  await writeFile(new URL('verification.json',import.meta.url),JSON.stringify({build:build.buildId,origin,checks,evidence,errors},null,2)+'\n');
}catch(error){
  console.error(error.stack);
  console.error(JSON.stringify({checks,errors,audio:await audio().catch(()=>null),state:await state().catch(()=>null)},null,2));
  throw error;
}finally{
  await browser.close();
}
