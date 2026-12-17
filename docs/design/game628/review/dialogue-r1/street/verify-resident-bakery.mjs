import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.DIALOGUE_ORIGIN ?? 'http://127.0.0.1:24347';
const evidence = new URL(process.env.DIALOGUE_EVIDENCE ?? './evidence/normal-resident-bakery/', import.meta.url);
const build = await fetch(origin + '/build-info.json').then(response => response.json());
assert.ok(build.buildId.startsWith('G628-STREET-DIALOGUE-'));
const report = { build: build.buildId, viewport: [1440, 810], entry: '普通标题 → 确认角色 → 小屋', steps: {}, errors: [] };
const checkFeedback = process.env.DIALOGUE_CHECK_GREETING_FEEDBACK === '1';
const preferredResident = process.env.DIALOGUE_RESIDENT_ID;
const save = () => writeFile(new URL('route.json', evidence), JSON.stringify(report, null, 2) + '\n');
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, reducedMotion: 'reduce' });
page.setDefaultTimeout(60000);
page.on('pageerror', error => report.errors.push(error.message));
let frame;

const id = name => frame.locator('#' + name);
const button = name => frame.getByRole('button', { name, exact: true });
const scene = () => frame.evaluate(() => {
  const { x, z, clock, camera, motion, morning } = window.townSlice();
  const { minute, events, townDay } = window.caseEvidence.read();
  const dialogueEvents = events.filter(event => event.id === 'street-greeting:' + townDay + ':resident-03').length;
  return { x, z, clock, camera, motion, minute, dialogueEvents, place: morning.place, room: morning.room };
});
async function shot(name, extra = {}) {
  report.steps[name] = { ...await scene(), ...extra };
  await save();
  await page.screenshot({ path: new URL(name + '.png', evidence).pathname, timeout: 75000 });
}
const wait = (fn, arg = null, timeout = 60000) => frame.waitForFunction(fn, arg, { polling: 120, timeout });
const idle = () => wait(() => window.townSlice().motion === 'idle');
async function walk(axis, target, fast = false, timeout = 38000) {
  await id('town-stage').focus();
  await frame.evaluate(({ axis, target, fast, timeout }) => new Promise((resolve, reject) => {
    const sign = Math.sign(target - window.townSlice()[axis]);
    const code = axis === 'x' ? (sign > 0 ? 'KeyD' : 'KeyA') : (sign > 0 ? 'KeyS' : 'KeyW');
    const key = (type, name = code) => window.dispatchEvent(new KeyboardEvent(type, { code: name, bubbles: true }));
    if (fast) key('keydown', 'ShiftLeft');
    if (sign) key('keydown');
    const deadline = performance.now() + timeout;
    function sample() {
      const view = window.townSlice();
      const arrived = (view[axis] - target) * sign >= 0;
      if (!arrived && performance.now() < deadline) { setTimeout(sample, 25); return; }
      if (sign) key('keyup');
      if (fast) key('keyup', 'ShiftLeft');
      if (arrived) resolve();
      else reject(new Error('route blocked at ' + view.x + ', ' + view.z + ' → ' + axis + '=' + target));
    }
    sample();
  }), { axis, target, fast, timeout });
}
async function chaseResident(rear = false) {
  const deadline = Date.now() + 85000;
  while (Date.now() < deadline) {
    const target = await frame.evaluate(({ rearStreet, preferred }) => {
      const prompt = document.getElementById('street-prompt-resident');
      if (prompt?.getClientRects().length) {
        const match = prompt.dataset.action?.match(/resident-greeting:(resident-\d+)/);
        if (match && (!preferred || match[1]===preferred)) {
          return { id: match[1], prompt: true, text: prompt.textContent };
        }
      }
      const { x, z } = window.townSlice();
      const snapshots = window.apolloPrototype.snapshot();
      return window.caseEvidence.crowd().leases
        .filter(row => !row.driver && (!preferred || row.id===preferred) && !['resident-03', 'resident-08'].includes(row.id) && snapshots[row.id]?.Visibility?.visible)
        .map(row => ({ id: row.id, x: row.point.x, z: row.point.z, dist: Math.hypot(row.point.x - x, row.point.z - z) }))
        .filter(row => row.dist <= 13 && (rearStreet ? row.z >= -15.6 && row.z <= -12 : row.z >= .75 && row.z <= 4.45))
        .sort((a, b) => a.dist - b.dist)[0];
    }, { rearStreet:rear, preferred:preferredResident });
    if (target?.prompt) {
      await frame.evaluate(actor => {
        const prompt = document.getElementById('street-prompt-resident');
        if (prompt?.dataset.action?.endsWith('resident-greeting:' + actor)) prompt.click();
      }, target.id);
      try { await id('street-line').waitFor({ timeout: 1800 }); return target; }
      catch { continue; }
    }
    if (!target) { await page.waitForTimeout(700); continue; }
    const position = await scene();
    if (Math.abs(position.z - target.z) > 1.15) await walk('z', target.z, false, 2400).catch(() => {});
    await walk('x', target.x, true, 3600).catch(() => {});
  }
  throw new Error('No reachable ordinary resident produced a greeting prompt on this route');
}
async function measure(panel, speaker, line, choice) {
  const result = await frame.evaluate(({ panel, speaker, line, choice }) => {
    const box = name => document.getElementById(name).getBoundingClientRect().toJSON();
    return { panel: box(panel), speaker: box(speaker), line: box(line), choice: box(choice), viewport: [innerWidth, innerHeight] };
  }, { panel, speaker, line, choice });
  assert.ok(result.panel.left >= 0 && result.panel.right <= result.viewport[0] && result.panel.bottom <= result.viewport[1]);
  assert.ok(result.speaker.bottom <= result.line.top && result.line.bottom <= result.choice.top, JSON.stringify(result));
  assert.ok(result.choice.height >= 44, JSON.stringify(result.choice));
  return result;
}
async function activateDoor(expected) {
  for (let retry = 0; retry < 12; retry++) {
    if ((await scene()).place === expected) return;
    await id('town-stage').focus();
    await page.keyboard.press('e');
    await page.waitForTimeout(280);
  }
  await wait(place => window.townSlice().morning.place === place, expected, 15000);
}

