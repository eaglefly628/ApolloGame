import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import places from './places.json' with {type:'json'};

const root = process.env.UNIFIED_GAME628_URL ?? 'http://127.0.0.1:20949/';
const browser = await chromium.launch({channel:'chrome', args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'});
const street = page.frameLocator('#preview');
const activity = street.frameLocator('#activity-frame');
const modal = street.locator('#activity-modal');
const ticket = street.locator('#world-modal');
const stage = street.locator('#scene-stage');
const failures = [], steps = [];
page.on('pageerror', error => failures.push(error.message));
page.on('requestfailed', req => {
  if (!['net::ERR_ABORTED','net::ERR_BLOCKED_BY_CLIENT'].includes(req.failure()?.errorText)) failures.push(req.url());
});
page.on('response', res => {
  if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) failures.push(res.status()+' '+res.url());
});
await page.addInitScript(() => {
  window.routeAudio = {events:[], media:[], oscillators:0};
  window.addEventListener('game628:activity-audio', event => window.routeAudio.events.push(event.detail));
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    this.addEventListener('playing', () => window.routeAudio.media.push(new URL(this.currentSrc).pathname), {once:true});
    return play.call(this);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.routeAudio.oscillators++;
    return start.apply(this,args);
  };
});
const wait = (frame, check, args, timeout=12000) => frame.waitForFunction(check,args,{timeout});
const child = key => page.frames().find(frame=>new URL(frame.url()).pathname===`/activities/${key}/`);
const audio = (frame,id) => wait(frame, id=>window.routeAudio.events.some(event=>event.id===id),id);
const media = (frame,name) => wait(frame, name=>window.routeAudio.media.some(path=>path.endsWith('/'+name)),name);
const report = frame => frame.evaluate(()=>window.routeAudio);
const peek = () => stage.evaluate(()=>window.apolloPrototype.position());
const scene = name => street.locator(`#scene-stage[data-interaction-scene="${name}"]`).waitFor({timeout:45000});

async function walk(axis, goal, tolerance=.13) {
  const deadline = Date.now()+21000;
  while (Date.now()<deadline) {
    const delta=goal-(await peek())[axis];
    if (Math.abs(delta)<tolerance) return;
    const key=axis==='x'?(delta>0?'ArrowRight':'ArrowLeft'):(delta>0?'ArrowDown':'ArrowUp');
    await page.keyboard.down(key);
    try {await page.waitForTimeout(Math.min(320,Math.max(48,Math.abs(delta)*370)));}
    finally {await page.keyboard.up(key);}
    await page.waitForTimeout(48);
  }
  throw new Error(`Street movement ${axis} towards ${goal} stalled at ${JSON.stringify(await peek())}`);
}

async function openActivity(key) {
  const point = places.find(entry=>entry.key===key);
  await stage.focus();
  if ((await peek()).y>3.55) await walk('y',3.13);
  await walk('x',point.x);
  await walk('y',point.y-0.67);
  const door=street.getByRole('button',{name:new RegExp('前往.*'+point.title)});
  if (!(await door.isVisible())) {
    await page.keyboard.press('ArrowDown',{delay:110});
  }
  await door.click({timeout:10000});
  await modal.waitFor({timeout:16000});
  await page.locator('#entry[data-activity-modal=true]').waitFor();
  await activity.locator('body').waitFor({timeout:12000});
  assert.ok(child(key));
  const position = await peek();
  const box = await modal.boundingBox();
  assert.ok(box.width > 300 && box.height > 400);
  assert.equal(await modal.getAttribute('aria-labelledby'),'activity-heading');
  return position;
}

async function returnToStreet(expected, control=modal.getByRole('button',{name:'回梧桐街'})) {
  await control.click();
  await modal.waitFor({state:'hidden'});
  await page.locator('#entry[data-activity-modal=false]').waitFor();
  const returned=await peek();
  assert.ok(Math.hypot(expected.x-returned.x,expected.y-returned.y)<.16,
    `Street stand point retained ${JSON.stringify({expected,returned})}`);
  await scene('crowd-street');
}

