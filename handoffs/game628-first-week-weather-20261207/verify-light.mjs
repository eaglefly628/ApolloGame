import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.GAME628_WEATHER_URL??'http://127.0.0.1:20965/';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
 await page.goto(base+'play.html?qa=1');
 await page.getByRole('button',{name:'开始生活'}).click();
 await page.waitForFunction(()=>window.townSlice?.().weather?.presentation==='room-presentation');
 const readings=[];
 for(const [minute,label,regime] of [[425,'shower','shower'],[720,'noon','cloudy'],[1330,'night','clear'],[1439,'end-of-day','clear']]){
  const expected=[Math.floor(minute/60),minute%60].map(n=>String(n).padStart(2,'0')).join(':');
  const result=await page.evaluate(async ({minute})=>{
   const api=window.lifeValuesQA;
   const located=await api.dispatch('location',{target:'crowd-street'});
   const set=await api.checkpoint(minute);
   return [located,set];
  },{minute});
  assert(result.every(row=>row.ok),JSON.stringify(result));
  await page.reload();
  await page.waitForFunction(({regime,expected})=>window.townSlice?.().clock===expected&&
   window.townSlice().weather.regime===regime&&window.townSlice().weather.presentation==='outdoor-weather',{regime,expected});
  const {clock,weather,bus}=await page.evaluate(()=>window.townSlice());
  assert.equal(weather.minute,minute);
  assert.equal(weather.day,1);
  if(label==='shower')assert(weather.rain>0&&weather.rain<=64);
  if(label==='night'||label==='end-of-day')assert.equal(bus.trip,null);
  if(label==='end-of-day'){
   const initial=await page.evaluate(()=>performance.now());
   await page.waitForFunction(start=>performance.now()-start>=4500,initial);
   const end=await page.evaluate(()=>window.townSlice());
   assert.equal(end.clock,'23:59');
   assert.equal(end.weather.minute,1439);
   assert.equal(end.morning.townDay,1);
   assert.equal(end.bus.trip,null);
  }
  readings.push({label,clock,weather,bus});
  await page.screenshot({path:new URL('evidence/light-'+label+'.png',import.meta.url).pathname});
 }
 assert(readings[1].weather.sun.intensity>readings[2].weather.sun.intensity);
 assert(readings[2].weather.background<0x304860);
 await writeFile(new URL('evidence/light-check.json',import.meta.url),JSON.stringify({passed:true,readings},null,2)+'\n');
} finally {await browser.close();}