async function finishResident(rear = false) {
  const resident = await chaseResident(rear);
  const residentBefore = await scene();
  const speaker = await id('street-speaker').innerText();
  const duplicate = speaker + '向你打了招呼。';
  const notice = () => id('notice-text').textContent({timeout:500}).catch(() => null);
  if (checkFeedback) {
    await wait(actor => {
      const state=window.caseEvidence.read();
      return state.events.some(event=>event.id==='street-greeting:'+state.townDay+':'+actor);
    },resident.id,12000);
    // Observe the rendered notice on consecutive frames after the greeting completes.
    const stillVisible = await frame.evaluate(message => new Promise(resolve => {
      let frames=0, visible=false;
      function sample(){
        const node=document.getElementById('notice-text');
        visible ||= Boolean(node?.getClientRects().length&&node.textContent===message);
        if(++frames===3)resolve(visible);else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }),duplicate);
    assert.equal(stillVisible,false,'resident greeting also appeared as system feedback');
  }
  await shot('resident-speaking', { resident, speaker, systemNotice:await notice(),
    line: await id('street-line').innerText(), choice: await button('结束交谈').innerText(),
    layout: await measure('footer','street-speaker','street-line','resident-close') });
  assert.equal(await frame.evaluate(() => window.caseEvidence.crowd().dialogue), resident.id);
  await button('结束交谈').click();
  await id('street-line').waitFor({state:'hidden'});
  assert.equal(await frame.evaluate(() => window.caseEvidence.crowd().dialogue), undefined);
  if (checkFeedback) assert.notEqual(await notice(),duplicate,'expired greeting returned after closing the bubble');
  await walk('x', residentBefore.x + .20);
  assert.ok((await scene()).x > residentBefore.x);
  await shot('resident-finished');
}

async function verifyUnrelatedFeedback(){
  await walk('x',49.03);
  await activateDoor('home');
  await walk('z',-61.47);
  await walk('x',48.65);
  await id('home-table-cue').getByRole('button',{name:/放在桌上/}).click();
  await id('bag-panel').waitFor();
  await frame.getByRole('button',{name:/蓝杯.*1/}).click();
  await button('放到桌上').click();
  const feedback=id('home-table-cue').getByRole('status').filter({hasText:'杯子已放好'});
  await feedback.waitFor({timeout:14000});
  assert.equal(await frame.evaluate(()=>window.caseEvidence.read().placed['home:table']),'cup');
  await shot('unrelated-task-feedback',{text:await feedback.innerText()});
}

try {
  if (process.env.DIALOGUE_RUNTIME_ONLY==='1') {
    const shell=new URL('/__resident_feedback_checks',origin).href;
    const play='/play.html?entryAttempt=resident-feedback&qa=1&face=v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1';
    await page.route(shell,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><iframe id="preview" src="${play}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`}));
    await page.goto(shell,{waitUntil:'domcontentloaded'});
    report.entry='实际 play.html → 小屋';
  } else {
    await page.goto(origin);
    await page.getByRole('button', { name: '点击进入游戏', exact: true }).click();
    await page.locator('#entry[data-face-ready=true]').waitFor({timeout:150000});
    await page.frameLocator('#preview').getByRole('button', { name: '确认角色', exact: true }).click();
    await page.locator('#entry-curtain').waitFor({ state: 'hidden', timeout:90000 });
  }
  frame = await (await page.waitForSelector('#preview')).contentFrame();
  await wait(() => window.townSlice?.()?.morning?.place === 'home');
  await walk('z', -59.78);
  await activateDoor('street');
  if (process.env.DIALOGUE_RESIDENT_ONLY === '1') {
    await walk('x', 46.2);
    await finishResident(true);
    if (checkFeedback) await verifyUnrelatedFeedback();
  } else {
  await walk('x', 52.03);
  await walk('z', 1.05, true);
  await walk('x', 59.9, true);
  await idle();
  const opening = await scene();
  if (opening.clock < '07:00') {
    await id('town-stage').focus();
    await page.keyboard.press('e');
    const closed = frame.getByText('门牌：07:00 开门。', {exact:true});
    await closed.waitFor({ timeout: 3500 }).catch(() => {});
    if (await closed.isVisible()) {
      assert.equal((await scene()).place, 'street');
      await shot('bakery-before-open');
    }
  }
  if ((await scene()).place === 'street') {
    await wait(() => window.townSlice().clock >= '07:00', null, 170000);
    await shot('bakery-door-in-range');
    await activateDoor('bakery');
  }
  await wait(() => window.apolloPrototype.snapshot()['resident-03']?.Visibility?.visible, null, 110000);
  await walk('z', -40.45);
  await walk('x', 59.42);
  await button('和桂兰打招呼').waitFor();
  await idle();
  await shot('guilan-approach');
  const flat = await id('town-stage').locator('canvas').first().boundingBox();
  const before = await scene();
  await button('和桂兰打招呼').click();
  await id('bakery-dialogue').waitFor();
  assert.deepEqual(await id('town-stage').locator('canvas').first().boundingBox(), flat);
  assert.equal(await id('bakery-dialogue-title').innerText(), '许桂兰');
  assert.equal(await id('bakery-dialogue-line').innerText(), '许桂兰向你打了招呼。');
  await shot('guilan-speaking', { layout: await measure('bakery-dialogue','bakery-dialogue-title','bakery-dialogue-line','bakery-continue'), choice:'继续' });
  await button('继续').click();
  await id('bakery-dialogue').waitFor({state:'hidden'});
  assert.equal((await scene()).dialogueEvents, before.dialogueEvents + 1);
  assert.equal(await frame.evaluate(() => document.activeElement.id), 'town-stage');
  await walk('x', 60.05);
  await shot('guilan-finished');
  await walk('z', -38.62);
  await activateDoor('street');
  await shot('guilan-back-on-street');
  if (process.env.DIALOGUE_BAKERY_ONLY !== '1') await finishResident();
  }
  assert.deepEqual(report.errors, []);
  report.complete = true;
  await save();
  console.log(build.buildId, Object.keys(report.steps));
} catch (error) {
  report.failure = String(error);
  if (frame) report.end = await scene().catch(() => null);
  await save();
  await page.screenshot({path:new URL('blocked.png',evidence).pathname,timeout:20000}).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
