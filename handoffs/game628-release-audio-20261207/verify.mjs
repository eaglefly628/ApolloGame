import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.GAME628_RELEASE_AUDIO_URL??'http://127.0.0.1:20963/';
const fallback=process.argv.includes('--missing-stem');
const build=await fetch(new URL('build-info.json',base)).then(response=>response.json());
assert.match(build.buildId,/^G628-RELEASE-AUDIO-/);
assert.deepEqual(build.serviceBindings,{'town-bank':null,'town-clinic':null});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
const stages={},errors=[],assets=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('/games/game628/audio/'))assets.push(new URL(r.url()).pathname);});
if(fallback){
  await page.route('**/adaptive-20261201/piano.flac',route=>route.abort());
  await page.route('**/activity-20261201/clear-ambience.flac',async route=>{
    await new Promise(resolve=>setTimeout(resolve,1100));
    await route.continue();
  });
}
await page.addInitScript(()=>{
  const proof=window.releaseAudioProof={media:[],stems:[],stops:0,route:[],crossfades:[],levels:[]};
  const scenes={home:'home-room.flac',street:'clear-ambience.flac',bakery:'bakery-room.flac',bus:'bus-cabin.flac',park:'pond.flac'};
  const beds=Object.values(scenes);
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.data?.kind!=='game628-town-audio'||!event.data.route)return;
    const previous=proof.route.at(-1)?.scene;
    const next=event.data.route.scene;
    proof.route.push(event.data.route);
    if(!previous||previous===next)return;
    const transition={from:previous,to:next,samples:[],complete:false};
    proof.crossfades.push(transition);
    const start=performance.now();
    const observe=()=>{
      const elapsed=Math.round(performance.now()-start);
      const gains=Object.fromEntries(proof.media.filter(row=>beds.includes(row.file)&&
        !row.element.paused&&row.element.currentTime>0&&row.element.volume>.001)
        .map(row=>[row.file,Math.round(row.element.volume*10000)/10000]));
      transition.samples.push({elapsed,gains});
      transition.complete=Object.keys(gains).length===1&&Object.hasOwn(gains,scenes[next]);
      if(!transition.complete&&elapsed<15000)setTimeout(observe,30);
    };
    queueMicrotask(observe);
  });
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    const file=new URL(this.src).pathname.split('/').at(-1);
    proof.media.push({file,element:this});
    if(beds.includes(file))this.addEventListener('volumechange',()=>{
      const route=proof.route.at(-1);
      const volume=this.volume;
      if([.1495,.064285].some(level=>Math.abs(level-volume)<.00001))
        proof.levels.push({file,route,volume,time:this.currentTime});
    });
    return play.apply(this,arguments);
  };
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(at){
    if(this.loop&&this.buffer?.duration>20){
      this.releaseStem=true;
      proof.stems.push({at,frames:this.buffer.length});
    }
    return start.apply(this,arguments);
  };
  const stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop=function(){
    if(this.releaseStem)proof.stops++;
    return stop.apply(this,arguments);
  };
});

