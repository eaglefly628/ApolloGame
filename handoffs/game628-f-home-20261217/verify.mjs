import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin = process.env.HOME_PREVIEW || 'http://127.0.0.1:21991';
const furnitureOnly=process.argv.includes('--furniture');
const output = new URL(furnitureOnly?'./evidence/furniture/':'./evidence/', import.meta.url);
const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal']});
const report = {build: await (await fetch(origin + '/build-info.json')).json(), errors: [], browser: 'Chrome on Mac'};
const save = () => writeFile(new URL('route.json', output), JSON.stringify(report, null, 2) + '\n');
try {
  const page = await browser.newPage({viewport: {width: 960, height: 540}});
  page.setDefaultTimeout(100000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
  page.on('response', response => {
    if (response.status() >= 400) report.errors.push(response.status() + ' ' + response.url());
  });
  await page.goto(origin);
  await page.getByRole('button', {name: '点击进入游戏', exact: true}).click();
  await page.locator('#entry[data-face-ready=true]').waitFor();
  await page.frameLocator('#preview').getByRole('button', {name: '确认角色', exact: true}).click();
  await page.locator('#entry-curtain').waitFor({state: 'hidden'});
  const match = f => f.url().includes('/play.html');
  const frame = page.frames().find(match) ?? await page.waitForEvent('framenavigated', {predicate: match});
  const btn = name => frame.getByRole('button', {name, exact: true});
  const read = () => frame.evaluate(() => {
    const v = window.townSlice();
    const s = window.caseEvidence.read();
    return {x: v.x, z: v.z, place: v.morning.place, camera: v.camera,
      navigation: v.homeNavigation, placed: s.placed, furniture: s.homeFurniture,
      footer: document.querySelector('#footer').innerText};
  });
  const place = name => frame.waitForFunction(dest => window.townSlice?.().morning.place === dest, name);
  await place('home');
  await btn('布置').waitFor();
  await frame.locator('.town-world-surface').click({position: {x: 14, y: 80}});
  async function record(name, screenshot = false) {
    report[name] = await read();
    await save();
    if (screenshot) await page.screenshot({path: new URL(name + '.png', output).pathname});
    const {x, z, place, footer} = report[name];
    console.log(name, x, z, place, JSON.stringify(footer));
  }

  async function walk(axis, target) {
    await frame.locator('#town-stage').focus();
    await frame.evaluate(({axis,target})=>new Promise((resolve,reject)=>{
      const start=window.townSlice();
      const sign=Math.sign(target-start[axis]);
      if(!sign) return resolve();
      const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
      const key=type=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
      const deadline=performance.now()+30000;
      key('keydown');
      function advance(){
        const state=window.townSlice();
        if(state.morning.place!=='home'||performance.now()>deadline){
          key('keyup');
          return reject(Error('Unexpected route '+state.x+' '+state.z));
        }
        if((state[axis]-target)*sign>=-.001){
          key('keyup');
          return resolve();
        }
        requestAnimationFrame(advance);
      }
      advance();
    }),{axis,target});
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

  await record('arrival', true);
  if (!furnitureOnly) {
    await walk('z',-60.29);
    await walk('x',46.72);
    await record('threshold',true);
    await walk('x',45.18);
    await record('bath-entry',true);
    await walk('z',-62.1);
    await record('bath',true);
    await walk('z',-60.22);
    await walk('x',49.55);
    await walk('z',-61.48);
    await walk('x',54.1);
    await record('yard',true);
    await walk('x',51.2);
    await walk('z',-60.91);
    await record('bed',true);
    await btn('上床休息').click();
    await btn('确认睡到下一清晨').click();
    await frame.waitForFunction(()=>window.caseEvidence.read().townDay===2);
    await record('morning',true);
    await walk('z',-61.42);
    await walk('x',49.05);
    await travel('s','street');
    await record('street',true);
    await travel('w','home');
    await record('returned',true);
  }
  await btn('布置').click();
  await btn('木桌').click();
  await btn('↑').click();
  await btn('↑').click();
  await record('table',true);
  const checkButtons = async () => {
    const boxes = await frame.evaluate(() => [...document.querySelectorAll('#home-decor-panel button')].map(el=>{
      const box=el.getBoundingClientRect();
      const panel=el.closest('#home-decor-panel').getBoundingClientRect();
      return {label:el.innerText,w:box.width,h:box.height,inside:box.right<=panel.right+1 && box.bottom<=innerHeight};
    }));
    assert.ok(boxes.length===9 && boxes.every(b=>b.inside && b.h>=43 && b.w>=43),JSON.stringify(boxes));
    return boxes;
  };
  report.buttons=await checkButtons();
  if (furnitureOnly) {
    await page.setViewportSize({width:844,height:390});
    await record('compact',true);
    report.compactButtons=await checkButtons();
  }
  assert.ok(await btn('确认').isEnabled());
  await btn('确认').click();
  await frame.waitForFunction(()=>window.caseEvidence.read().homeFurniture?.table);
  await btn('布置').click();
  await btn('圆木凳').click();
  await btn('→').click();
  await record('stool',true);
  assert.ok(await btn('确认').isEnabled());
  await btn('确认').click();
  await btn('布置').waitFor();
  await record('saved');
  assert.ok(report.saved.furniture.table && report.saved.furniture.stool);
  await page.reload();
  await page.getByRole('button',{name:'点击进入游戏'}).click();
  await page.locator('#entry[data-face-ready=true]').waitFor();
  await page.frameLocator('#preview').getByRole('button',{name:'确认角色'}).click();
  await page.frameLocator('#preview').getByRole('button',{name:'布置'}).waitFor();
  const next=page.frames().find(match) ?? await page.waitForEvent('framenavigated',{predicate:match});
  await next.getByRole('button',{name:'布置'}).waitFor();
  report.reloaded=await next.evaluate(()=>window.caseEvidence.read().homeFurniture);
  assert.deepEqual(report.reloaded,report.saved.furniture);
  assert.deepEqual(report.errors,[]);
} finally {
  await save();
  await browser.close();
}
