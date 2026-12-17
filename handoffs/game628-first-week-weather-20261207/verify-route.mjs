import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.GAME628_WEATHER_URL??'http://127.0.0.1:20965/';
const route='weather';
const tag='evidence/'+(process.env.GAME628_WEATHER_ROUTE_TAG??'route');
const evidence=name=>new URL(tag+'-'+name,import.meta.url).pathname;
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling']});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
const stages={},errors=[];
let frame,build;
const button=(context,name)=>context.getByRole('button',{name,exact:true});
const press=name=>button(frame,name).click({timeout:55000});
const wait=(fn,arg,timeout=55000)=>frame.waitForFunction(fn,arg,{timeout});
const state=()=>frame.evaluate(()=>window.townSlice());
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errors.push([r.status(),r.url()]);});
const save=async(extra={})=>writeFile(evidence('observations.json'),JSON.stringify({build,base,route,errors,stages,...extra},null,2)+'\n');
async function mark(label){
 const {x,z,time,clock,morning,events,bus,weather,camera}=await state();
 const [hour,minute]=clock.split(':').map(Number);
 assert.equal(weather.minute,hour*60+minute,label+' clock consumer');
 assert.equal(weather.day,morning.townDay,label+' day consumer');
 assert.equal(weather.source,'town');
 stages[label]={x,z,time,clock,morning,events,bus,weather,camera};
 await save();
 if(process.env.GAME628_WEATHER_ROUTE_SCREENSHOTS!=='0'){
  await page.screenshot({path:evidence(label+'.png'),timeout:12000}).catch(error=>console.warn('screenshot '+label+': '+error.message));
 }
 console.log(route,label,clock,morning.wallet,morning.bank);
}
async function enter(){
 await page.goto(base);
 await button(page,'点击进入游戏').click();
 await page.waitForFunction(()=>document.querySelector('#entry')?.dataset.faceReady==='true',null,{timeout:120000});
 await button(page.frameLocator('#preview'),'确认角色').click();
 frame=await (await page.waitForSelector('#preview')).contentFrame();
 await frame.waitForURL(/\/play\.html\?/);
 await page.waitForFunction(()=>document.querySelector('#entry-curtain').hidden,null,{timeout:120000});
 await wait(()=>window.townSlice?.().morning.place==='home');
}
async function walk(code,axis,value,sign,sprint=false){
  // Feed the same key events as a player. Schedule the release in Chrome so
  // screenshot and driver load cannot add meters of input after the target.
  await frame.evaluate(({code,axis,value,sign,sprint})=>new Promise((resolve,reject)=>{
    const reached=()=>(window.townSlice()[axis]-value)*sign>=0;
    if(reached()){resolve();return;}
    const key=(type,keyCode=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:keyCode,bubbles:true}));
    if(sprint)key('keydown','ShiftLeft');
    key('keydown');
    const until=performance.now()+110000;
    function check(){
      if(reached()||performance.now()>until){
        key('keyup');
        if(sprint)key('keyup','ShiftLeft');
        if(reached())resolve();else reject(Error('Walking blocked: '+code+' '+axis+' '+value));
      }else requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }),{code,axis,value,sign,sprint});
}

const x=(v,sign,run)=>walk(sign>0?'KeyD':'KeyA','x',v,sign,run);
const z=(v,sign,run)=>walk(sign>0?'KeyS':'KeyW','z',v,sign,run);
async function board(stop){
 const current=await state();
 if(!(current.bus.station===stop&&current.bus.boardable))await press('等下一班');
 await frame.evaluate(stop=>new Promise((resolve,reject)=>{
  const deadline=performance.now()+160000;
  function step(){
   const s=window.townSlice();
   if(s.near===stop&&s.bus.station===stop&&s.bus.boardable){
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}));
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE',bubbles:true}));
    resolve();
   } else if(performance.now()>deadline)reject(Error('No boarding window at '+stop));
   else requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
 }),stop);
}
try {
 build=await page.request.get(base+'build-info.json').then(r=>r.json()).then(j=>j.buildId);
 await enter();
 await mark('01-home');
 const first=stages['01-home'];
 assert.equal(first.morning.townDay,1);
 assert.equal(first.clock,'06:50');
 assert.equal(first.weather.regime,'clear');
 assert.equal(first.weather.presentation,'room-presentation');
 assert.equal(first.weather.sun.intensity,0);
 assert.equal(first.weather.ambient.intensity,1.52);
 assert.equal(first.weather.fog,false);
 assert.equal(first.bus.boardable,false);
 await x(48.40,-1);
 await press('在沙发旁休息');
 await press('确认睡到下一清晨');
 await wait(()=>window.townSlice().morning.townDay===2);
 await mark('02-next-morning');
 const second=stages['02-next-morning'];
 assert.equal(second.clock,'06:50');
 assert.equal(second.morning.realDate,first.morning.realDate);
 assert.equal(second.weather.regime,'wind');
 assert.deepEqual(second.weather.sun,first.weather.sun);
 assert.deepEqual(second.weather.ambient,first.weather.ambient);
 assert.equal(second.weather.leaves,0);
 assert.equal(second.bus.boardable,false);
 // Reopen the same real-date save through the ordinary title.
 await enter();
 await mark('03-reopened');
 const reopened=stages['03-reopened'];
 assert.deepEqual(reopened.weather,second.weather);
 assert.equal(reopened.morning.realDate,first.morning.realDate);
 await z(-59.72,1);
 await press('出门去后街');
 await wait(()=>window.townSlice().weather.presentation==='outdoor-weather');
 await mark('04-backstreet');
 const back=stages['04-backstreet'];
 assert.equal(back.weather.regime,'wind');
 assert.equal(back.weather.leaves,16);
 assert.equal(back.weather.fog,true);
 assert.notDeepEqual(back.weather.sun,second.weather.sun);
 assert(back.z<-13);
 await x(52.03,1);
 await z(2.45,1);
 await x(114.82,1,true);
 await z(3.27,1);
 await board('wutong-east');
 await wait(()=>window.townSlice().aboard==='riverside-park');
 await mark('05-on-bus');
 const riding=stages['05-on-bus'];
 assert.equal(riding.bus.target,'riverside-park');
 assert.equal(riding.bus.station,'wutong-east');
 assert.equal(riding.weather.regime,'wind');
 await wait(()=>window.townSlice().events.some(e=>e.event==='alight'&&e.station==='riverside-park'),null,115000);
 await mark('06-park-stop');
 await z(20.2,1);
 await x(298.2,1);
 await mark('07-park-path');
 const park=stages['07-park-path'];
 assert(park.x>294&&park.z>=20.2);
 assert.equal(park.weather.regime,'wind');
 assert.equal(park.weather.presentation,'outdoor-weather');
 assert.equal(park.morning.realDate,first.morning.realDate);
 const boardEvent=park.events.find(e=>e.event==='board-start'&&e.station==='wutong-east');
 const alightEvent=park.events.find(e=>e.event==='alight'&&e.station==='riverside-park');
 assert.equal(boardEvent.clock,'07:27');
 assert.equal(alightEvent.clock,'07:40');
 assert.deepEqual(errors,[]);
 await save({complete:true});
} catch(e) {
 const last=frame?await state().catch(()=>null):null;
 await page.screenshot({path:evidence('failed.png')}).catch(()=>{});
 await save({failure:String(e),last});
 throw e;
} finally {await browser.close();}
