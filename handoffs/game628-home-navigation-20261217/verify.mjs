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

const origin = 'http://127.0.0.1:21678';
const output = new URL('./evidence/garden/', import.meta.url);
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
  assert.doesNotMatch(report.arrival.footer, /休息/);
  assert.match(report.arrival.footer, /向下走.*去后街/);
  await walk('x', 52.5);
  await record('yard-approach', true);
  assert.match(report['yard-approach'].footer, /向右走.*进后院/);
  // Sample a single continuous crossing so input latency cannot reverse the walk.
  await frame.evaluate(() => {
    window.seamSamples = [];
    function sample() {
      const {x, camera} = window.townSlice();
      window.seamSamples.push({x, pivot: camera.pivotX});
      if (x < 53.1 && window.seamSamples.length < 600) requestAnimationFrame(sample);
    }
    sample();
  });
  await walk('x', 53.15);
  const samples = await frame.evaluate(() => window.seamSamples);
  const crossing = samples.findIndex(point => point.x >= 52.92);
  assert.ok(crossing > 0);
  const before = samples[crossing - 1];
  const after = samples[crossing];
  report.seam = {before, after};
  assert.ok(after.pivot > before.pivot && after.pivot - before.pivot <= 3 * (after.x - before.x) + .01);
  await walk('x', 54.39);
  await record('yard', true);
  assert.ok(report.yard.camera.pivotX > 55);
  await walk('x', 53.45);
  await record('yard-return-approach', true);
  assert.match(report['yard-return-approach'].footer, /向左走.*回小屋/);
  await walk('x', 49);
  assert.equal((await read()).camera.pivotX, report.arrival.camera.pivotX);

  await walk('x', 49.56);
  await hold('s', 900);
  await record('off-axis');
  assert.equal(report['off-axis'].place, 'home');
  assert.equal(report['off-axis'].navigation.length, 0);
  await walk('x', 49.06);
  await page.waitForTimeout(450);
  await record('front-door', true);
  assert.equal(report['front-door'].place, 'home');
  assert.match(report['front-door'].footer, /去后街/);

  await btn('布置').click();
  await btn('圆木凳').click();
  const beforeDecor = await read();
  await hold('s', 650);
  const duringDecor = await read();
  assert.equal(duringDecor.place, 'home');
  assert.equal(duringDecor.z, beforeDecor.z);
  assert.equal(duringDecor.navigation.length, 0);
  await btn('取消').click();
  await btn('布置').waitFor();
  await btn('布置').click();
  await btn('圆木凳').click();
  for (let i = 0; i < 5; i++) await btn('右').click();
  await btn('确认').click();
  await frame.waitForFunction(() => window.caseEvidence.read().homeFurniture?.stool);
  const arrangement = (await read()).furniture;
  await travel('s', 'street');
  await record('street', true);
  assert.match(report.street.footer, /向上走.*回小屋/);
  await travel('w', 'home');
  await record('street-return', true);
  assert.deepEqual(report['street-return'].navigation,
    [{action: 'leave-home', result: 'finished'}, {action: 'enter-home', result: 'finished'}]);
  assert.doesNotMatch(report['street-return'].footer, /休息/);
  assert.deepEqual(report['street-return'].placed, report.arrival.placed);
  assert.deepEqual(report['street-return'].furniture, arrangement);
  await walk('z', -60.24);
  await frame.locator('#town-stage').focus();
  await page.keyboard.press('e');
  await place('street');
  await record('manual-exit');
  await frame.locator('#town-stage').focus();
  await page.keyboard.press('e');
  await place('home');
  await record('manual-return');
  assert.equal(report['manual-return'].navigation.length, 2);
  assert.deepEqual(report['manual-return'].furniture, arrangement);

  await page.setViewportSize({width: 844, height: 390});
  await walk('z', -61.5);
  await walk('x', 52.5);
  const hint = frame.getByText('向右走 · 进后院', {exact: true});
  await hint.waitFor();
  const rect = await hint.boundingBox();
  assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 844 && rect.y + rect.height <= 390);
  report.narrowHint = rect;
  await record('yard-hint-844x390', true);
  assert.deepEqual(report.errors, []);
} finally {
  await save();
  await browser.close();
}
