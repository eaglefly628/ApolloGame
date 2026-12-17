import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  await page.addInitScript(()=>{
    window.variants=[];
    window.starts=0;
    window.addEventListener('game628:activity-audio',event=>{
      if(event.detail.type==='effect-variant') window.variants.push(event.detail.id);
    });
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args){
      window.starts++;
      return start.apply(this,args);
    };
  });
  await page.goto('http://127.0.0.1:20951/?audio-probe');
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).waitFor();
  for(let i=0;i<5;i++) await page.keyboard.press('Tab');
  const seen=await page.evaluate(()=>({variants:window.variants,starts:window.starts}));
  assert.deepEqual(seen.variants,['menu.move.1','menu.move.2','menu.move.3','menu.move.4','menu.move.1']);
  assert.ok(seen.starts>=10);
  console.log(JSON.stringify(seen));
} finally{
  await browser.close();
}
