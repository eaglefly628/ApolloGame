import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const endpoint = process.argv[2] ?? 'http://127.0.0.1:19007';
const browser = await chromium.launch({channel:'chrome', headless:true,
  args:process.platform==='darwin'?['--use-angle=metal']:[]});
await mkdir(new URL('evidence/',import.meta.url),{recursive:true});
const evidence=name=>new URL('evidence/'+name,import.meta.url);
const observations={};
const baseline=JSON.parse(await readFile(new URL('scenes/my-home-v5-bounce-base.json',import.meta.url)));

try {
  for(const [name,scene,viewport,candidate] of [
    ['baseline','my-home-v5-bounce-base',{width:1672,height:941},false],
    ['candidate','my-home-v5',{width:1672,height:941},true],
    ['narrow','my-home-v5',{width:390,height:844},true],
  ]){
    const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',r=>{if(!r.ok() && !r.url().endsWith('favicon.ico'))errors.push(r.url());});
    await page.goto(new URL('/?scene='+scene,endpoint).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.apolloPrototype,null,{timeout:45000});
    const click=label=>page.getByRole('button',{name:label,exact:true}).click();
    const state=()=>page.evaluate(()=>window.apolloPrototype.snapshot());
    const camera=(await state()).camera.Camera3D;
    if(name==='candidate')assert.deepEqual(camera,observations.baseline?.camera ?? {...baseline.manifest.entities.camera.Camera3D,type:'Camera3D'});

    const capture=async(phase,lamp,label)=>{
      await page.waitForFunction(({phase,lamp,candidate})=>{
        const w=window.apolloPrototype.snapshot();
        const expectedSun=phase==='night'?0:.86;
        const lampValue=lamp?5.6:0;
        const matching=w.sun.Light3D.intensity===expectedSun &&
          w['sconce-glow'].Light3D.intensity===lampValue &&
          w[`weather-${phase}-home-floor`].Visibility.visible;
        if(!candidate)return matching;
        return matching && (w['sofa-oak-bounce'].Light3D.dirY === (phase==='day'?.48:-1)) &&
          (w['sofa-oak-bounce'].Light3D.intensity === (lamp?0:1.38)) &&
          (w['weather-night-home-floor'].Material3D.emissiveIntensity === (lamp?.15:0));
      },{phase,lamp,candidate});
      const current=await state();
      assert.deepEqual(current.camera.Camera3D,camera);
      assert.equal(current.ambient.Light3D.intensity,phase==='night'?.56:1.18);
      const direct=Object.values(current).filter(entity=>entity.Light3D?.kind!=='ambient' &&
        entity.Light3D?.intensity>0).length;
      assert.ok(direct<=3);
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      if(label)await page.screenshot({path:fileURLToPath(evidence(name+'-'+label+'.png')),timeout:60000});
      return {direct,sun:current.sun.Light3D,ambient:current.ambient.Light3D};
    };
    const day=await capture('day',false,'day');
    await click('夜晚');
    const nightOff=await capture('night',false,'night-off');
    await click('灯亮');
    const nightOn=await capture('night',true,'night-on');
    if(name==='candidate'){
      await click('灯灭');
      await capture('night',false);
      await click('白天');
      await click('灯亮');
      await capture('day',true);
      await click('灯灭');
      await capture('day',false);
    }
    assert.deepEqual(await page.evaluate(()=>window.apolloPrototype.errors()),[]);
    assert.deepEqual(errors,[]);
    observations[name]={camera,day,nightOff,nightOn};
    await page.close();
  }
}finally{await browser.close();}
await writeFile(evidence('browser.json'),JSON.stringify(observations,null,2)+'\n');
