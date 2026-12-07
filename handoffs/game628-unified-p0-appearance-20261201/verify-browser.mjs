import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve, relative, isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const base = 'http://127.0.0.1:19074/';
const build = 'G628-SWITCH-12-FACE-eafd5471d2000b08';
const here = fileURLToPath(new URL('.',import.meta.url));
const r4 = resolve(here,'../game628-my-home-r4-integrated-20261126/dist');
const homeFile = resolve(r4,'scenes/my-home-v5.json');
const world = JSON.parse(await readFile(resolve(here,'../game628-town-npc-runtime-20261201/dist/world.json'),'utf8'));
const key = 'game628.appearance.v1';
const browser = await chromium.launch({channel:'chrome',args:[...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),'--enable-unsafe-swiftshader']});
const starterLook = {starter:1,eyes:3,brows:4,nose:3,mouth:3,hair:32,hairColor:3,skin:0,iris:0,outfit:1,glasses:0,moustache:0,beard:0,headShape:1};
const cases = [
  {name:'first',selection:{body:'0110',look:starterLook}},
  {name:'male',stored:{body:'0201',look:{...starterLook,starter:0,hair:5,headShape:6}}},
  {name:'custom-female',stored:{body:'0000',look:{...starterLook,headShape:11,hairColor:0,hair:2}}},
  {name:'older-missing-head',stored:{body:'0100',look:Object.fromEntries(Object.entries({...starterLook,starter:0,hair:3}).filter(([field])=>field!=='headShape'))}},
];
const reports = [];
const failures = [];
try {
  for (const item of cases) {
    const context = await browser.newContext({viewport:{width:1280,height:820},reducedMotion:'reduce'});
    const page = await context.newPage();
    page.on('response',response=>{if(response.status()>=400)failures.push([item.name,response.status(),new URL(response.url()).pathname]);});
    await page.addInitScript(()=>{
      window.appearanceEvidence=[];
      window.addEventListener('game628:street-avatar',event=>window.appearanceEvidence.push(event.detail));
    });
    const params = new URL('?avatar-probe=1',base);
    const response = await page.goto(params.href);
    assert.equal(response.headers()['x-game628-build'],build);
    if (item.stored) {
      await page.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[key,item.stored]);
      await page.reload();
    }
    const rawBefore = await page.evaluate(key=>localStorage.getItem(key),key);
    assert.equal(rawBefore,item.stored ? JSON.stringify(item.stored) : null);
    const editor = page.frameLocator('#preview');
    const frame = () => page.frames().find(f=>f.parentFrame()===page.mainFrame());
    const button = name=>page.getByRole('button',{name,exact:true});
    await button('点击进入游戏').click();
    await editor.locator('#workbench-confirm:enabled').waitFor({timeout:45000});
    await page.locator('#entry[data-face-ready=true]').waitFor({timeout:45000});
    const confirmed = item.selection??{...item.stored,look:{headShape:1,...item.stored.look}};
    const draft = await frame().evaluate(()=>{
      const scene = window.apolloPrototype;
      return {body:scene.shownAvatar().slice(7),look:Object.fromEntries(Object.entries(scene.snapshot())
        .filter(([id])=>id.startsWith('draft-')).map(([id,entity])=>[id.slice(6),Number(entity.State.current)]))};
    });
    assert.deepEqual(draft,confirmed);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),rawBefore);
    if(item.name==='first')await page.screenshot({path:resolve(here,'evidence/first-editor.png')});
    await editor.locator('#workbench-confirm').click();
    await page.locator('#entry[data-screen=street]').waitFor({timeout:45000});
    await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
    const street=frame();
    const snapshot=()=>street.evaluate(()=>({
      key:window.apolloPrototype.snapshot().player.Model3D.modelKey,
      visible:window.appearanceEvidence.at(-1),
      place:document.querySelector('#scene-stage').dataset.streetLocation,
      face:new URLSearchParams(location.search).get('face'),
    }));
    const front=await snapshot();
    assert.equal(front.place,'A 前街');
    assert.equal(front.key,front.visible.key);
    assert.deepEqual(front.visible.look,confirmed.look);
    assert.ok(front.visible.meshes.includes('head'));
    if(item.name==='first')await page.screenshot({path:resolve(here,'evidence/first-front.png')});
    await page.keyboard.down('ArrowUp');
    try {await street.waitForFunction(()=>window.apolloPrototype.position().y < -12.3,null,{timeout:45000});}
    finally {await page.keyboard.up('ArrowUp');}
    const back=await snapshot();
    assert.equal(back.place,'B 后街');
    assert.equal(back.key,front.key);
    if(item.name==='first')await page.screenshot({path:resolve(here,'evidence/first-back.png')});
    const persisted=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    assert.deepEqual(persisted,confirmed);
    if (item.name==='first' || item.name==='male') {
      const proof=await readFile(resolve(here,'evidence/probe-web/p0-home.js'));
      await page.route(base+'__p0-home?*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><div id="stage" style="width:960px;height:640px"></div><script src="/__p0-home.js"></script>'}));
      await page.route(base+'__p0-home.js',route=>route.fulfill({contentType:'text/javascript',body:proof}));
      await page.route(base+'__p0-r4-scene',route=>route.fulfill({path:homeFile}));
      await page.route(base+'__p0-town-player',route=>route.fulfill({json:world.entities.player}));
      await page.route(base+'__p0-r4/art/**',route=>{
        const pathname=new URL(route.request().url()).pathname.replace('/__p0-r4/','');
        const file=resolve(r4,pathname);
        const local=relative(r4,file);
        assert.ok(local && !local.startsWith('..') && !isAbsolute(local));
        return route.fulfill({path:file});
      });
      await page.goto(base+'__p0-home?'+new URLSearchParams({face:front.face,'avatar-probe':'1'}).toString());
      await page.waitForFunction(()=>window.p0HomeError||window.appearanceEvidence.length,null,{timeout:45000});
      const room=await page.evaluate(()=>({error:window.p0HomeError,visible:window.appearanceEvidence.at(-1),
        player:window.p0Home?.player(),render:window.p0Home?.stats()}));
      assert.equal(room.error,undefined);
      assert.equal(room.player.modelKey,front.key);
      assert.equal(room.visible.key,front.key);
      assert.deepEqual(room.visible.look,front.visible.look);
      assert.ok(room.visible.meshes.includes('head'));
      await page.waitForFunction(()=>window.p0Home.stats().models>=8,null,{timeout:45000});
      await page.screenshot({path:resolve(here,'evidence/'+item.name+'-r4-probe.png')});
      reports.push({name:item.name,draft,front,back,persisted,room});
    } else reports.push({name:item.name,draft,front,back,persisted});
    await context.close();
    console.log('Passed',item.name);
  }
  assert.deepEqual(failures,[]);
  await writeFile(resolve(here,'evidence/browser.json'),JSON.stringify({build,reports,failures},null,2)+'\n');
} finally {await browser.close();}