try {
  const endpoint = new URL(root);
  const build = await (await page.request.get(new URL('build-info.json',endpoint).href)).json();
  endpoint.searchParams.set('audio-probe','');
  await page.goto(endpoint.href);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
  await page.getByRole('button',{name:'确认角色',exact:true}).click({timeout:45000});
  await scene('crowd-street');
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
  await stage.focus();
  await media(page.mainFrame(),'clear.flac');
  await street.getByRole('button',{name:/进入.*奶茶/}).click();
  await scene('milk-tea-room');
  await media(page.mainFrame(),'milk-tea.flac');
  await stage.focus();
  await walk('y',.31);await walk('x',-1.18);await walk('y',-.49);
  await street.getByRole('button',{name:/黑糖珍珠奶茶/}).click();
  await ticket.getByRole('button',{name:'确认购买'}).click();
  assert.match(await ticket.locator('#ticket-status').innerText(),/已购入 1 件黑糖珍珠奶茶/);
  assert.match(await ticket.locator('#ticket-wallet').innerText(),/零钱 22.*背包 1\/3/);
  await audio(page.mainFrame(),'shop.checkout');
  await page.keyboard.press('Escape');
  await ticket.waitFor({state:'hidden'});
  await stage.focus();
  await walk('y',.64);await walk('x',0);await walk('y',1.12);
  await street.getByRole('button',{name:/出门.*梧桐街/}).click();
  await scene('crowd-street');
  steps.push({step:'milk-tea',paid:8,balance:22,bag:1});

  const boardReturn = await openActivity('board');
  const board = child('board');
  const boardAction = (id,arg) => activity.locator(`button[data-action="${id}"]${arg===undefined?'':`[data-arg="${arg}"]`}`).first().click();
  const boardReady = () => wait(board,()=>window.__boardClub.read().canAct||!!window.__boardClub.read().result);
  await boardAction('club.start','holdem');
  await media(board,'card-table.flac');
  await audio(board,'table.card-deal');
  for(let n=0;n<64;n++){
    await boardReady();
    const view=await board.evaluate(()=>window.__boardClub.read());
    if(view.result)break;
    const action=view.actions.find(x=>x.id==='holdem.check')??view.actions.find(x=>x.id==='holdem.call')??view.actions[0];
    await boardAction(action.id,action.arg);
  }
  const result=await board.evaluate(()=>window.__boardClub.read().result);
  assert.ok(result);
  await audio(board,'table.end');
  await boardAction('club.back');
  await boardAction('club.start','gomoku');
  await boardReady();
  await media(board,'chess-table.flac');
  await boardAction('gomoku.place','112');
  await wait(board,()=>window.__boardClub.read().board.cells.filter(Boolean).length>=2);
  await audio(board,'resident.chess-piece');
  const boardReport=await report(board);
  await returnToStreet(boardReturn,activity.getByRole('button',{name:'返回街坊',exact:true}));
  steps.push({step:'board',holdem:result.title,gomoku:'human and AI each placed a piece',...boardReport});

  const fishReturn=await openActivity('fishing');
  const fish=child('fishing');
  await wait(fish,()=>window.fishingPreview?.().flow.current==='idle');
  await page.clock.install({time:new Date('2026-12-01T10:00:00')});
  await page.clock.pauseAt(new Date('2026-12-01T10:01:00'));
  const phase=async name=>{
    for(let i=0;i<390;i++){
      if(await fish.evaluate(()=>window.fishingPreview().flow.current)===name)return;
      await page.clock.runFor(33);
    }
    throw new Error('Fishing phase not reached: '+name);
  };
  const f=async()=>{await page.keyboard.press('KeyF');await page.clock.runFor(33);};
  await activity.getByRole('button',{name:/钓鱼动作/}).click({force:true});
  await phase('casting');await phase('waiting');await phase('bite');
  await f();await phase('hooked');
  for(let i=0;i<4;i++){await phase('fight-ready');await f();if(i<3)await phase('pull');}
  await phase('catch');await page.clock.runFor(400);
  assert.equal(await fish.evaluate(()=>window.fishingPreview().caught),1);
  await media(fish,'fishing-pond.flac');await media(fish,'pond.flac');
  for(const event of ['cast','bite','reel-loose','catch'])await audio(fish,'fishing.'+event);
  const fishReport=await report(fish);
  await page.clock.resume();
  await returnToStreet(fishReturn,activity.getByRole('button',{name:'退出钓鱼'}));
  steps.push({step:'fishing',caught:1,...fishReport});

  const busReturn=await openActivity('bus');
  const bus=child('bus');
  await wait(bus,()=>window.townSlice?.().models>=4,null,27000);
  await activity.locator('#town-stage').click({position:{x:240,y:140}});
  const moveBus=async(key,axis,goal)=>{
    await page.keyboard.down(key);
    try{await wait(bus,({axis,goal})=>window.townSlice()[axis]>=goal,{axis,goal},20000);}
    finally{await page.keyboard.up(key);}
  };
  await moveBus('KeyD','x',114.65);await moveBus('KeyS','z',3.28);
  await activity.getByRole('button',{name:'等下一班',exact:true}).click();
  await wait(bus,()=>window.townSlice().bus.boardable,null,125000);
  await activity.getByRole('button',{name:'前往河边公园站'}).click();
  await wait(bus,()=>window.townSlice().aboard==='riverside-park');
  await media(bus,'bus-cabin.flac');
  await wait(bus,()=>window.townSlice().bus.moving,null,35000);
  await audio(bus,'bus.door-close');await audio(bus,'bus.depart');
  await wait(bus,()=>window.townSlice().events.some(e=>e.event==='alight'&&e.station==='riverside-park'),null,65000);
  await audio(bus,'bus.arrive');await audio(bus,'bus.door-open');
  const busReport=await report(bus);
  await returnToStreet(busReturn);
  steps.push({step:'bus',destination:'riverside-park',...busReport});

  // Reopen the original price tag after all three activities to check the same
  // economy instance still holds the first transaction.
  await stage.focus();
  await walk('x',-7.25);
  await walk('y',1.78);
  await street.getByRole('button',{name:/进入.*奶茶/}).click();
  await scene('milk-tea-room');
  await stage.focus();
  await walk('y',.31);await walk('x',-1.18);await walk('y',-.49);
  await street.getByRole('button',{name:/黑糖珍珠奶茶/}).click();
  assert.match(await ticket.locator('#ticket-wallet').innerText(),/零钱 22.*背包 1\/3/);
  assert.match(await ticket.locator('#ticket-price').innerText(),/库存 2/);
  await page.keyboard.press('Escape');
  await ticket.waitFor({state:'hidden'});
  steps.push({step:'retained-purchase',balance:22,bag:1,stock:2});

  assert.equal(new URL(page.url()).origin, new URL(root).origin);
  assert.deepEqual(failures,[]);
  const normalized=await report(page.mainFrame());
  for(const s of steps.filter(s=>['board','fishing','bus'].includes(s.step)))assert.ok(s.oscillators>0);
  assert.ok(normalized.oscillators>0);
  console.log(JSON.stringify({build,steps,mainAudio:normalized},null,2));
} catch(error) {
  console.error(JSON.stringify({completed:steps.map(x=>x.step),failures,url:page.url()}));
  if (process.env.UNIFIED_GAME628_SCREENSHOT) await page.screenshot({path:process.env.UNIFIED_GAME628_SCREENSHOT}).catch(()=>{});
  throw error;
} finally {
  await browser.close();
}