const button=(where,name)=>where.getByRole('button',{name,exact:true});
const waitMedia=(file,volume)=>page.waitForFunction(({file,volume})=>{
  const e=window.releaseAudioProof.media.find(row=>row.file===file)?.element;
  return e&&!e.paused&&e.currentTime>0&&Math.abs(e.volume-volume)<.00001;
},{file,volume},{timeout:30000});
const measure=file=>page.evaluate(file=>{
  const rows=window.releaseAudioProof.media.filter(row=>row.file===file);
  const e=rows.at(-1)?.element;
  return e&&{volume:e.volume,loop:e.loop,paused:e.paused,time:e.currentTime,plays:rows.length};
},file);
const bed=.65*.23;
let frame;
const wait=(fn,arg,timeout=60000)=>frame.waitForFunction(fn,arg,{timeout});
async function crossDoor(id,place){
  await frame.evaluate(({id,place})=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+55000;
    function check(){
      if(window.townSlice().morning.place===place){resolve();return;}
      if(performance.now()>deadline){reject(Error('Door did not complete: '+id));return;}
      const button=document.getElementById(id);
      if(button instanceof HTMLButtonElement&&!button.disabled&&button.getClientRects().length)button.click();
      setTimeout(check,100);
    }
    check();
  }),{id,place});
}
async function walk(code,axis,value,sign,sprint=false){
  await frame.evaluate(({code,axis,value,sign,sprint})=>new Promise((resolve,reject)=>{
    const reached=()=>(window.townSlice()[axis]-value)*sign>=0;
    if(reached()){resolve();return;}
    const key=(type,keyCode=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:keyCode,bubbles:true}));
    if(sprint)key('keydown','ShiftLeft');
    key('keydown');
    const until=performance.now()+110000;
    function check(){
      if(reached()||performance.now()>until){
        key('keyup');
        if(sprint)key('keyup','ShiftLeft');
        if(reached())resolve();else reject(Error('Walking blocked: '+code+' '+axis+' '+value));
      }else requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }),{code,axis,value,sign,sprint});
}
const x=(v,sign,run)=>walk(sign>0?'KeyD':'KeyA','x',v,sign,run);
const z=(v,sign,run)=>walk(sign>0?'KeyS':'KeyW','z',v,sign,run);
const lastRoute=()=>page.evaluate(()=>window.releaseAudioProof.route.at(-1));
const observations=()=>page.evaluate(()=>{
  const {stems,stops,route,media,crossfades}=window.releaseAudioProof;
  return {stems,stops,route,crossfades,playCalls:media.map(e=>e.file)};
});
const waitRoute=(scene,dialogue=false)=>page.waitForFunction(({scene,dialogue})=>{
  const last=window.releaseAudioProof.route.at(-1);
  return last?.scene===scene&&last.dialogue===dialogue;
},{scene,dialogue});
async function board(){
  await frame.evaluate(()=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+170000;
    function check(){
      const state=window.townSlice();
      if(state.aboard==='riverside-park'){resolve();return;}
      if(performance.now()>deadline){reject(Error('No completed boarding at wutong-east'));return;}
      const button=document.querySelector('button#board');
      if(button&&!button.disabled&&button.getClientRects().length&&!state.crossing&&
          state.near==='wutong-east'&&state.bus.station==='wutong-east'&&state.bus.boardable)button.click();
      setTimeout(check,85);
    }
    check();
  }));
}

