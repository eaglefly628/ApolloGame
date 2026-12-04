import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:1200,height:740}});
  page.on('pageerror',console.error);
  page.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')console.log(msg.text().slice(0,170));});
  const url = new URL('/?test=1', process.env.GAME628_HAND_IK_URL ?? 'http://127.0.0.1:20924/');
  await page.goto(url.href);
  await page.waitForFunction(()=>window.armReview,{},{timeout:25000});
  await mkdir('evidence',{recursive:true});
  const data=await page.evaluate(()=>{
    const {tracks,profiles,sample}=window.armReview;
    const entries=Object.entries(tracks).map(([mode,length])=>{
      const frames=Array.from({length:Math.round(length*60)},(_,i)=>sample(mode,i/60,true,i===0));
      const baseline=frames.map((_,i)=>sample(mode,i/60,false,i===0));
      const summary=profiles.map((profile,j)=>{
        const rows=frames.map(f=>f[j]), arms=rows.flatMap(r=>r.arms);
        const total=arms.length;const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
        const mm=k=>Math.round(Math.min(...arms.map(a=>a[k]))*10000)/10;
        const max=k=>Math.max(...arms.map(a=>a[k]));
        const clipped=k=>arms.filter(a=>a[k]<-.002).length;
        const propDrift=Math.max(...rows.map((r,i)=>r.prop?Math.hypot(...r.prop.map((x,k)=>x-baseline[i][j].prop[k])):0));
        const soleDelta=Math.max(...rows.flatMap((r,i)=>r.soles.flatMap((matrix,joint)=>matrix.map((x,k)=>Math.abs(x-baseline[i][j].soles[joint][k])))));
        const maxPoleStep=Math.max(...rows.slice(1).flatMap((r,i)=>r.arms.map((a,k)=>Math.abs(a.shift-rows[i].arms[k].shift))));
        return {...profile,total,overlapBefore:clipped('before'),overlapAfter:clipped('after'),
          worstBeforeMm:mm('before'),worstAfterMm:mm('after'),handOverlapBefore:clipped('handBefore'),handOverlapAfter:clipped('handAfter'),worstHandAfterMm:mm('handAfter'),maxWristMm:max('wristMm'),maxWristDeg:max('wristDeg'),
          maxElbowMm:max('elbowMm'),maxShoulderDeg:max('shoulderDeg'),maxPoleStep,propDrift,soleDelta,
          slippedBaseline:rows.flatMap((r,i)=>r.arms.map((a,k)=>Math.abs(a.before-baseline[i][j].arms[k].after))).some(v=>v>.0001),
          p95Ms:times[Math.floor(times.length*.95)]};
      });
      return [mode,summary];
    });
    return {profiles,modes:Object.fromEntries(entries)};
  });
  await writeFile('evidence/results.json',JSON.stringify(data,null,2)+'\n');
  for(const [mode,rows] of Object.entries(data.modes)){
    console.log(mode,rows.slice(0,3).map(r=>[r.overlapBefore,r.overlapAfter,r.handOverlapBefore,r.handOverlapAfter,r.worstAfterMm,r.worstHandAfterMm,Math.round(r.maxWristMm)]));
    for(const row of rows){
      assert.ok(!row.slippedBaseline);
      assert.ok(row.maxWristDeg<.1&&row.propDrift<1e-6&&row.soleDelta<1e-6);
      if (mode==='handoff') assert.ok(row.maxWristMm<1);
      else assert.equal(row.handOverlapAfter,0,mode+' '+row.id+' starter '+row.starter);
      assert.ok(row.overlapAfter<=row.overlapBefore);
      assert.ok(row.maxShoulderDeg<=12.001);
    }
  }
  for(const [mode,time] of [['idle',.8],['walk',1.17],['run',1.25],['sit',.9],['stand',.9],['handoff',1.3]])
    for(const starter of [0,1])for(const active of [false,true]){
      await page.evaluate(([mode,time,active,starter])=>window.armReview.picture(mode,time,active,starter),[mode,time,active,starter]);
      await page.screenshot({path:'evidence/'+mode+'-'+starter+'-'+(active?'on':'off')+'.png'});
    }
}finally{
  await browser.close();
}
