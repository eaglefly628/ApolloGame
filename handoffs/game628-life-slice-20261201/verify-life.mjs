import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.GAME628_LIFE_URL??'http://127.0.0.1:19071/';
const out=new URL('./evidence/browser/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
const checks=[],errors=[],failedResources=[];let passed=false;
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)failedResources.push([r.status(),r.url()]);});
const life=()=>page.evaluate(()=>window.game628Life.read());
const modal=page.locator('#life-dialog'),ticket=page.locator('#world-modal'),stage=page.locator('#scene-stage');
async function ready(){await page.waitForFunction(()=>window.apolloPrototype&&window.game628Life);await page.locator('#scene-curtain').waitFor({state:'hidden',timeout:45000});}
async function scene(name){await page.waitForFunction(name=>document.querySelector('#scene-stage')?.dataset.interactionScene===name,name);await page.waitForFunction(name=>window.game628Life.read().location===name,name);}
async function saved(){await page.getByText(/已保存/).first().waitFor();await page.evaluate(()=>window.game628Life.flush());}
async function action(name){await modal.getByRole('button',{name,exact:false}).click();await saved();}
async function open(tab='work'){await page.locator('#life-hud-open-'+tab).click();await modal.waitFor();}
async function close(){await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});}
const shot=async name=>{await page.screenshot({path:new URL(name+'.png',out).pathname});};
async function move(axis,wanted,tolerance=.14){
 const end=Date.now()+18000;await stage.focus();
 while(Date.now()<end){const p=await page.evaluate(()=>window.apolloPrototype.position());const delta=wanted-p[axis];if(Math.abs(delta)<tolerance)return;
 const key=axis==='x'?(delta>0?'ArrowRight':'ArrowLeft'):(delta>0?'ArrowDown':'ArrowUp');await page.keyboard.down(key);try{await page.waitForTimeout(Math.min(280,Math.max(40,Math.abs(delta)*360)));}finally{await page.keyboard.up(key);}await page.waitForTimeout(55);}
 throw Error('Unable to reach '+axis+'='+wanted+': '+JSON.stringify(await page.evaluate(()=>window.apolloPrototype.position())));
}
async function enter(){await page.getByRole('button',{name:/E 进入.*梧桐面包房/}).click();await scene('bakery-room');await stage.focus();}
async function wholemeal(){await move('y',.95);await move('x',-2.45,.1);await page.keyboard.down('ArrowUp');await page.waitForTimeout(70);await page.keyboard.up('ArrowUp');await page.getByRole('button',{name:/E 查看.*全麦面包/}).waitFor();await page.keyboard.press('e');await ticket.waitFor();assert.equal(await ticket.locator('#ticket-name').innerText(),'全麦面包');}
async function takeAndFinish(){await close();await wholemeal();await ticket.getByRole('button',{name:'帮工：取这份面包装袋'}).click();await page.waitForFunction(()=>Object.values(window.game628Life.read().shifts).some(w=>w.day===window.game628Life.read().townDay&&w.stage==='bag'));await page.keyboard.press('Escape');await ticket.waitFor({state:'hidden'});await open();await action('沿折线合好纸袋');await action('把面包递给老周');await action('收工领取');}
try{
 await page.goto(new URL('?qa=1',base).href,{waitUntil:'domcontentloaded'});await ready();await scene('crowd-street');
 let s=await life();assert.equal(s.wallet.common,40);assert.equal(s.bank.common,160);const realDate=s.realDate;
 await shot('01-street-entry');await enter();await shot('02-actual-bakery-shelves');
 await open();const held=await page.evaluate(()=>window.apolloPrototype.position());await page.keyboard.down('ArrowRight');await page.waitForTimeout(140);await page.keyboard.up('ArrowRight');const heldAfter=await page.evaluate(()=>window.apolloPrototype.position());assert.equal(held.x,heldAfter.x);assert.equal(held.y,heldAfter.y);checks.push('native life dialog suspends street movement');await action('接这一班');await action('看订单');assert.equal(await modal.getByRole('button',{name:'记得：一份全麦'}).count(),0);await action('问一句');
 await shot('03-first-time-asks');await takeAndFinish();s=await life();assert.equal(s.wallet.common,60);assert.equal(s.ledger.filter(t=>t.id.startsWith('wage:')).length,1);checks.push('first shift uses a visible wholemeal shelf, asks usual order, bags and serves, pays once');
 await action('核对这一班已领');assert.equal((await life()).wallet.common,60);checks.push('native repeat-pay control cannot issue the same wage twice');
 await action('睡到下一镇内清晨');await scene('crowd-street');s=await life();assert.equal(s.townDay,2);assert.equal(s.realDate,realDate);assert.equal(s.wallet.common,60);checks.push('sleep advances town day while real date, wallet and memory persist');
 await enter();await open();await action('接这一班');await action('看订单');await action('记得：一份全麦');await shot('04-second-morning-remembers');await takeAndFinish();s=await life();assert.equal(s.wallet.common,80);assert.equal(s.ledger.filter(t=>t.id.startsWith('wage:')).length,2);checks.push('second morning recalls personally learned breakfast and pays a distinct shift once');
 await close();await wholemeal();assert.match(await ticket.locator('#ticket-price').innerText(),/3 .*共用计价/);await ticket.getByRole('button',{name:'确认购买',exact:true}).click();await page.waitForFunction(()=>window.game628Life.read().wallet.common===77);assert.match(await ticket.locator('#ticket-status').innerText(),/已购入/);assert.equal(await ticket.locator('#ticket-buy').count(),0);await shot('05-actual-shelf-purchase');await page.keyboard.press('Escape');await ticket.waitFor({state:'hidden'});checks.push('actual price tag purchases into the one purse and Inventory with no second confirmation');
 const before=await life();await page.reload({waitUntil:'domcontentloaded'});await ready();await saved();s=await life();assert.deepEqual(s.wallet,before.wallet);assert.deepEqual(s.bank,before.bank);assert.deepEqual(s.bag,before.bag);assert.equal(s.ledger.filter(t=>t.id.startsWith('wage:')).length,2);checks.push('reload restores wages, wallet, bank and bag without reissuing receipts');
 // Real entry restores the room via URL; HUD and physical tags use the same store state.
 await scene('bakery-room');await open('test');await action('测试：切到古代');await close();
 s=await life();assert.equal(s.era,'ancient');assert.deepEqual(s.wallet,before.wallet);assert.deepEqual(s.bag,before.bag);await wholemeal();assert.match(await ticket.locator('#ticket-price').innerText(),/4 .*共用计价/);await ticket.getByRole('button',{name:'取消'}).click();await ticket.waitFor({state:'hidden'});checks.push('explicit test-era switch preserves one purse/bag and displays the local shelf price');
 await open('bag');const watch=modal.locator('[id]').filter({hasText:'手表'});await modal.getByRole('button',{name:'快捷使用'}).nth(1).click();await saved();assert.match((await life()).notice,/授时网络.*没有信号/);await shot('06-ancient-test-bag');await close();await open('test');await action('测试：返回现代');await close();s=await life();assert.deepEqual(s.wallet,before.wallet);assert.deepEqual(s.bag,before.bag);checks.push('unavailable era item explains its reason; round trip creates or loses no items or money');
 await open('bag');const foodCount=s.bag.items.find(i=>i.kind==='wholemeal').count;await action('吃一份');await page.waitForFunction(n=>window.game628Life.read().bag.items.filter(i=>i.kind==='wholemeal').reduce((n,i)=>n+i.count,0)===n,foodCount-1);await close();checks.push('backpack quick-use consumes one item through the same persistent state');
 await page.setViewportSize({width:320,height:740});await open('memory');await shot('07-narrow-memory');let wide=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(wide,false);await close();await open('wallet');await shot('08-narrow-wallet');assert.equal(await page.evaluate(()=>document.querySelector('#life-dialog').scrollWidth>document.querySelector('#life-dialog').clientWidth),false);await close();checks.push('320px live dialog and HUD stay within viewport');
 const duplicateIds=await page.evaluate(()=>{const all=[...document.querySelectorAll('[id]')].map(x=>x.id);return all.filter((id,i)=>all.indexOf(id)!==i);});assert.deepEqual(duplicateIds,[]);checks.push('host and LayoutNode trees have globally unique DOM IDs');
 assert.deepEqual(errors,[]);assert.deepEqual(failedResources,[]);checks.push('no browser exceptions or failed asset requests');passed=true;
}finally{
 await writeFile(new URL('report.json',out),JSON.stringify({base,passed,checks,errors,failedResources},null,2));await browser.close();console.log(JSON.stringify({passed,checks:checks.length,errors,failedResources}));
}
