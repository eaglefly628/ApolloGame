import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.ACTIVITY_SHOP_URL ?? 'http://127.0.0.1:20942/';
const browser = await chromium.launch({channel:'chrome', args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1280,height:820}, reducedMotion:'reduce'});
const frame = page.frameLocator('#preview');
const stage = frame.locator('#scene-stage');
const modal = frame.locator('#world-modal');
const caught = [];
page.on('pageerror', error => caught.push(error.message));
await page.addInitScript(() => {
  window.audioEvents = [];
  window.playingMedia = [];
  window.oscillators = 0;
  window.addEventListener('game628:activity-audio', ({detail}) => window.audioEvents.push(detail));
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    this.addEventListener('playing', () => window.playingMedia.push(new URL(this.currentSrc).pathname), {once:true});
    return play.call(this);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.oscillators += 1;
    return start.apply(this, args);
  };
});
const find = name => frame.getByRole('button',{name});
const scene = name => frame.locator(`#scene-stage[data-interaction-scene="${name}"]`).waitFor({timeout:45000});
const position = () => frame.locator('body').evaluate(() => window.apolloPrototype.position());
const mark = () => page.evaluate(() => window.audioEvents.length);
const event = (type, id, from = 0) => page.waitForFunction(({type,id,from}) =>
  window.audioEvents.slice(from).some(entry => entry.type === type && entry.id.startsWith(id)),
  {type,id,from},{timeout:8000});
const media = name => page.waitForFunction(name => window.playingMedia.some(path => path.endsWith('/'+name)),
  name,{timeout:12000});
const settleModal = () => modal.waitFor({state:'hidden'});

async function walk(axis, goal, tolerance = .13) {
  const until = Date.now() + 19000;
  while (Date.now() < until) {
    const error = goal - (await position())[axis];
    if (Math.abs(error) < tolerance) return;
    const key = axis === 'x' ? (error > 0 ? 'ArrowRight' : 'ArrowLeft') : (error > 0 ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.down(key);
    try {await page.waitForTimeout(Math.min(320,Math.max(40,Math.abs(error)*380)));}
    finally {await page.keyboard.up(key);}
    await page.waitForTimeout(55);
  }
  throw new Error(`Walk ${axis} ${goal}, stopped at ${JSON.stringify(await position())}`);
}
async function openItem(x, name) {
  await stage.focus();
  await walk('y',.31);
  await walk('x',x);
  await walk('y',-.49);
  await find(name).click();
  await modal.waitFor();
}

try {
  const url = new URL(base); url.search = '?shop=milk-tea&audio-probe';
  await page.goto(url.href);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
  await event('effect','ui.confirm');
  await page.getByRole('button',{name:'确认角色',exact:true}).click({timeout:45000});
  await scene('crowd-street');
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
  await stage.focus();
  await media('clear.flac'); await media('clear-ambience.flac');
  for (const [key,score,ambience] of [
    ['Digit4','drizzle','drizzle-ambience'],['Digit6','heavy-snow','heavy-snow-ambience'],
    ['Digit3','lyric-night','street-night'],['Digit5','clear','clear-ambience'],
  ]) {
    const from = await mark();
    await page.keyboard.press(key);
    await event('music',score,from); await event('ambience',ambience,from);
    await media(score+'.flac'); await media(ambience+'.flac');
  }
  await find(/进入.*奶茶/).click();
  await scene('milk-tea-room');
  await media('milk-tea.flac');
  await event('effect','shop.door-bell');

  for (let n = 0; n < 2; n++) {
    const from = await mark();
    await openItem(-1.18,/黑糖珍珠奶茶/);
    await event('effect','tea.cup-set',from);
    await modal.getByRole('button',{name:'确认购买'}).click();
    await event('effect','shop.checkout',from);
    assert.match(await modal.locator('#ticket-status').innerText(), /已购入/);
    await page.keyboard.press('Escape');
    await settleModal();
  }
  const quote = await mark();
  await openItem(1.18,/芋泥鲜奶/);
  assert.match(await modal.locator('#ticket-status').innerText(),/余额不足/);
  assert.match(await modal.locator('#ticket-wallet').innerText(), /14/);
  assert.equal(await modal.getByRole('button',{name:'确认购买'}).count(), 0);
  await event('effect','shop.no-funds',quote);
  await page.keyboard.press('Escape');
  await settleModal();

  await stage.focus();
  await walk('y',.64); await walk('x',0); await walk('y',1.12);
  await find(/出门.*梧桐街/).click();
  await scene('crowd-street');
  await event('effect','door.close');
  await event('effect','footstep.wood.');
  await stage.focus();
  await walk('x',-4.35);
  await event('effect','footstep.stone.');
  await walk('y',1.42);
  await find(/对话.*面包房店员/).click();
  await modal.waitFor();
  await event('voice','bakery-talk/line-0');
  await modal.getByRole('button',{name:'继续'}).click();
  await event('voice','bakery-talk/line-1');
  await page.keyboard.press('Escape');
  await settleModal();
  assert.ok(await page.evaluate(() => window.oscillators > 20));
  assert.deepEqual(caught, []);
  const audio = await page.evaluate(() => ({events:window.audioEvents,playingMedia:window.playingMedia,oscillators:window.oscillators}));
  const info = await page.request.get(new URL('build-info.json', base).href);
  process.stdout.write(JSON.stringify({build:await info.json(),...audio},null,2)+'\n');
} finally {
  await browser.close();
}
