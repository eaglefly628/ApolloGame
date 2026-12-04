import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1120,height:720}});
  page.on('pageerror',error=>console.error(error));
  const url=new URL(process.env.BUS_PREVIEW_URL||'http://127.0.0.1:20907/');
  url.searchParams.set('passengers','628');
  await page.goto(url.href);
  await page.waitForFunction(()=>window.busReview,{},{timeout:25000});
  const data=await page.evaluate(()=>{
    const {duration,track,sample,passengers}=window.busReview;
    const rows=Array.from({length:Math.ceil(duration*60)+1},(_,i)=>sample(Math.min(i/60,duration),0,false));
    const wider=rows.map(r=>sample(r.time,0,false,{bodyWidth:1.15}).arms);
    return {duration,track,rows,passengers,wider};
  });
  await mkdir('evidence',{recursive:true});
  await writeFile('evidence/samples.json',JSON.stringify(data,null,2)+'\n');
  const checks=[['step',1.72,1],['door',2.25,1],['aisle',5.17,2],
    ['sit',9.92,2],['ride',11.53,2],['stand',14.96,2],['exit-turn',20.58,1],['exit',22.23,1],['exit-land',22.9,1]];
  for(const [name,time,camera] of checks){
    await page.evaluate(([t,c])=>window.busReview.sample(t,c),[time,camera]);
    await page.screenshot({path:'evidence/'+name+'.png'});
  }
  const worst=data.rows.flatMap(r=>r.soleErrors.map((error,index)=>
    ({phase:r.phase,time:r.time,error,index,swing:r.swing,m:r.move}))).sort((a,b)=>Math.abs(b.error)-Math.abs(a.error));
  const contact=worst.filter(r=>r.swing!==r.index||r.m<=.07||r.m>=.91);
  const seated=data.rows.filter(r=>r.seat===1);
  const crossing=data.rows.filter(r=>r.doorMargin!==null);
  const axle=data.rows.flatMap(r=>r.axleClearance.filter(x=>x!==null).map(x=>({gap:x,time:r.time,phase:r.phase}))).sort((a,b)=>a.gap-b.gap);
  const exits=data.rows.filter(r=>r.time>=data.track.find(x=>x.name==='转回过道').at);
  const armStats=arms=>({
    samplesWithIntersectionsBefore:arms.filter(a=>a.before<-.002).length,
    samplesWithIntersectionsAfter:arms.filter(a=>a.after<-.002).length,
    worstBeforeMm:Math.round(Math.min(...arms.map(a=>a.before))*1000),
    worstAfterMm:Math.round(Math.min(...arms.map(a=>a.after))*1000),
    clearanceRegressions:arms.filter(a=>a.after<a.before-1e-7).length,
  });
  const stats={
    frames:data.rows.length,duration:data.duration,
    exitLateralSpacingMm:Object.fromEntries(['sole','ankle','knee'].map(key=>
      [key,Math.round(Math.min(...exits.map(r=>r.separation[key]))*1000)])),
    armProxy:armStats(data.rows.flatMap(r=>r.arms)),
    widerArmProxy:armStats(data.wider.flat()),
    occupiedSeats:data.passengers.map(p=>p.id),
    supportErrorMm:Math.abs(contact[0].error)*1000,
    unreachableFrames:data.rows.filter(r=>r.reachable.includes(false)).length,
    seatGapMm:Math.max(...seated.map(r=>Math.abs(r.pelvisSeatGap)))*1000,
    doorCrossingFrames:crossing.length,
    doorSideClearanceMm:1000*Math.min(...crossing.map(r=>r.doorMargin)),
    doorHeadroomMm:1000*Math.min(...crossing.map(r=>r.apertureGap)),
    axleShoeUpperClearanceMm:1000*axle[0]?.gap,
  };
  console.log(JSON.stringify(stats,null,2));
  await writeFile('evidence/summary.json',JSON.stringify(stats,null,2)+'\n');
  assert.equal(stats.unreachableFrames,0);
  for(const spacing of Object.values(stats.exitLateralSpacingMm))assert.ok(spacing>100,'feet and knees must stay in separate lanes');
  for(const arms of [stats.armProxy,stats.widerArmProxy]){
    assert.equal(arms.clearanceRegressions,0);
    assert.ok(arms.samplesWithIntersectionsAfter<arms.samplesWithIntersectionsBefore);
  }
  function checkPassengers(passengers){
    assert.ok(passengers.length>=3&&passengers.length<=5);
    assert.equal(new Set(passengers.map(p=>p.id)).size,passengers.length);
    assert.ok(passengers.every(p=>p.id!=='seat_cushion008'&&p.reached.every(Boolean)));
  }
  checkPassengers(data.passengers);
  assert.ok(stats.supportErrorMm<1,'support sole must be within 1 mm of its authored surface');
  assert.ok(seated.length>180&&stats.seatGapMm<2,'seated pelvis contact must hold through the ride');
  assert.ok(crossing.length>60&&stats.doorSideClearanceMm>20&&stats.doorHeadroomMm>20);
  assert.ok(stats.axleShoeUpperClearanceMm>30,'allow clearance for the separate outsole mesh');
  for(const [key,title] of [['Digit1','前门打开'],['KeyR','踩低踏步']]){
    await page.evaluate(()=>window.busReview.sample(0));
    await page.keyboard.press(key);
    await page.waitForFunction(phase=>document.querySelector('#phase').textContent===phase,title);
  }

  url.searchParams.set('passengers','12345');
  await page.goto(url.href);
  await page.waitForFunction(()=>window.busReview,{},{timeout:25000});
  const nextPassengers=await page.evaluate(()=>window.busReview.passengers);
  checkPassengers(nextPassengers);
  assert.notDeepEqual(nextPassengers.map(p=>p.id),stats.occupiedSeats);
} finally {
  await browser.close();
}
