import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {HomeNavigation} from './home-navigation.mjs';

const home = {x: 49, y: -59.8};
const nav = new HomeNavigation();
let attempts = 0;
const step = (move, position = home, blocked = false, accept = false) => {
  nav.move = move;
  for (let i = 0; i < 12; i++) nav.step('home', position, blocked, 1 / 60, () => {
    attempts++;
    return accept;
  });
};
const flush = () => new Promise(resolve => setImmediate(resolve));
step({dx: 0, dy: 0});
step({dx: 0, dy: 1}, {...home, x: 49.6});
step({dx: 1, dy: .9});
step({dx: 0, dy: 1}, home, true);
await flush();
assert.equal(attempts, 0);
assert.equal(nav.hint('street', {x: 49.54, y: -14.47}), '向左对准门口');
step({dx: 0, dy: 1});
await flush();
assert.equal(attempts, 1);
for (let i = 0; i < 10; i++) step({dx: 0, dy: 1});
await flush();
assert.equal(attempts, 1, 'A failed save must not hammer the door while held');
step({dx: 0, dy: 0});
step({dx: 0, dy: 1}, home, false, true);
await flush();
assert.deepEqual(nav.events.map(x => x.result), ['rejected', 'finished']);
console.log('Unit door guards passed');

const origin = 'http://127.0.0.1:21686';
const output = new URL('./atelier/evidence/', import.meta.url);
const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal']});
const report = {build: await (await fetch(origin + '/build-info.json')).json(), errors: [], browser: 'Chrome on Mac'};
const save = () => writeFile(new URL('route.json', output), JSON.stringify(report, null, 2) + '\n');
try {
  const page = await browser.newPage({viewport: {width: 960, height: 540}});
  page.setDefaultTimeout(60000);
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

  async function hold(key, ms) {
    await frame.locator('#town-stage').focus();
    await page.keyboard.down(key);
    try { await page.waitForTimeout(ms); }
    finally { await page.keyboard.up(key); }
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
  await frame.evaluate(() => new Promise(resolve => {
    const key = type => window.dispatchEvent(new KeyboardEvent(type,{code:'KeyA',bubbles:true}));
    key('keydown');
    function tick() {
      if (window.townSlice().x > 51.201) return requestAnimationFrame(tick);
      key('keyup');
      resolve();
    }
    tick();
  }));
  await walk('z',-60.91);
  await record('bed',true);
  await btn('上床休息').click();
  await btn('确认睡到下一清晨').click();
  await frame.waitForFunction(()=>window.caseEvidence.read().townDay===2);
  await record('morning',true);
  await walk('z',-61.42);
  await walk('x',49.05);
  await travel('s','street');
  await record('street');
  await travel('w','home');
  await record('returned',true);
  assert.deepEqual(report.errors,[]);
} finally {
  await save();
  await browser.close();
}
