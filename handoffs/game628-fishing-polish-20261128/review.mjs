import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const output = new URL('review/', import.meta.url);
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  for (const [port,view] of [[20873,'side'],[20874,'side'],[20874,'front']]) {
    const page=await browser.newPage({viewport:{width:1440,height:940}});
    const tag=(port===20873?'old':'new')+'-'+view;
    const path=file=>new URL(tag+'-'+file,output).pathname;
    await page.clock.install({time:new Date('2026-11-28T12:00:00')});
    await page.goto('http://127.0.0.1:'+port+'/?view='+view);
    await page.waitForFunction(()=>window.fishingPreview?.()?.view?.phase==='idle');
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+50)));
    await page.keyboard.press('KeyF');
    const rows=[];
    let previous=-1;
    const frames=new Map([[16,'lift'],[37,'load'],[51,'release'],[port===20873?62:67,'flight'],[port===20873?76:83,'touch']]);
    for(let i=0;i<93;i++){
      await page.clock.runFor(17);
      const sample=await page.evaluate(()=>window.fishingPreview());
      if(sample.flow.current!=='casting' || sample.flow.elapsed===previous) continue;
      const name=[...frames].find(([frame])=>sample.flow.elapsed>=frame);
      if(name){
        await page.screenshot({path:path(name[1]+'.jpg'),quality:92});
        frames.delete(name[0]);
      }
      rows.push({frame:sample.flow.elapsed,...sample.view});
      previous=sample.flow.elapsed;
    }
    assert.equal(frames.size,0,tag);
    await writeFile(path('trace.json'),JSON.stringify(rows,null,2)+'\n');
    await page.close();
  }
} finally {
  await browser.close();
}
