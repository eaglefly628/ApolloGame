import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1440,height:940}});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  window.heard = {events:[], media:[], oscillators:0};
  window.addEventListener('game628:activity-audio', e => window.heard.events.push(e.detail));
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    this.addEventListener('playing', () => window.heard.media.push(this.currentSrc), {once:true});
    return play.call(this);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    ++window.heard.oscillators;
    return start.apply(this,args);
  };
});
const has = (type, id, from=0) => page.waitForFunction(({type,id,from}) =>
  window.heard.events.slice(from).some(e => e.type === type && e.id === id), {type,id,from},{timeout:8000});
const sound = file => page.waitForFunction(file => window.heard.media.some(url => url.endsWith('/'+file)),file,{timeout:12000});
const count = () => page.evaluate(() => window.heard.events.length);
const evidence = () => page.evaluate(() => window.heard);

async function verifyBoard() {
  const unit = new URL('/?qa=1&audio-probe',process.env.ACTIVITY_BOARD_URL ?? 'http://127.0.0.1:20945/');
  await page.goto(unit.href);
  const act = (id,arg) => page.locator(`button[data-action="${id}"]${arg===undefined?'':`[data-arg="${arg}"]`}`).first().click();
  const read = () => page.evaluate(() => window.__boardClub.read());
  const ready = () => page.waitForFunction(() => window.__boardClub.read().canAct || !!window.__boardClub.read().result);
  await act('club.start','gomoku');
  await sound('chess-table.flac');
  await ready(); await act('gomoku.place','112');
  await page.waitForFunction(() => window.__boardClub.read().board.cells.filter(Boolean).length >= 2);
  await has('effect','resident.chess-piece');
  await act('club.back');
  await act('club.start','holdem');
  await sound('card-table.flac'); await has('effect','table.card-deal');
  for(let n=0;n<64;n++){
    await ready(); const v=await read(); if(v.result) break;
    const action=v.actions.find(x=>x.id==='holdem.check')??v.actions.find(x=>x.id==='holdem.call')??v.actions[0];
    await act(action.id,action.arg);
  }
  assert.ok((await read()).result,'Holdem completed a hand');
  await has('effect','table.end');
  await act('club.back');
  const from = await count();
  await act('club.start','mahjong');
  await ready();
  let discarded=false;
  for(let n=0;n<42;n++) {
    await ready();
    const v = await read();
    const tile = v.tiles.find(x=>!x.disabled);
    if (tile) { await act('mahjong.discard',String(tile.code)); discarded=true; break; }
    const pass = v.actions.find(x=>x.id==='mahjong.pass');
    if (pass) await act(pass.id);
    if(v.result)break;
  }
  assert.ok(discarded,'Mahjong discarded by real UI control');
  await page.waitForFunction(() => window.__boardClub.read().rivers.some(r => r.tiles.length));
  await page.waitForFunction(from => window.heard.events.slice(from).filter(e => e.id==='table.tile').length >= 2,from);
  return evidence();
}

async function verifyFishing() {
  await page.clock.install({time:new Date('2026-12-01T10:00:00')});
  await page.goto('http://127.0.0.1:20944/?audio-probe');
  await page.waitForFunction(() => window.fishingPreview?.().flow.current==='idle');
  await page.clock.pauseAt(new Date('2026-12-01T10:01:00'));
  const phase = name => page.evaluate(() => window.fishingPreview().flow.current).then(state => state === name);
  const wait = async (name,limit=335) => {
    for(let i=0;i<limit;i++) {
      if(await phase(name)) return;
      await page.clock.runFor(33);
    }
    throw new Error('Fishing phase not reached: '+name);
  };
  const key = async () => {await page.keyboard.press('KeyF'); await page.clock.runFor(33);};
  await key();
  await wait('casting');
  await wait('waiting');
  await wait('bite');
  await key(); await wait('hooked');
  for(let n=0;n<4;n++){
    await wait('fight-ready'); await key();
    if(n<3)await wait('pull');
  }
  await wait('catch');
  await page.clock.runFor(400);
  assert.equal(await page.evaluate(() => window.fishingPreview().caught),1);
  await sound('fishing-pond.flac'); await sound('pond.flac');
  for(const id of ['cast','land','bite','hook','reel-loose','catch']) await has('effect','fishing.'+id);
  return evidence();
}

async function verifyBus() {
  await page.goto('http://127.0.0.1:20946/?audio-probe');
  await page.waitForFunction(() => window.townSlice?.().models >= 4);
  async function walk(key, axis, threshold) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(({axis,threshold}) => window.townSlice()[axis] >= threshold,
        {axis,threshold},{timeout:20000});
    } finally { await page.keyboard.up(key); }
  }
  await walk('KeyD','x',114.65);
  await walk('KeyS','z',3.28);
  await page.getByRole('button',{name:'等下一班',exact:true}).click();
  await has('effect','ui.confirm');
  await page.waitForFunction(() => window.townSlice().bus.boardable);
  await has('effect','bus.arrive'); await has('effect','bus.door-open');
  await page.getByRole('button',{name:'前往河边公园站'}).click();
  await page.waitForFunction(() => window.townSlice().aboard==='riverside-park');
  await has('effect','bus.stop-jingle'); await sound('bus-cabin.flac');
  await page.waitForFunction(() => window.townSlice().bus.moving, null, {timeout:35000});
  await has('effect','bus.door-close'); await has('effect','bus.depart');
  await page.waitForFunction(() => window.townSlice().events.some(e => e.event==='alight'&&e.station==='riverside-park'),
    null,{timeout:65000});
  await has('effect','footstep.stone.1');
  return evidence();
}

try {
  const result = process.argv.includes('--fishing') ? await verifyFishing() :
    process.argv.includes('--bus') ? await verifyBus() : await verifyBoard();
  assert.ok(result.oscillators > 0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(result,null,2));
} finally {
  await browser.close();
}
