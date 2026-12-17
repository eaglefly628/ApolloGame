import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin=process.env.STREET_DIALOGUE_URL??'http://127.0.0.1:24346';
const meta=await fetch(origin+'/build-info.json').then(r=>r.json());
const baseline=meta.buildId==='G628-RIDE-ROOM-ee9a1523f48daecc';
assert.ok(baseline||meta.buildId.startsWith('G628-STREET-DIALOGUE-'));
const mode=process.env.STREET_DIALOGUE_DRIVER_ONLY==='1'?'driver/':process.env.STREET_DIALOGUE_BAKERY_ONLY==='1'?'bakery/':'';
const out=new URL((process.env.STREET_DIALOGUE_EVIDENCE??(baseline?'./evidence/before/':'./evidence/after/'))+mode,import.meta.url);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const report={build:meta.buildId,viewport:[1440,810],entry:'play.html from real home spawn, 07:05 QA clock',seen:{},captures:{},errors};
const reportFile=new URL('route.json',out);
const save=()=>writeFile(reportFile,JSON.stringify(report,null,2)+'\n');

try{
  const play=new URL('/play.html?qa=1&at=2026-12-03T07:05:00%2B08:00&face=v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1',origin);
  if(process.env.STREET_DIALOGUE_TITLE==='1'){
    await page.goto(origin);
    await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
    await page.locator('#entry[data-face-ready="true"]').waitFor({timeout:150000});
    const editor=page.frameLocator('#preview');
    await editor.getByRole('button',{name:'确认角色',exact:true}).click();
    await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:90000});
    report.entry='normal Title, face confirmation and home spawn';
  }else{
    const shell=new URL('/__dialogue_checks',origin).href;
    play.searchParams.set('entryAttempt','dialogue-review');
    await page.route(shell,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><iframe id="preview" src="${play.href}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`}));
    await page.goto(shell,{waitUntil:'domcontentloaded'});
  }
  const frame=await (await page.waitForSelector('#preview')).contentFrame();
  await frame.waitForFunction(()=>window.townSlice?.()?.morning?.place==='home',null,{polling:200,timeout:150000});
  const locator=id=>frame.locator('#'+id);
  const button=name=>frame.getByRole('button',{name,exact:true});
  const click=name=>button(name).click();
  const streetAction=name=>frame.locator('button:visible').filter({hasText:new RegExp('^(?:E · )?'+name+'$')}).first();
  const clickStreet=async name=>{
    const target=streetAction(name);
    await target.waitFor();
    // The projected street button is re-mounted while actors move. Dispatch on the live node.
    await target.evaluate(el=>el.click());
  };
  const scene=()=>frame.evaluate(()=>{
    const {camera,clock,x,z,morning,motion}=window.townSlice();
    return {camera,clock,x,z,place:morning.place,room:morning.room,wallet:morning.wallet,motion};
  });
  const shot=async name=>{
    report.captures[name]=await scene();
    await save();
    if(process.env.STREET_DIALOGUE_NO_SCREENSHOTS!=='1')await page.screenshot({path:new URL(name+'.png',out).pathname,timeout:40000});
  };
  const walk=(axis,target)=>frame.evaluate(({axis,target})=>new Promise((resolve,reject)=>{
    const start=window.townSlice()[axis],sign=Math.sign(target-start);
    if(Math.abs(target-start)<.05){resolve();return;}
    const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
    const key=(type,c)=>window.dispatchEvent(new KeyboardEvent(type,{code:c,bubbles:true,cancelable:true}));
    key('keydown','ShiftLeft');key('keydown',code);
    const until=performance.now()+50000;
    function tick(){
      const now=window.townSlice(),reached=(now[axis]-target)*sign>=0;
      if(!reached&&performance.now()<until){requestAnimationFrame(tick);return;}
      key('keyup',code);key('keyup','ShiftLeft');
      if(reached)resolve();else reject(new Error(`Blocked walking ${axis} to ${target} at ${now.x}, ${now.z}`));
    }
    requestAnimationFrame(tick);
  }),{axis,target});
  const idle=()=>frame.waitForFunction(()=>window.townSlice().motion==='idle',null,{polling:150,timeout:15000});
  const canvas=locator('town-stage').locator('canvas').first();
  await canvas.waitFor();
  report.seen.home=await scene();
  if(!mode){
  await click('小镇手册');
  await locator('room-menu').waitFor();
  report.seen.handbook=await locator('room-menu').evaluate(el=>getComputedStyle(el).backgroundImage);
  if(!baseline)assert.match(report.seen.handbook,/open-handbook\.webp/);
  await click('街区地图');
  await locator('overview').locator('img').waitFor();
  report.seen.map=await locator('overview').locator('img').getAttribute('src');
  await click('关闭地图');
  if(await locator('room-menu').isVisible())await click('返回现场');
  await click('背包');
  await locator('bag-panel').waitFor();
  report.seen.bag=true;
  await frame.locator('#bag-close').click();
  }
  await walk('z',-59.72);
  await click('出门去后街');
  await frame.waitForFunction(()=>window.townSlice().morning.place==='street',null,{polling:150});
  await idle();
  await shot('rear-street');
  const driver=frame.locator('button:visible').filter({hasText:'与启明聊自行车'}).first();
  if(mode==='driver/'||(!mode&&await driver.isVisible())){
    const flat=await canvas.boundingBox();
    const dialog=locator('case-modal');
    for(let attempt=0;attempt<5&&!await dialog.isVisible();attempt++){
      const box=await driver.boundingBox({timeout:12000});
      if(box)await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      if(await dialog.isVisible())break;
      await frame.evaluate(()=>document.getElementById('street-prompt-qiming')?.click());
      await dialog.waitFor({timeout:3000}).catch(()=>{});
    }
    await dialog.waitFor({timeout:15000});
    const answer=locator('case-answer-text');
    await answer.waitFor();
    if(process.env.STREET_DIALOGUE_CHECK_HEADER==='1'){
      const visible=await dialog.evaluate(el=>{
        const inside=(id,parent)=>{
          const node=el.querySelector('#'+id).getBoundingClientRect();
          const clip=el.querySelector('#'+parent).getBoundingClientRect();
          return node.bottom<=clip.bottom+1&&node.top>=clip.top-1;
        };
        return {speaker:inside('case-title','case-surface'),line:inside('case-answer-text','case-scroll'),
          firstChoice:inside('case-relay-request','case-scroll')};
      });
      assert.deepEqual(visible,{speaker:true,line:true,firstChoice:true});
    }
    report.seen.driver={speaker:await locator('case-title').innerText(),line:await answer.innerText(),
      choices:await frame.locator('#case-modal button').allTextContents()};
    assert.match(report.seen.driver.speaker,/启明/);
    assert.ok(report.seen.driver.line.length>4);
    assert.ok(report.seen.driver.choices.some(text=>text.includes('请启明')));
    await shot('driver-speaking');
    await locator('case-search').click();
    await answer.waitFor();
    await shot('driver-answer');
    await locator('case-close').click();
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await canvas.boundingBox(),flat);
    await shot('driver-dismissed');
  }
  if(process.env.STREET_DIALOGUE_DRIVER_ONLY==='1'){
    const after=await scene();
    await walk('x',after.x+.18);
    report.seen.movedAfterDialogue=(await scene()).x>after.x;
    assert.ok(report.seen.movedAfterDialogue);
    assert.deepEqual(errors,[]);
    await save();
    console.log(meta.buildId,JSON.stringify(report.seen));
    process.exitCode=0;
  }else{
  let greeted=false;
  async function maybeGreet(){
    if(greeted||!await locator('resident-greeting').isVisible())return;
    const flat=await canvas.boundingBox();
    await idle();
    await shot('resident-approach');
    await locator('resident-greeting').click();
    const line=locator(baseline?'resident-dialogue':'street-line');
    await line.waitFor();
    report.seen.resident={line:await line.innerText(),speaker:baseline?null:await locator('street-speaker').innerText()};
    assert.deepEqual(await canvas.boundingBox(),flat);
    if(!baseline)assert.ok(report.seen.resident.speaker&&report.seen.resident.line);
    await shot('resident-speaking');
    await page.keyboard.press('Escape');
    await line.waitFor({state:'hidden'});
    await shot('resident-dismissed');
    greeted=true;
  }
  await maybeGreet();
  await walk('x',52.04);
  await maybeGreet();
  await walk('z',2.27);
  await maybeGreet();
  await walk('x',59.9);
  await maybeGreet();
  await walk('z',1.02);
  await idle();
  await shot('bakery-approach');
  if(await streetAction('查看营业时间').isVisible()){
    await clickStreet('查看营业时间');
    await locator('notice-text').waitFor({timeout:15000});
    report.seen.hoursNotice=await locator('notice-text').innerText();
    await shot('bakery-system-notice');
  }
  await frame.waitForFunction(()=>window.caseEvidence.read().minute>=420,null,{polling:200,timeout:160000});
  await clickStreet('进面包房');
  await frame.waitForFunction(()=>window.townSlice().morning.room,null,{polling:150});
  const dialogue=locator('bakery-dialogue');
  if(!await dialogue.isVisible()){
    await shot('bakery-before-dialogue');
    const action=streetAction('找桂兰接早班');
    if(!await action.isVisible()){
      await walk('z',-40.46);
      await walk('x',59.40);
    }
    await clickStreet('找桂兰接早班');
  }
  await dialogue.waitFor();
  report.seen.baker={speaker:await locator('bakery-dialogue-title').innerText(),line:await locator('bakery-dialogue-line').innerText()};
  assert.equal(report.seen.baker.speaker,'许桂兰');
  assert.ok(report.seen.baker.line.length>4);
  const flat=await canvas.boundingBox();
  await shot('bakery-speaking');
  await locator('bakery-continue').click();
  const step=await locator('bakery-dialogue-line').textContent({timeout:4000}).catch(()=>null);
  report.seen.baker.nextLine=step;
  assert.ok(step===null||step!==report.seen.baker.line);
  await shot('bakery-advanced');
  await page.keyboard.press('Escape');
  await dialogue.waitFor({state:'hidden',timeout:10000});
  await shot('bakery-dismissed');
  assert.deepEqual(await canvas.boundingBox(),flat);
  const after=await scene();
  await walk('x',after.x+.16);
  report.seen.movedAfterDialogue=(await scene()).x>after.x;
  assert.ok(report.seen.movedAfterDialogue);
  assert.deepEqual(errors,[]);
  await save();
  console.log(meta.buildId,JSON.stringify(report.seen));
  }
}catch(error){
  report.failure=String(error);
  await save();
  throw error;
}finally{await browser.close();}
