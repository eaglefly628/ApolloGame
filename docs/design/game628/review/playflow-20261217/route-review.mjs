import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const origin=process.argv[2], id=(await (await fetch(origin+'/build-info.json')).json()).buildId;
const folder=new URL('./evidence/'+id+'/',import.meta.url);
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
page.setDefaultTimeout(115000);
const report={id,origin,steps:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
const shot=async key=>{await page.screenshot({path:fileURLToPath(new URL(key+'.png',folder))});report.steps.push(key);};
const btn=(f,name)=>f.getByRole('button',{name,exact:true});
async function home(){
  await page.locator('#entry[data-screen=street]').waitFor();
  await page.frameLocator('#preview').locator('#town-stage').waitFor();
  const frame=page.frames().find(f=>f.url().includes('/play.html'));
  await frame.waitForFunction(()=>window.townSlice?.().morning.place==='home'&&window.townSlice().stage.models.includes('player'));
  await page.locator('#entry-curtain').waitFor({state:'hidden'});
  return frame;
}
try{
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await btn(page,'点击进入游戏').click();await page.locator('#entry[data-face-ready=true]').waitFor();
 const avatar=page.frameLocator('#preview');const choose=n=>btn(avatar,n).click();
 await choose('继续'); await choose('女性角色');await shot('01-question');
 for (const [angle,name] of [['侧面','02-side'],['斜侧','03-oblique'],['正面','04-front']]) {
   await choose(angle);await page.waitForTimeout(400);await shot(name);
 }
 for(const answer of ['去街口凑个热闹','去听做糖人的吆喝','也招招手','接着选发型','继续','留住长度','自然放下','像午后的阳光'])await choose(answer);
 await avatar.locator('#look-confirm:not(:disabled)').waitFor();await shot('05-confirm');
 await choose('确认角色');const world=await home();await shot('06-home');
 const model=()=>world.evaluate(()=>window.townSlice().modelKey);
 report.model=await model();
 await btn(world,'小镇手册').click(); await shot('07-handbook');
 await btn(world,'随身账户').click();await btn(world,'保存并退出').click();
 await btn(page,'继续生活').click();const resumed=await home();
 assert.equal(await resumed.evaluate(()=>window.townSlice().modelKey),report.model);
 report.steps.push('保存退出并用同一角色续玩');report.pass=true;
}catch(e){report.fail=String(e);await shot('failed').catch(()=>{});process.exitCode=1}
finally{await writeFile(new URL('route.json',folder),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report));}
