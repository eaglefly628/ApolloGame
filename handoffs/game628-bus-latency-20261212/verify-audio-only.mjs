import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { installAudioAudit } from './audio-audit.mjs';

const origin=process.env.G628_BUS_URL??'http://127.0.0.1:22029/';
const browser=await chromium.launch({channel:'chrome'});
try{
  const context=await browser.newContext();
  const page=await context.newPage();
  await installAudioAudit(page);
  await page.route(url=>['/fixture','/play.html'].includes(url.pathname), route=>{
    const child=new URL(route.request().url()).pathname==='/play.html';
    return route.fulfill({contentType:'text/html',body:child?
      `<script type="module">import {postBusAudio} from '/assets/g628-bus-audio.mjs'; window.cross=postBusAudio;</script>`:
      `<button>Unlock</button><iframe></iframe><script type="module">
      import {bindBusAudio} from '/assets/g628-bus-audio.mjs';
      const frame=document.querySelector('iframe'); bindBusAudio(frame,65); frame.src='/play.html?entryAttempt=audio-fixture';
      </script>`});
  });
  await page.goto(new URL('/fixture',origin).href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Unlock'}).click();
  const frame=await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForFunction(()=>typeof window.cross==='function');
  await page.waitForFunction(()=>window.busAudioAudit.decoded,null,{timeout:15000});
  await frame.evaluate(()=>window.cross('board'));
  await page.waitForFunction(()=>window.busAudioAudit.audio.some(row=>row.nativeStarted),null,{timeout:10000});
  const opened=context.waitForEvent('page');
  await page.evaluate(()=>{window.open('about:blank');});
  const other=await opened;
  for(const tab of [page,other]){
    const cdp=await context.newCDPSession(tab);
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  }
  await other.bringToFront();
  await page.waitForFunction(()=>!document.hasFocus(),null,{polling:100,timeout:12000});
  await frame.evaluate(()=>window.cross('alight'));
  const observed=count=>page.waitForFunction(count=>window.busAudioAudit.pcm.filter(row=>row.estimatedOutputAt&&
    performance.timeOrigin+performance.now()>row.estimatedOutputAt+50).length===count,
  count,{polling:100,timeout:15000});
  await observed(1);
  const first=await page.evaluate(()=>window.busAudioAudit.messages.find(row=>row.crossing==='alight'));
  await frame.evaluate(message=>{
    parent.postMessage(message,location.origin);
    parent.postMessage(message,location.origin);
  },first);
  await page.waitForFunction(()=>window.busAudioAudit.messages.length===4,null,{polling:100});
  const inactive=await page.evaluate(()=>window.busAudioAudit);
  assert.equal(inactive.pcm.length,1);
  assert.equal(inactive.pcm[0].focused,false);
  await page.bringToFront();
  const resumed=await page.evaluate(()=>window.busAudioAudit);
  await frame.evaluate(()=>window.cross('board'));
  await page.waitForFunction(()=>window.busAudioAudit.audio.filter(row=>row.asset==='bus-cabin.flac'&&row.nativeStarted).length===2);
  await frame.evaluate(()=>window.cross('alight'));
  await observed(2);
  const evidence=await page.evaluate(()=>window.busAudioAudit);
  assert.deepEqual(evidence.pcm.map(row=>row.sequence),[2,4]);
  assert.deepEqual(evidence.errors,[]);
  await writeFile(new URL('audio-only.json',import.meta.url),JSON.stringify({
    kind:'same-origin protocol fixture, no gameplay',inactive,resumed,evidence},null,2)+'\n');
}finally{
  await browser.close();
}
