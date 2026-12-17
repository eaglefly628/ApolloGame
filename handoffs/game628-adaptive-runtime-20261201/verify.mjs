import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root=process.env.GAME628_ADAPTIVE_URL ?? 'http://127.0.0.1:20952/';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'});
const street=page.frameLocator('#preview');
const activity=street.frameLocator('#activity-frame');
const stage=street.locator('#scene-stage');
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('response',res=>{if(res.status()>=400&&!res.url().endsWith('/favicon.ico'))errors.push(res.status()+' '+res.url());});
await page.addInitScript(() => {
  const proof=window.stemProof={events:[],starts:[],stops:0,playing:[],ramps:[]};
  window.addEventListener('game628:activity-audio',event=>proof.events.push(event.detail));
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(at) {
    if(this.loop&&this.buffer?.duration>20){
      this.datasetStem=true;
      proof.starts.push({at,frames:this.buffer.length});
    }
    return start.apply(this,arguments);
  };
  const stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop=function() {
    if(this.datasetStem)proof.stops++;
    return stop.apply(this,arguments);
  };
  const ramp=AudioParam.prototype.linearRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime=function(gain,at){
    proof.ramps.push({gain,at});
    return ramp.call(this,gain,at);
  };
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    this.addEventListener('playing',()=>proof.playing.push(new URL(this.currentSrc).pathname),{once:true});
    return play.apply(this,arguments);
  };
});

const steps=[];
const snapshot=()=>page.evaluate(()=>window.stemProof);
const mark=()=>page.evaluate(()=>window.stemProof.events.length);
const waitEvent=(type,id,reason,from=0)=>page.waitForFunction(({type,id,reason,from})=>
  window.stemProof.events.slice(from).some(item=>item.type===type&&item.id===id&&(!reason||item.reason===reason)),
  {type,id,reason,from},{timeout:13000});
const state=(id,reason,from)=>waitEvent('stem-state',id,reason,from);
const media=(frame,name)=>frame.waitForFunction(name=>window.stemProof.playing.some(url=>url.endsWith('/'+name)),name);
const scene=name=>street.locator(`#scene-stage[data-interaction-scene="${name}"]`).waitFor({timeout:45000});

async function walk(axis,to) {
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
    const pose=await stage.evaluate(()=>window.apolloPrototype.position());
    const remaining=to-pose[axis];
    if(Math.abs(remaining)<.13)return;
    const key=axis==='x'?(remaining>0?'ArrowRight':'ArrowLeft'):(remaining>0?'ArrowDown':'ArrowUp');
    await page.keyboard.down(key);
    try{await page.waitForTimeout(Math.min(310,Math.max(50,Math.abs(remaining)*380)));}
    finally{await page.keyboard.up(key);}
    await page.waitForTimeout(48);
  }
  throw Error('Cannot reach '+axis+' '+to);
}

async function openActivity(x,label,key) {
  await stage.focus();
  await walk('x',x);
  await walk('y',3.09);
  const door=street.getByRole('button',{name:new RegExp('前往.*'+label)});
  if (!(await door.isVisible())) await page.keyboard.press('ArrowDown',{delay:110});
  await door.click();
  await page.locator('#entry[data-activity-modal=true]').waitFor();
  await activity.locator('body').waitFor();
  const child=page.frames().find(frame=>new URL(frame.url()).pathname===`/activities/${key}/`);
  assert.ok(child);
  return child;
}

async function leave(control) {
  const before=await mark();
  await control.click();
  await page.locator('#entry[data-activity-modal=false]').waitFor();
  await state('rest','street-still',before);
}