try{
  await page.goto(base);
  await button(page,'点击进入游戏').click();
  await waitMedia('title.m4a',.65*.22);
  stages.title=await measure('title.m4a');
  await page.waitForFunction(()=>document.querySelector('#entry')?.dataset.faceReady==='true',null,{timeout:120000});
  await button(page.frameLocator('#preview'),'确认角色').click();
  frame=await (await page.waitForSelector('#preview')).contentFrame();
  await frame.waitForURL(/\/play\.html\?/);
  await page.waitForFunction(()=>document.querySelector('#entry-curtain').hidden,null,{timeout:120000});
  await wait(()=>window.townSlice?.().morning.place==='home');
  await waitMedia('home-room.flac',bed);
  stages.home=await measure('home-room.flac');
  assert.ok((await measure('title.m4a')).paused);

  await z(-59.72,1); await crossDoor('leave-home','street');
  await waitMedia('clear-ambience.flac',bed);
  stages.street=await measure('clear-ambience.flac');
  if(fallback){
    await waitMedia('clear.flac',.65*.34);
    stages.fallback=await measure('clear.flac');
  }else{
    await page.waitForFunction(()=>window.releaseAudioProof.stems.length===5);
    await page.keyboard.press('Escape');
    await button(page,'设置').click();
    const gain=page.getByRole('slider',{name:'音效音量'});
    await gain.fill('0');
    await waitMedia('clear-ambience.flac',0);
    stages.mute=await measure('clear-ambience.flac');
    await gain.fill('65');
    await waitMedia('clear-ambience.flac',bed*.43);
    stages.settings=await measure('clear-ambience.flac');
    await button(page,'返回游戏').click();
    const resume=button(page,'继续游戏');
    if(await resume.isVisible())await resume.click();
    await waitMedia('clear-ambience.flac',bed);
    stages.resumed=await measure('clear-ambience.flac');
    assert.ok(stages.resumed.time>=stages.street.time);
    console.error('Street mix, mute and resume verified');

    await x(52.03,1); await z(1.05,1); await x(59.9,1);
    await wait(()=>window.townSlice().clock>='07:00');
    await crossDoor('enter-bakery','bakery');
    await waitMedia('bakery-room.flac',bed);
    stages.bakery=await measure('bakery-room.flac');
    await z(-40.46,-1); await x(59.41,-1);
    await x(60.06,1); await z(-38.61,1); await crossDoor('exit-bakery','street');
    await waitMedia('clear-ambience.flac',bed);
    stages.streetRestored=await measure('clear-ambience.flac');
    assert.equal(stages.streetRestored.plays,1);
    console.error('Bakery entrance, room sound and outdoor return verified');

    await z(2.45,1); await x(114.82,1,true); await z(3.27,1);
    await board();
    console.error('Passenger seat and fare committed');
    await wait(()=>window.townSlice().aboard==='riverside-park');
    const sample=await page.waitForFunction(()=>window.releaseAudioProof.levels.find(row=>
      row.file==='bus-cabin.flac'&&row.route?.scene==='bus'&&row.route.dialogue&&Math.abs(row.volume-.064285)<.00001));
    const boarding=await frame.evaluate(()=>window.townSlice().morning.events.find(e=>e.event==='boarding-dialogue'));
    assert.match(boarding.detail,/周启明/);
    stages.busDialogue={...await sample.jsonValue(),detail:boarding.detail};
    await waitMedia('bus-cabin.flac',bed);
    stages.busRestored=await measure('bus-cabin.flac');
    await wait(()=>window.townSlice().events.some(e=>e.event==='alight'&&e.station==='riverside-park'),null,95000);
    await waitRoute('park');
    await waitMedia('pond.flac',bed);
    stages.park=await measure('pond.flac');
    console.error('Park loop verified after the normal alight');
    assert.ok(!(await measure('pond.flac')).paused);
  }
  await page.waitForFunction(()=>window.releaseAudioProof.crossfades.at(-1)?.complete);
  const proof=await observations();
  assert.equal(proof.stems.length,fallback?0:5);
  assert.equal(proof.stops,0);
  if(!fallback) {
    assert.equal(new Set(proof.stems.map(s=>s.at)).size,1);
    assert.equal(proof.playCalls.filter(f=>f==='door.open.m4a').length,1);
    assert.equal(proof.playCalls.filter(f=>f==='door.close.m4a').length,2);
    assert.deepEqual(proof.crossfades.map(({from,to})=>[from,to]),[
      ['home','street'],['street','bakery'],['bakery','street'],['street','bus'],['bus','park'],
    ]);
  }
  for(const {from,to,samples,complete} of proof.crossfades) {
    assert.ok(complete,from+' → '+to+' did not complete');
    assert.ok(samples.every(sample=>Object.keys(sample.gains).length),
      from+' → '+to+' has a silent sample: '+JSON.stringify(samples));
    assert.ok(samples.some(sample=>Object.keys(sample.gains).length===2),from+' → '+to+' has no overlap');
  }
  if(fallback) {
    assert.ok(proof.crossfades[0].samples.some(sample=>sample.elapsed>=800&&Object.hasOwn(sample.gains,'home-room.flac')),
      'The outgoing room loop did not survive the delayed street load');
  }
  assert.ok(assets.every(url=>!url.includes('bank-hospital-20261201')));
  assert.deepEqual(errors,[]);
  const evidence={build:build.buildId,mode:fallback?'missing piano and delayed street bed (fault injection)':'normal title and ordinary world actions',stages,...proof,errors};
  console.log(JSON.stringify(evidence,null,2));
}catch(error){
  console.error(error.stack);
  console.error(JSON.stringify({build:build.buildId,stages,errors,proof:await observations().catch(()=>null),
    world:await frame?.evaluate(()=>window.townSlice()).catch(()=>null)},null,2));
  throw error;
}finally{
  await browser.close();
}
