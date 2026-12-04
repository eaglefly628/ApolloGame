import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal']});
const base=process.env.G628_P0_URL??'http://127.0.0.1:20919/';
await mkdir('evidence',{recursive:true});
try {
  const records=[];
  for(const baseline of [false,true]){
    const page=await browser.newPage({viewport:{width:1280,height:820}});
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url());});
    await page.addInitScript(()=>{
      window.p0Samples=[];
      addEventListener('game628:p0-contact',e=>window.p0Samples.push(e.detail));
    });
    const url=new URL(base);url.searchParams.set('avatar-probe','1');url.searchParams.set('sole-probe','1');
    if(baseline)url.searchParams.set('sole-baseline','1');
    await page.goto(url.href);
    await page.getByRole('button',{name:'点击进入游戏'}).click();
    await page.frameLocator('iframe[src*=appearance-preview]').locator('#workbench-confirm:enabled').click({timeout:60000});
    await page.locator('#entry[data-screen=street]').waitFor({timeout:60000});
    await page.locator('#entry-curtain').waitFor({state:'hidden'});
    const street=page.frames().find(frame=>frame!==page.mainFrame()&&new URL(frame.url()).searchParams.has('face'));
    assert.ok(street,'Confirmed workshop must enter the street host');
    const state=()=>street.evaluate(()=>window.apolloPrototype.snapshot().player);
    const waitClip=clip=>street.waitForFunction(name=>window.apolloPrototype.snapshot().player.AnimState3D.clip===name,clip);
    await waitClip('idle');
    const first=await state();
    assert.match(first.Model3D.modelKey,/\.v2\./);
    const face=new URL(street.url()).searchParams.get('face');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('game628.appearance.v1')));
    assert.equal(saved.look.starter,1);
    assert.equal(saved.look.hair,32);
    assert.equal(saved.look.hairColor,3);
    const segments=[];
    async function windowed(label,enter,clip,expectedMs=320){
      await street.evaluate(()=>window.p0Samples.length=0);
      const a=await state();
      await enter();
      await waitClip(clip);
      await street.waitForFunction(ms=>{const a=window.p0Samples;return a.length>2&&a.at(-1).time-a[0].time>=ms;},expectedMs,{timeout:10000});
      const b=await state();
      const samples=await street.evaluate(()=>window.p0Samples.slice());
      assert.ok(samples.every(sample=>sample.modelKey===first.Model3D.modelKey));
      segments.push({label,a,b,samples});
      return {a,b};
    }
    const start=await windowed('D 起步',()=>page.keyboard.down('d'),'walk',450);
    assert.ok(start.b.Transform.x>start.a.Transform.x+.15);
    const run=await windowed('左 Shift 走转跑',()=>page.keyboard.down('ShiftLeft'),'run',480);
    assert.ok(run.b.Transform.x>run.a.Transform.x+.28);
    assert.equal(run.b.Controllable.speed,.04);
    await windowed('松左 Shift 跑转走',()=>page.keyboard.up('ShiftLeft'),'walk');
    const reverse=await windowed('D 转 A',async()=>{await page.keyboard.up('d');await page.keyboard.down('a');},'walk',400);
    assert.ok(reverse.b.Transform.x<reverse.a.Transform.x-.15);
    assert.ok(reverse.b.FaceDir.x<0);
    const stop=await windowed('松 A 停步',()=>page.keyboard.up('a'),'idle',460);
    assert.ok(Math.abs(stop.b.Transform.x-stop.a.Transform.x)<.12);
    const w=await windowed('W 行走',()=>page.keyboard.down('w'),'walk',350);
    assert.ok(w.b.Transform.y<w.a.Transform.y-.12);
    await windowed('松 W',()=>page.keyboard.up('w'),'idle');
    const s=await windowed('右 Shift + S',async()=>{await page.keyboard.down('ShiftRight');await page.keyboard.down('s');},'run',390);
    assert.ok(s.b.Transform.y>s.a.Transform.y+.12);
    await windowed('松 S 跑停',()=>page.keyboard.up('s'),'idle',430);
    await page.keyboard.up('ShiftRight');
    await page.screenshot({path:'evidence/'+(baseline?'baseline':'candidate')+'-front.png'});
    records.push({baseline,face,saved,model:first.Model3D.modelKey,failures,segments});
    await writeFile('evidence/browser.json',JSON.stringify(records,null,2)+'\n');
    await page.close();
  }
  console.log(records.map(({baseline,model,segments,failures})=>({baseline,model,segments:segments.map(s=>s.label),failures})));
}finally{await browser.close();}
