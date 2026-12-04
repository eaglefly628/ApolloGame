import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
await mkdir('evidence',{recursive:true});
const {readFile}=await import('node:fs/promises');
const results=JSON.parse(await readFile('evidence/browser.json','utf8').catch(()=> '{}'));
try {
  for(const [kind,parking] of [['scooter',5.15],['ebike',11],['bicycle',8.1]].filter(([kind])=>!process.argv[2]||kind===process.argv[2])){
    const page=await browser.newPage({viewport:{width:1280,height:860}});
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
    page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url());});
    await page.goto(process.env.VEHICLE_URL??'http://127.0.0.1:21936/');
    await page.getByRole('button',{name:'游客进入',exact:true}).click();
    await page.getByRole('button',{name:'确认角色',exact:true}).click();
    const frame=page.frames().find(frame=>frame.url().includes('/prototype'));
    assert.ok(frame);
    const wait=(test,value)=>frame.waitForFunction(test,value,{timeout:60000});
    const read=()=>frame.evaluate(()=>({
      bike:window.apolloPrototype.bicycle(),
      camera:window.apolloPrototype.roadFrame(),
      player:window.apolloPrototype.snapshot().player.Transform,
    }));
    try{await wait(()=>window.apolloPrototype?.roadFrame()?.zoom);}
    catch(error){console.error('street readiness',await frame.locator('body').innerText(),errors);throw error;}
    await frame.locator('canvas').first().click({position:{x:40,y:40}});
    const walkTo=(code,axis,goal,sign)=>frame.evaluate(([code,axis,goal,sign])=>new Promise((resolve,reject)=>{
      const send=type=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
      const until=performance.now()+20000;
      send('keydown');
      function check(){
        const here=window.apolloPrototype.snapshot().player.Transform[axis];
        if((here-goal)*sign>=0){send('keyup');resolve();}
        else if(performance.now()>=until){send('keyup');reject(Error(code+' blocked at '+here));}
        else requestAnimationFrame(check);
      }
      check();
    }),[code,axis,goal,sign]);
    await walkTo('KeyD','x',parking-.10,1);
    await walkTo('KeyS','y',4.12,1);
    const curbX=(await read()).player.x;
    if(Math.abs(curbX-parking)>.35){
      const direction=curbX<parking?1:-1;
      await walkTo(direction>0?'KeyD':'KeyA','x',parking,direction);
    }
    const curb=await read();
    assert.ok(curb.player.y<=4.18);
    await page.screenshot({path:'evidence/'+kind+'-curb.png'});
    await page.keyboard.press('KeyE');
    await wait(kind=>window.apolloPrototype.bicycle().mounted&&window.apolloPrototype.bicycle().kind===kind,kind);
    await wait(()=>window.apolloPrototype.bicycle().poseErrors&&window.apolloPrototype.roadFrame().zoom.distance>22);
    const mounted=await read();
    const drivingKey=kind==='ebike'?'KeyD':'KeyA';
    await page.keyboard.down(drivingKey);
    await wait(([x,sign])=>sign*(window.apolloPrototype.bicycle().x-x)>.72&&window.apolloPrototype.bicycle().speed>.015,
      [parking,kind==='ebike'?1:-1]);
    const moving=await read();
    if(kind==='scooter'){
      await wait(()=>{const s=window.apolloPrototype.bicycle();return s.pushing&&s.kickPhase>.28&&s.kickPhase<.49;});
      await page.screenshot({path:'evidence/scooter-push.png'});
    }
    await page.keyboard.up(drivingKey);
    await wait(()=>window.apolloPrototype.bicycle().speed<.002);
    const stopped=await read();
    if(kind!=='bicycle')assert.ok(stopped.bike.poseErrors.hands.every(x=>x<.035),kind+' grip '+JSON.stringify(stopped.bike.poseErrors));
    await page.screenshot({path:'evidence/'+kind+'-mounted.png'});
    await page.keyboard.press('KeyQ');
    await wait(()=>['turned','turn-blocked'].includes(window.apolloPrototype.bicycle().result));
    const turned=await read();
    assert.equal(turned.bike.result,'turned',kind+' U-turn '+JSON.stringify(turned.bike));
    const prev=turned.bike.turnOrigin;
    const cross=(turned.bike.x-prev.x)*Math.cos(prev.heading)-(turned.bike.y-prev.y)*Math.sin(prev.heading);
    assert.ok(Math.abs(cross)<.002);
    assert.ok(Math.abs(Math.cos(turned.bike.heading-prev.heading)+1)<1e-5);
    await page.keyboard.press('KeyE');
    await wait(()=>!window.apolloPrototype.bicycle().mounted);
    const dismounted=await read();
    assert.ok(dismounted.player.y<4.2);
    assert.deepEqual(errors,[]);
    results[kind]={curb,mounted,moving,stopped,turned,dismounted,cross};
    await writeFile('evidence/browser.json',JSON.stringify(results,null,2)+'\n');
    console.log(kind,moving.bike.speed,stopped.bike.poseErrors,cross);
    await page.close();
  }
}finally{await browser.close();}