try {
  await page.goto(root+'?audio-probe');
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
  await page.getByRole('button',{name:'确认角色',exact:true}).click({timeout:45000});
  await scene('crowd-street');
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
  await state('rest','street-still');
  await stage.focus();
  steps.push('title-to-street');
  let from=await mark();
  await walk('x',-4.35);
  await state('walk','street-motion',from);
  await state('rest','street-still',from);
  steps.push('walk-to-rest');
  await walk('y',1.42);
  from=await mark();
  await street.getByRole('button',{name:/对话.*面包房店员/}).click();
  const talk=street.locator('#world-modal');
  await talk.waitFor();
  await state('chat','dialogue-open',from);
  await waitEvent('voice','bakery-talk/line-0',undefined,from);
  await talk.getByRole('button',{name:'继续'}).click();
  await waitEvent('voice','bakery-talk/line-1',undefined,from);
  from=await mark();
  await page.keyboard.press('Escape');
  await talk.waitFor({state:'hidden'});
  await state('rest','street-still',from);
  steps.push('dialogue-and-restore');

  const board=await openActivity(-2.65,'棋牌桌','board');
  from=await mark();
  await activity.locator('button[data-action="club.start"][data-arg="gomoku"]').click();
  await state('focus','gomoku',from);
  await board.waitForFunction(()=>window.__boardClub.read().canAct);
  await activity.locator('button[data-action="gomoku.place"][data-arg="112"]').click();
  await board.waitForFunction(()=>window.__boardClub.read().board.cells.filter(Boolean).length>=2);
  await leave(activity.getByRole('button',{name:'返回街坊',exact:true}));
  steps.push('gomoku-and-restore');

  const fish=await openActivity(3.45,'河口试钓','fishing');
  await fish.waitForFunction(()=>window.fishingPreview?.().flow.current==='idle');
  from=await mark();
  await activity.getByRole('button',{name:/钓鱼动作/}).click();
  await fish.waitForFunction(()=>window.fishingPreview().flow.current==='waiting');
  await state('focus','fishing-waiting',from);
  await media(fish,'pond.flac');
  await state('focus','fishing-bite',from);
  await fish.waitForFunction(()=>window.stemProof.events.some(item=>item.id==='fishing.bite'));
  await leave(activity.getByRole('button',{name:'退出钓鱼'}));
  steps.push('fishing-wait-bite-and-restore');

  const evidence=await snapshot();
  assert.equal(evidence.starts.length,5);
  assert.equal(new Set(evidence.starts.map(track=>track.at)).size,1);
  assert.equal(new Set(evidence.starts.map(track=>track.frames)).size,1);
  assert.equal(evidence.stops,0);
  const changes=evidence.events.filter(event=>event.type==='stem-state');
  for(const event of changes){
    assert.equal(event.origin,evidence.starts[0].at);
    assert.ok(Math.abs((event.at-event.origin)*84/60-event.beat)<1e-6);
    if(event.changed) {
      const end=event.at+60/84;
      const ramps=evidence.ramps.filter(item=>Math.abs(item.at-end)<1e-6);
      assert.ok(ramps.length>=5);
    }
  }
  const stateTargets=(id,reason)=>changes.find(item=>item.id===id&&item.reason===reason).targets;
  assert.ok(stateTargets('walk','street-motion')[2]>stateTargets('rest','street-still')[2]);
  assert.ok(stateTargets('chat','dialogue-open')[0]<stateTargets('rest','street-still')[0]);
  assert.ok(stateTargets('focus','gomoku')[3]>stateTargets('rest','street-still')[3]);
  assert.ok(stateTargets('focus','fishing-waiting')[3]>stateTargets('rest','street-still')[3]);
  assert.ok(evidence.playing.some(file=>file.endsWith('/clear-ambience.flac')));
  assert.ok(!evidence.playing.some(file=>file.endsWith('/clear.flac')));
  assert.deepEqual(errors,[]);
  const build=await (await page.request.get(root+'build-info.json')).json();
  console.log(JSON.stringify({build,steps,starts:evidence.starts,stops:evidence.stops,changes},null,2));
} catch(error){
  console.error(JSON.stringify({steps,errors,events:(await snapshot()).events.slice(-17)}));
  if(process.env.ADAPTIVE_SCREENSHOT) await page.screenshot({path:process.env.ADAPTIVE_SCREENSHOT}).catch(()=>{});
  throw error;
} finally { await browser.close(); }
