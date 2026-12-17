import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const endpoint=process.env.GAME628_SERVICE_URL ?? 'http://127.0.0.1:20960/';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await page.addInitScript(()=>{
  const proof=window.serviceProof={events:[],media:[],starts:[],faders:[],stops:0};
  window.addEventListener('game628:activity-audio',e=>proof.events.push(e.detail));
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    proof.media.push({element:this,url:new URL(this.src).pathname});
    return play.apply(this,arguments);
  };
  const start=AudioBufferSourceNode.prototype.start;
  const connect=AudioBufferSourceNode.prototype.connect;
  AudioBufferSourceNode.prototype.connect=function(destination){
    if(this.loop && this.buffer?.duration>20 && destination instanceof GainNode) proof.faders.push(destination.gain);
    return connect.apply(this,arguments);
  };
  AudioBufferSourceNode.prototype.start=function(at){
    if(this.loop && this.buffer?.duration>20){
      this.serviceStem=true;
      proof.starts.push({at,frames:this.buffer.length});
    }
    return start.apply(this,arguments);
  };
  const stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop=function(){
    if(this.serviceStem)proof.stops++;
    return stop.apply(this,arguments);
  };
});
const steps=[];
let evidence;
const action=(type,place,visit,open)=>page.evaluate(action=>window.game628ServiceAudioProbe(action),{type,place,visit,open});
const ready=file=>page.waitForFunction(file=>window.serviceProof.media.some(({element,url})=>
  url.endsWith('/'+file)&&!element.paused&&element.currentTime>0),file,{timeout:15000});
const reads=file=>page.evaluate(file=>window.serviceProof.media.filter(row=>row.url.endsWith('/'+file))
  .map(({element})=>({volume:element.volume,loop:element.loop,paused:element.paused,at:element.currentTime})),file);
const stemCue=(id,reason,count=1)=>page.waitForFunction(({id,reason,count})=>window.serviceProof.events.filter(e=>
  ['stem-start','stem-state'].includes(e.type)&&e.id===id&&e.reason===reason).length===count,{id,reason,count},{timeout:12000});
const faders=(silent)=>page.waitForFunction(silent=>{
  const gains=window.serviceProof.faders;
  return gains.length===5 && gains.every(gain=>gain.value<.001)===silent;
},silent,{timeout:12000});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`Volume ${actual} expected ${expected}`);

try{
  await page.goto(new URL('?audio-probe&service-audio-probe=1',endpoint).href);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).waitFor();
  assert.equal(await action('service.enter','town-bank','title-attempt'),false);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
  await page.getByRole('button',{name:'确认角色',exact:true}).click({timeout:45000});
  const street=page.frameLocator('#preview');
  await street.locator('#scene-stage[data-interaction-scene="crowd-street"]').waitFor({timeout:45000});
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
  await stemCue('rest','street-still');
  await ready('clear-ambience.flac');
  await page.waitForFunction(()=>window.serviceProof.starts.length===5);

  for (const [index,[place,file]] of [
    ['town-bank','bank.flac'],['town-clinic','hospital.flac'],
    ['town-bank','bank.flac'],['town-clinic','hospital.flac'],
  ].entries()){
    const visit='service-qa-'+index;
    const oldStarts=(await reads(file)).length;
    assert.equal(await action('service.enter',place,visit),true);
    assert.equal(await action('service.enter',place,visit),false);
    assert.equal(await action('service.exit',place,'stale'),false);
    await stemCue('silent',place,Math.floor(index/2)+1);
    await faders(true);
    await ready(file);
    const before=(await reads(file)).at(-1);
    near(before.volume,.65*.50);
    assert.ok(before.loop);
    assert.equal((await reads(file)).length,oldStarts+1);
    assert.ok((await reads('clear-ambience.flac')).at(-1).paused);
    assert.equal(await action('service.dialogue',place,'stale',true),false);
    assert.equal(await action('service.dialogue',place,visit,true),true);
    const during=(await reads(file)).at(-1);
    near(during.volume,.65*.50*.43);
    assert.equal(await action('service.dialogue',place,visit,true),false);
    assert.equal(await action('service.dialogue',place,visit,false),true);
    const after=(await reads(file)).at(-1);
    near(after.volume,before.volume);
    assert.equal((await reads(file)).length,oldStarts+1);
    assert.ok(after.at>=before.at);
    assert.equal(await action('service.exit',place,visit),true);
    assert.equal(await action('service.exit',place,visit),false);
    assert.ok((await reads(file)).at(-1).paused);
    await ready('clear-ambience.flac');
    await stemCue('rest','street-still',index+2);
    await faders(false);
    steps.push({place,visit,before:before.volume,during:during.volume,after:after.volume});
  }
  const proof=await page.evaluate(()=>({
    starts:window.serviceProof.starts,stops:window.serviceProof.stops,
    events:window.serviceProof.events.filter(e=>['stem-start','stem-state','service','effect'].includes(e.type)),
  }));
  assert.equal(proof.starts.length,5);
  assert.equal(proof.stops,0);
  assert.equal(new Set(proof.starts.map(s=>s.at)).size,1);
  for(const name of ['door.open','door.close'])assert.equal(proof.events.filter(e=>e.type==='effect'&&e.id===name).length,4);
  assert.equal(proof.events.filter(e=>['stem-start','stem-state'].includes(e.type)&&e.id==='rest'&&e.reason==='street-still').length,5);
  assert.ok(proof.events.filter(e=>e.type==='stem-state').every(e=>e.origin===proof.starts[0].at));
  assert.deepEqual(errors,[]);
  const build=await (await page.request.get(new URL('build-info.json',endpoint).href)).json();
  evidence={build,fixture:'committed service actions on the real title/street audio candidate',steps,...proof};
} finally {
  await browser.close();
}
console.log(JSON.stringify(evidence,null,2));
