import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const BASE=process.env.BUG_URL??'http://127.0.0.1:19094/';
const OUT=new URL('./evidence/host-views/',import.meta.url);await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const results=[];
try{for(const wide of [false,true]){
 const label=wide?'wide':'normal';
 const context=await browser.newContext({viewport:{width:wide?2140:1600,height:1040}});
 await context.addInitScript(()=>{const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(options){super({...options,sinkId:{type:'none'}});}};});
 const page=await context.newPage(),errors=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 try{
  await page.goto(BASE+'?qa=1'+(wide?'&wide=1':''),{waitUntil:'domcontentloaded'});
  await page.locator('#profile-start').waitFor({timeout:60000});await page.locator('#profile-start').click();
  await page.waitForFunction(()=>window.bugExperienceQA?.inspect().stats.models>=2,undefined,{timeout:60000});await page.waitForTimeout(1800);
  const before=await page.evaluate(()=>({read:window.bugExperienceQA.read(),inspect:window.bugExperienceQA.inspect(),camera:window.bugExperienceQA.camera(),ui:window.bugExperienceQA.uiIssues()}));
  await page.screenshot({path:new URL(label+'-entry-full.png',OUT).pathname});await page.locator('canvas').screenshot({path:new URL(label+'-entry-canvas.png',OUT).pathname});
  await page.locator('#bug-world-surface').focus();await page.keyboard.press('q');await page.waitForTimeout(200);
  await page.screenshot({path:new URL(label+'-net-ready.png',OUT).pathname});
  const samples=await page.evaluate(async()=>{const rows=[];for(let i=0;i<90;i++){await new Promise(r=>requestAnimationFrame(r));rows.push(window.bugExperienceQA.inspect().stats);}return rows;});
  assert.deepEqual(before.ui,[]);assert.deepEqual(errors,[]);
  const row={label,base:BASE,before,errors,warnings,samples,input:'normal start click and Q through original listeners; read-only QA, no pose or item writes'};results.push(row);await writeFile(new URL(label+'.json',OUT),JSON.stringify(row,null,2));
 }catch(error){await page.screenshot({path:new URL(label+'-failed.png',OUT).pathname}).catch(()=>{});results.push({label,errors:[...errors,error.message],warnings,body:await page.locator('body').innerText().catch(()=>''),passed:false});throw error;}finally{await context.close();}
}}
finally{await browser.close();await writeFile(new URL('report.json',OUT),JSON.stringify({results,passed:results.length===2&&results.every(r=>!r.errors.length)},null,2));}
console.log(JSON.stringify({views:results.length,errors:results.flatMap(r=>r.errors),warnings:results.flatMap(r=>r.warnings)}));
