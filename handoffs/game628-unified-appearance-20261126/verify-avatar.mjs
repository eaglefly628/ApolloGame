import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.GAME628_AVATAR_URL ?? 'http://127.0.0.1:18931/';
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page = await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
const button = name => page.getByRole('button',{name,exact:true});
const editor = page.frameLocator('#preview');
const frame = () => page.frames().find(child=>child.parentFrame()===page.mainFrame());
const errors=[];
const reports=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')console.error(message.text());});
await page.addInitScript(()=>{
  window.avatarEvidence=[];
  window.soleEvidence=[];
  window.addEventListener('game628:street-avatar',e=>window.avatarEvidence.push(e.detail));
  window.addEventListener('game628:f2-contact',e=>{if(window.soleEvidence.length<1000)window.soleEvidence.push(e.detail);});
});
const shot=name=>page.screenshot({path:`evidence/${name}.png`});
const click=id=>editor.locator('#'+id).click();
const select=(field,index)=>click(`${field}-${index}-available`);
const verify=(field,index)=>editor.locator(`#${field}-${index}-selected`).waitFor();
async function openEditor(){
  await button('点击进入游戏').click();
  await page.locator('#confirm:enabled').waitFor({timeout:45000});
}
async function move(street,key,goal){
  await page.keyboard.down(key);
  try{await street.waitForFunction(goal,null,{timeout:45000});}
  finally{await page.keyboard.up(key);}
}
async function runStreet(name,expectLook,body){
  await button('确认角色').click();
  await page.locator('#instructions').waitFor({timeout:40000});
  await page.locator('#entry-curtain').waitFor({state:'hidden'});
  const street=frame();
  const player=()=>street.evaluate(()=>({
    model:window.apolloPrototype.snapshot().player.Model3D.modelKey,
    position:window.apolloPrototype.position(),
    location:document.querySelector('#scene-stage').dataset.streetLocation,
    mesh:window.avatarEvidence.at(-1),
  }));
  const front=await player();
  assert.ok(front.model.includes('.v2.'+body+'.'));
  assert.equal(front.mesh.key,front.model);
  assert.equal(front.mesh.body,body);
  for(const [key,value] of Object.entries(expectLook))assert.equal(front.mesh.look[key],value,key);
  assert.equal(front.location,'A 前街');
  await shot(name+'-front');
  await move(street,'ArrowUp',()=>window.apolloPrototype.position().y < -4.5);
  await move(street,'ArrowDown',()=>window.apolloPrototype.position().y > -4.35);
  await shot(name+'-passage');
  await move(street,'ArrowUp',()=>window.apolloPrototype.position().y < -12.3);
  const back=await player();
  assert.equal(back.location,'B 后街');
  assert.equal(back.model,front.model);
  await page.keyboard.press('Escape');
  await button('继续游戏').click();
  await page.locator('#street-card').waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='preview');
  await move(street,'ArrowDown',()=>window.apolloPrototype.position().y > -11.8);
  assert.equal((await player()).model,front.model);
  const samples=await street.evaluate(()=>window.soleEvidence);
  assert.ok(samples.length>0);
  const maxSoleError=Math.max(...samples.map(x=>Math.abs(x.height)));
  assert.ok(maxSoleError<0.001,`Foot contact error: ${maxSoleError}`);
  assert.deepEqual(await street.evaluate(()=>window.apolloPrototype.errors()),[]);
  await shot(name+'-back');
  reports.push({name,front,back,soleSamples:samples.length,maxSoleError});
  await button('菜单').click();
  await button('返回标题').click();
}
try{
  await page.goto(new URL('?avatar-probe=1&sole-probe=1',url).href);
  await openEditor();
  await verify('starter',1);
  await shot('default-editor');
  await runStreet('default',{starter:1,hair:32,hairColor:3,glasses:0},'0110');
  await openEditor();
  await select('starter',0);
  await verify('starter',0);
  await click('tab-body');
  await select('build',2);
  await verify('build',2);
  await click('tab-hair');
  await select('hair',5);
  await verify('hair',5);
  await click('tab-face');
  await click('face-picker-brows');
  await select('brows',2);
  await verify('brows',2);
  await click('face-picker-nose');
  await select('nose',1);
  await verify('nose',1);
  await click('tab-extras');
  await select('glasses',4);
  await verify('glasses',4);
  await click('extras-picker-facialHair');
  await select('moustache',2);
  await verify('moustache',2);
  await select('beard',3);
  await verify('beard',3);
  await shot('custom-editor');
  await runStreet('custom',{starter:0,hair:5,brows:2,nose:1,glasses:4,moustache:2,beard:3},'0210');
  await page.reload();
  await openEditor();
  await verify('starter',0);
  await click('tab-body');
  await verify('build',2);
  await click('tab-extras');
  await verify('glasses',4);
  assert.deepEqual(errors,[]);
  await writeFile('evidence/avatar-browser.json',JSON.stringify({reports,restoredAfterReload:true},null,2)+'\n');
  console.log(reports.map(({name,front,maxSoleError})=>({name,model:front.model,maxSoleError})));
}finally{await browser.close();}
