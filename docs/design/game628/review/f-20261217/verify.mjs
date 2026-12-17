import assert from "node:assert/strict";
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page=await browser.newPage({recordVideo:{dir:"movie",size:{width:1440,height:810}},viewport:{width:1440,height:810}});
page.setDefaultTimeout(65000);
page.on('pageerror',e=>console.error(e.message));
page.on('console',m=>{if(/error|GL_INVALID|GL ERROR/i.test(m.text()))console.error(m.text().slice(0,650))});
const origin=process.argv[2]??'http://127.0.0.1:21992/';
const stats={build:await fetch(origin+'build-info.json').then(r=>r.json()).then(x=>x.buildId),errors:[],frames:{}};
page.on('pageerror',e=>stats.errors.push(String(e)));
page.on('console',m=>{if(/Shader Error|GL_INVALID|VALIDATE_STATUS/.test(m.text()))stats.errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)stats.errors.push(r.status()+' '+r.url());});
const {writeFile}=await import('node:fs/promises');

try{
  await page.addInitScript(()=>{
window.paintAudit={object:0,player:0,legacy:0};
const proto=WebGL2RenderingContext.prototype,old=proto.shaderSource;
proto.shaderSource=function(shader,src){
 if(src.includes('fWaxPosition=position'))window.paintAudit.object++;
 if(src.includes('fWaxPoint = position'))window.paintAudit.player++;
 if(src.includes('vec2 tilt=mat2')||src.includes('float wax=noise(tilt'))window.paintAudit.legacy++;
 return old.call(this,shader,src);
}
});
await page.goto(origin);
  await page.getByRole('button', {name: '点击进入游戏', exact: true}).click();
  await page.locator('#entry[data-face-ready=true]').waitFor();
  await page.frameLocator('#preview').getByRole('button', {name: '确认角色', exact: true}).click();
  await page.waitForFunction(()=>{const el=document.querySelector('#entry-curtain');return el?.hidden||el?.dataset.state==='failed';},null,{timeout:100000});
  if(!await page.locator('#entry-curtain').isHidden()){
    const diagnostics=await Promise.all(page.frames().map(async f=>[f.url(),await f.evaluate(()=>({text:document.body?.innerText.slice(0,550),hasStage:!!document.querySelector('#town-stage'),state:!!window.townSlice,perf:performance.getEntriesByType('resource').length})).catch(e=>String(e))]));
    console.error(JSON.stringify(diagnostics));await page.screenshot({path:'entry-failure.png'});
    throw Error('Title entry curtain did not clear');
  }
  const match = f => f.url().includes('/play.html');
  const frame = page.frames().find(match) ?? await page.waitForEvent('framenavigated', {predicate: match});
  const btn = name => frame.getByRole('button', {name, exact: true});
  const read = () => frame.evaluate(() => {
    const v = window.townSlice();
    const s = window.caseEvidence.read();
    return {x: v.x, z: v.z, place: v.morning.place, camera: v.camera,
      navigation: v.homeNavigation, model:v.modelKey, room:v.morning.room, clock:v.clock, stats:window.fTA?.stats(), placed: s.placed, furniture: s.homeFurniture,
      footer: document.querySelector('#footer').innerText};
  });
  const place = name => frame.waitForFunction(dest => window.townSlice?.().morning.place === dest, name);
  await place('home');
  await btn('布置').waitFor();
  await frame.locator('.town-world-surface').click({position: {x: 14, y: 80}});
  async function walk(axis, target) {
    await frame.locator('#town-stage').focus();
    const sign = Math.sign(target - (await read())[axis]);
    if (!sign) return;
    const key = axis === 'x' ? (sign > 0 ? 'd' : 'a') : (sign > 0 ? 's' : 'w');
    await page.keyboard.down(key);
    try {
      await frame.waitForFunction(({axis, target, sign}) =>
        (window.townSlice()[axis] - target) * sign >= 0, {axis, target, sign}, {timeout: 30000});
    } catch (error) {
      console.error('Blocked walking', axis, target, await read());
      throw error;
    } finally { await page.keyboard.up(key); }
  }

  async function travel(key, dest) {
    await frame.locator('#town-stage').focus();
    await page.keyboard.down(key);
    try {
      await frame.waitForFunction(to => window.townSlice().morning.place === to &&
        window.townSlice().homeNavigation.at(-1)?.result === 'finished', dest, {timeout: 30000});
      await page.waitForTimeout(300);
      assert.equal((await read()).place, dest, 'Holding movement must not send the player back');
    } finally { await page.keyboard.up(key); }
  }
async function shot(n){
 await page.waitForTimeout(500)
 console.log(n,stats.frames[n]=await read());
 await page.screenshot({path:n+'.png'})
}
await shot('home')
await travel('s','street')
await shot('rear')
await walk('x',52)
await walk('z',1.15)
await shot('lane')
await walk('x',59.9)
await walk('z',2.2)
await shot('wax')
await page.keyboard.press('f')
await shot('base')
await page.keyboard.press('f')
await shot('again')
// Walk from the visible stop into the door's existing interaction radius.
await frame.locator('#town-stage').focus();
const target={x:60,z:.98};
async function precise(axis,goal,sprint=false){
 await frame.evaluate(({axis,goal,sprint})=>new Promise((resolve,reject)=>{
   const v=window.townSlice(),dir=Math.sign(goal-v[axis]);
   if(Math.abs(goal-v[axis])<.05){resolve();return}
   const code=axis==='x'?(dir>0?'KeyD':'KeyA'):(dir>0?'KeyS':'KeyW');
   const press=(type,key=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:key,bubbles:true}));
   const deadline=performance.now()+39000;
   if(sprint)press('keydown','ShiftLeft');
   press('keydown');
   function step(){
    if((window.townSlice()[axis]-goal)*dir>=0){
      press('keyup');if(sprint)press('keyup','ShiftLeft');resolve();return
    }
    if(performance.now()>deadline){press('keyup');if(sprint)press('keyup','ShiftLeft');reject(Error('Could not walk to '+axis+' '+goal));return}
    setTimeout(step,13)
   }
   step()
 }),{axis,goal,sprint});
}
await precise('x',target.x);
await precise('z',target.z);

await frame.waitForFunction(()=>townSlice().clock>='07:00')
await shot('door')
await frame.locator('#town-stage').focus()
for(let i=0;i<6;i++){
 await page.keyboard.press('e')
 await page.waitForTimeout(400)
 if(await frame.evaluate(()=>townSlice().morning.room))break
}
await frame.waitForFunction(()=>townSlice().morning.room,null,{timeout:5000})
await page.waitForTimeout(1200)
await shot('inside')
assert.equal(stats.frames.inside.camera.fov,16.6);
const trim=await frame.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/baked-f-bakery-pantry.glb')));
assert.equal(trim,true,'the interior shelf art must really load');

await page.keyboard.press('f')
await shot('inside-base')
await page.keyboard.press('f');
await btn('回梧桐街').click();
await frame.waitForFunction(()=>!townSlice().morning.room);

stats.compiled=await frame.evaluate(()=>window.paintAudit);
stats.homeAssets=await frame.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name).filter(x=>/atelier-.*glb/.test(x)));
assert(stats.compiled.player&&stats.compiled.object&&!stats.compiled.legacy);
assert(stats.homeAssets.length>0);
assert.deepEqual(stats.errors,[]);
stats.pass=true;
}catch(err){stats.error=String(err);throw err}
finally{await writeFile('route.json',JSON.stringify(stats,null,2));await page.context().close();await browser.close()}
