import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  const faults = [];
  page.on('pageerror',error=>faults.push(error.message));
  await page.addInitScript(() => {
    window.mixEvidence = {starts:[],ramps:[],stops:0};
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    const ramp = AudioParam.prototype.linearRampToValueAtTime;
    AudioBufferSourceNode.prototype.start = function (at) {
      window.mixEvidence.starts.push({at,length:this.buffer.length,loop:this.loop});
      return start.call(this,at);
    };
    AudioBufferSourceNode.prototype.stop = function () {
      window.mixEvidence.stops++;
      return stop.call(this);
    };
    AudioParam.prototype.linearRampToValueAtTime = function (value,at) {
      window.mixEvidence.ramps.push({value,at});
      return ramp.call(this,value,at);
    };
  });
  const requests = [];
  page.on('request',req=>{if(req.url().endsWith('.flac'))requests.push(req.url());});
  await page.goto(process.env.GAME628_AUDITION_URL ?? 'http://127.0.0.1:20950/audition.html');
  assert.equal(requests.length,0,'Stems load on the play gesture');
  await page.getByRole('button',{name:'播放',exact:true}).click();
  await page.getByRole('button',{name:'停止',exact:true}).waitFor();
  for (const label of ['轻快散步','与街坊聊天','专注等一等','安静停留']) {
    const button=page.getByRole('button',{name:label,exact:true});
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
  }
  const m=await page.evaluate(()=>window.mixEvidence);
  assert.equal(m.starts.length,5);
  assert.equal(new Set(m.starts.map(x=>x.at)).size,1);
  assert.equal(new Set(m.starts.map(x=>x.length)).size,1);
  assert.ok(m.starts.every(x=>x.loop));
  assert.equal(m.ramps.length,20);
  for(let i=0;i<m.ramps.length;i+=5) {
    const notes=m.ramps.slice(i,i+5);
    assert.equal(new Set(notes.map(x=>x.at)).size,1);
    const beat = (notes[0].at-m.starts[0].at) * 84 / 60;
    assert.ok(Math.abs(beat-Math.round(beat))<1e-6);
  }
  assert.notDeepEqual(m.ramps.slice(0,5).map(x=>x.value),m.ramps.slice(10,15).map(x=>x.value));
  await page.getByRole('button',{name:'停止',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.mixEvidence.stops),5);
  assert.equal(requests.length,5);
  assert.deepEqual(faults,[]);
  console.log('five stems share one start and loop length; four state changes on beat without restarting');
} finally {
  await browser.close();
}
