import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const BASE=process.env.BUG_URL??'http://127.0.0.1:19094/';
const OUT=new URL('./evidence/ui/',import.meta.url);await mkdir(OUT,{recursive:true});
const canonical=await readFile(new URL('../../tools/ui-audit.mjs',import.meta.url),'utf8');
const a=canonical.indexOf('report = await page.evaluate(')+'report = await page.evaluate('.length;
const b=canonical.indexOf('  }, { MOUNT, OVERLAP_TOL, MIN_CONTRAST, HARD_FLOOR });',a)+3;
assert(a>30&&b>a);const audit=(0,eval)('('+canonical.slice(a,b)+')');
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});const context=await browser.newContext({viewport:{width:1600,height:1040}});await context.addInitScript(()=>{const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(options){super({...options,sinkId:{type:'none'}});}};});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const results=[];
try{
 await page.goto(BASE+'?qa=1',{waitUntil:'domcontentloaded'});await page.locator('#profile-start').waitFor({timeout:60000});await page.locator('#profile-start').click();await page.waitForFunction(()=>!!window.bugExperienceQA,{timeout:60000});
 for(const width of [320,390,1060,1600,2140]){
  await page.setViewportSize({width,height:1040});await page.waitForTimeout(350);
  for(const panel of ['hud','profile','account']){
   if(panel!=='hud')await page.locator(panel==='profile'?'#profile-button':'#account-button').click();await page.waitForTimeout(180);
   assert.deepEqual(await page.evaluate(()=>window.bugExperienceQA.uiIssues()),[]);
   const reports=[];for(const MOUNT of ['toolbar','footer'])reports.push(await page.evaluate(audit,{MOUNT,OVERLAP_TOL:4,MIN_CONTRAST:4.5,HARD_FLOOR:3}));
   const geometry=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('#toolbar [id],#footer [id]')];const visible=nodes.filter(el=>el.getClientRects().length);const controls=visible.filter(el=>el.matches('button,input'));
    const bad=controls.filter(el=>{const r=el.getBoundingClientRect();return r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5;}).map(el=>({id:el.id,rect:el.getBoundingClientRect().toJSON()}));
    const ids=nodes.map(n=>n.id);return {pageWidth:document.documentElement.scrollWidth,innerWidth,bad,duplicateIds:ids.filter((x,i)=>ids.indexOf(x)!==i)};
   });
   const passed=reports.every(r=>r.overlaps.length===0&&r.low.length===0&&r.borderImageBroken.length===0)&&geometry.pageWidth<=width+1&&geometry.bad.length===0&&geometry.duplicateIds.length===0;
   const record={width,panel,passed,reports,geometry};results.push(record);await writeFile(new URL(width+'-'+panel+'.json',OUT),JSON.stringify(record,null,2));await page.screenshot({path:new URL(width+'-'+panel+'.png',OUT).pathname});
   if(panel!=='hud')await page.locator('#close-panel').click();
  }
 }
 assert(results.every(r=>r.passed));assert.deepEqual(errors,[]);
}finally{await writeFile(new URL('report.json',OUT),JSON.stringify({base:BASE,passed:results.length===15&&results.every(r=>r.passed)&&!errors.length,canonicalAlgorithm:'tools/ui-audit.mjs browser function unmodified; live toolbar/footer, world labels excluded',results,errors},null,2));await context.close();await browser.close();console.log(JSON.stringify({cases:results.length,passed:results.filter(r=>r.passed).length,errors}));}
