import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.GAME628_AVATAR_URL ?? 'http://127.0.0.1:18953/';
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page = await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
const button = name => page.getByRole('button',{name,exact:true});
const editor = page.frameLocator('#preview');
const frame = () => page.frames().find(child=>child.parentFrame()===page.mainFrame());
const errors=[];
const reports=[];
const identity = await page.request.get(new URL('build-info.json',url).href);
const build = await identity.json();
assert.equal(identity.headers()['x-game628-build'], build.buildId);
const failedResources=[];
page.on('response', r=>{ if(r.status()>=400) { failedResources.push([r.status(),r.url()]); console.error('HTTP',r.status(),r.url()); } });
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')console.error(message.text());});
await page.addInitScript(()=>{
  window.avatarEvidence=[];
  window.testPadButtons=[];
  Object.defineProperty(navigator,'getGamepads',{value:()=>[{
    connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:window.testPadButtons.includes(i)})),
  }]});
  window.addEventListener('game628:street-avatar',e=>window.avatarEvidence.push(e.detail));
});
const shot=name=>page.screenshot({path:`evidence/${name}.png`});
const click=id=>editor.locator('#'+id).click();
const select=(field,index)=>click(`${field}-${index}-available`);
const verify=(field,index)=>editor.locator(`#${field}-${index}-selected`).waitFor();
async function padTap(index){
  await page.evaluate(index=>{window.testPadButtons=[index];},index);
  await page.waitForTimeout(100);
  await page.evaluate(()=>{window.testPadButtons=[];});
  await page.waitForTimeout(100);
}
async function openEditor(method='click'){
  if(method==='gamepad')await padTap(0);
  else if(method==='keyboard'){await button('点击进入游戏').focus();await page.keyboard.press('Enter');}
  else await button('点击进入游戏').click();
  await editor.locator('#workbench-confirm:enabled').waitFor({timeout:45000});
  await page.locator('#entry[data-face-ready=true]').waitFor({timeout:40000});
}
async function move(street,key,goal){
  await page.keyboard.down(key);
  try{await street.waitForFunction(goal,null,{timeout:45000});}
  finally{await page.keyboard.up(key);}
}
async function runStreet(name,expectLook,body){
  await click('workbench-confirm');
  await page.locator('#entry[data-screen=street]').waitFor({timeout:40000});
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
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
  assert.deepEqual(await street.evaluate(()=>window.apolloPrototype.errors()),[]);
  await shot(name+'-back');
  reports.push({name,front,back});
  await button('菜单').click();
  await button('返回标题').click();
  return {front,back};
}
try{
  await page.goto(new URL('?avatar-probe=1',url).href);
  await button('点击进入游戏').waitFor();
  await shot('approved-title');
  await openEditor('gamepad');
  await frame().waitForFunction(()=>document.activeElement?.id==='avatar-framing');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await frame().waitForFunction(()=>document.activeElement?.id==='avatar-framing');
  await padTap(13);
  await frame().waitForFunction(()=>document.activeElement?.id!=='avatar-framing');
  await padTap(12);
  await frame().waitForFunction(()=>document.activeElement?.id==='avatar-framing');
  await click('tab-body');
  await verify('starter',1);
  await shot('default-editor');
  await runStreet('default',{starter:1,hair:32,hairColor:3,glasses:0},'0110');
  await openEditor('keyboard');
  await click('tab-body');
  await select('starter',0);
  await verify('starter',0);
  await select('build',2);
  await verify('build',2);
  await click('tab-head');
  await select('headShape',2);
  await verify('headShape',2);
  await click('tab-hair');
  await select('hair',5);
  await verify('hair',5);
  await editor.locator('#tab-face,#tab-face-selected').click();
  await click('face-picker-brows');
  await select('brows',2);
  await verify('brows',2);
  await click('face-picker-nose');
  await select('nose',1);
  await verify('nose',1);
  await click('tab-extras');
  await editor.locator('#extras-picker-glasses,#extras-picker-glasses-selected').click();
  await select('glasses',4);
  await verify('glasses',4);
  await click('extras-picker-facialHair');
  await select('moustache',2);
  await verify('moustache',2);
  await select('beard',3);
  await verify('beard',3);
  await shot('custom-editor');
  const customLook={starter:0,hair:5,brows:2,nose:1,glasses:4,moustache:2,beard:3,headShape:2};
  const custom=await runStreet('custom',customLook,'0210');
  await page.reload();
  const reopened=new URL(page.url());
  assert.equal(reopened.origin,new URL(url).origin);
  assert.equal(reopened.searchParams.has('face'),false);
  await openEditor();
  await click('tab-body');
  await verify('starter',0);
  await verify('build',2);
  await click('tab-head');
  await verify('headShape',2);
  await click('tab-extras');
  await editor.locator('#extras-picker-glasses,#extras-picker-glasses-selected').click();
  await verify('glasses',4);
  await page.setViewportSize({width:390,height:844});
  await shot('narrow-restore');
  await page.setViewportSize({width:1280,height:820});
  const restored=await runStreet('restored',customLook,'0210');
  for(const street of ['front','back']){
    assert.equal(restored[street].model,custom[street].model);
    assert.deepEqual(restored[street].mesh.look,custom[street].mesh.look);
    assert.deepEqual([...restored[street].mesh.meshes].sort(),[...custom[street].mesh.meshes].sort());
  }
  await openEditor();
  await page.locator('#preview').evaluate(node=>{
    node.src='/prototype?scene=reference-walk&face=v1.0121&entryAttempt=legacy-check';
  });
  await frame().waitForFunction(()=>document.querySelector('#scene-curtain')?.hidden&&Boolean(window.apolloPrototype),null,{timeout:45000});
  const legacy = await frame().evaluate(()=>window.apolloPrototype.snapshot().player.Model3D.modelKey);
  assert.equal(legacy,'street-player-performances-martial.face-v1-0121');
  assert.deepEqual(errors,[]);
  assert.deepEqual(failedResources,[]);
  await writeFile('evidence/avatar-browser.json',JSON.stringify({buildId:build.buildId, reports,restoredAfterReload:true, legacy},null,2)+'\n');
  console.log(build.buildId, reports.map(({name,front})=>({name,model:front.model})));
}finally{await browser.close();}
