import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const parent='http://127.0.0.1:21665',candidate='http://127.0.0.1:21671';
const output=new URL('./evidence/',import.meta.url);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const report={errors:[]};
if(process.env.G628_HOME_LEGACY_FIXTURE){
  try{
    const previous=JSON.parse(await readFile(new URL('route.json',output),'utf8'));
    if(previous['parent-legacy-cup'])report['parent-legacy-cup']=previous['parent-legacy-cup'];
  }catch(error){if(error.code!=='ENOENT')throw error;}
}
const save=()=>writeFile(new URL('route.json',output),JSON.stringify(report,null,2)+'\n');
let frame,page;
try {
  async function boot(origin){
    page.setDefaultTimeout(90000);
    await page.goto(origin);
    await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
    await page.locator('#entry[data-face-ready=true]').waitFor({timeout:60000});
    await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click();
    await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:85000});
    const match=f=>f.url().includes('/play.html');
    frame=page.frames().find(match)??await page.waitForEvent('framenavigated',{predicate:match});
    await ready();
  }
  const ready=()=>frame.waitForFunction(()=>window.townSlice?.().morning.place==='home',undefined,{timeout:80000});
  const btn=name=>frame.getByRole('button',{name,exact:true});
  const read=()=>frame.evaluate(()=>{
    const v=window.townSlice(),w=window.apolloPrototype.snapshot(),s=window.caseEvidence.read();
    return {x:v.x,z:v.z,clock:v.clock,camera:v.camera,place:v.morning.place,
      placed:s.placed['home:table']??null,cup:w['home-keepsake-cup']?.Visibility?.visible,
      bagCup:s.bag.items.filter(x=>x.kind==='cup').reduce((total,x)=>total+x.qty,0),
      layout:s.homeFurniture??null,
      stool:w['r4-stool'].Transform3D,table:w['r4-worktop'].Transform3D,
      potPose:w['r4-plant-table'].Transform3D,cupPose:w['home-keepsake-cup'].Transform3D,
      stoolProxy:w['home-proxy-stool-footprint'].Transform,
      tableProxy:w['home-proxy-worktop-footprint'].Transform};
  });
  const shot=async name=>{
    report[name]=await read();
    await page.screenshot({path:new URL(name+'.png',output).pathname});
    await save();
    console.log(name,report[name].x,report[name].z);
  };
  async function walk(axis,target){
    await frame.locator('#town-stage').focus();
    return frame.evaluate(({axis,target})=>new Promise((resolve,reject)=>{
      const sign=Math.sign(target-window.townSlice()[axis]);
      if(!sign){resolve();return;}
      const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
      const key=type=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
      const until=performance.now()+27000;
      key('keydown');
      function tick(){
        const v=window.townSlice();
        if((v[axis]-target)*sign>=0||performance.now()>until){
          key('keyup');
          if((v[axis]-target)*sign>=0)resolve();
          else reject(Error('blocked '+axis+': '+v.x+', '+v.z));
          return;
        }
        requestAnimationFrame(tick);
      }
      tick();
    }),{axis,target});
  }
  let state;
  const fixture=process.env.G628_HOME_LEGACY_FIXTURE;
  if(fixture){
    try {state=JSON.parse(await readFile(fixture,'utf8'));} catch(error){if(error.code!=='ENOENT')throw error;}
  }
  if(!state){
  const original=await browser.newContext({viewport:{width:1440,height:810}});
  page=await original.newPage();
  await boot(parent);
  await frame.locator('#home-table-cue').waitFor();
  await btn('背包').click();
  await frame.getByRole('button',{name:/蓝杯.*1/}).click();
  await btn('放到桌上').click();
  await frame.waitForFunction(()=>window.caseEvidence.read().placed['home:table']==='cup');
  await shot('parent-legacy-cup');
  assert.equal(report['parent-legacy-cup'].cup,true);
  state=await original.storageState({indexedDB:true});
  const old=state.origins.find(x=>x.origin===parent);
  assert.ok(old?.indexedDB?.length || old?.localStorage?.length);
  old.origin=candidate;
  await original.close();

    if(fixture)await writeFile(fixture,JSON.stringify(state),{mode:0o600});
  }
  const home=await browser.newContext({viewport:{width:1440,height:810},storageState:state});
  page=await home.newPage();
  page.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount-reject'))console.error(m.text());});
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await boot(candidate);
  await btn('布置').waitFor();
  assert.equal(await frame.locator('#home-table-cue').count(),0);
  assert.equal(await btn('收回随身杯').count(),0);
  await shot('arrival');
  assert.equal(report.arrival.cup,true);
  assert.equal(report.arrival.placed,'cup');

  await walk('x',54);
  await shot('yard');
  assert.ok(report.yard.x>52.92);
  assert.ok(report.yard.camera.pivotX>54);
  await walk('x',49);
  await shot('yard-return');
  assert.ok(report['yard-return'].x<52.92);
  assert.equal(report['yard-return'].camera.pivotX,report.arrival.camera.pivotX);

  await btn('布置').click();
  await btn('木桌').click();
  for(let i=0;i<7;i++)await btn('左').click();
  assert.equal(await btn('确认').isDisabled(),true);
  assert.match(await frame.locator('#home-decor-status').innerText(),/这里放不下/);
  await shot('blocked');
  assert.equal(await btn('取消').isVisible(),true);
  await page.keyboard.press('Escape');
  await btn('布置').waitFor();
  assert.deepEqual((await read()).table,report.arrival.table);
  assert.equal((await read()).layout,null);
  await shot('cancel');

  await btn('布置').click();
  await btn('圆木凳').click();
  for(let i=0;i<5;i++)await btn('右').click();
  assert.equal(await btn('确认').isEnabled(),true);
  await shot('preview-stool');
  await btn('确认').click();
  await frame.waitForFunction(()=>window.caseEvidence.read().homeFurniture?.stool);
  await shot('stool-saved');
  assert.equal(report['stool-saved'].stool.x,report['stool-saved'].stoolProxy.x);

  await btn('布置').click();
  await btn('木桌').click();
  await btn('向窗').click();
  await btn('向窗').click();
  await btn('旋转').click();
  assert.equal(await btn('确认').isEnabled(),true);
  await shot('preview-table');
  await btn('确认').click();
  await frame.waitForFunction(()=>window.caseEvidence.read().homeFurniture?.table);
  await shot('table-saved');
  const placed=report['table-saved'];
  assert.equal(placed.table.rotY,Math.PI/2);
  assert.equal(placed.table.x,placed.tableProxy.x);
  assert.equal(placed.table.x,placed.potPose.x);
  assert.equal(placed.table.z,placed.potPose.z);
  assert.ok(Math.abs(placed.cupPose.z-(placed.table.z-.32))<1e-6);
  assert.equal(placed.cup,true);

  // F5 reloads the normal title and the existing local game save.
  await page.reload();
  await boot(candidate);
  await frame.waitForFunction(()=>window.apolloPrototype.snapshot()['r4-worktop'].Transform3D.rotY===Math.PI/2);
  await shot('reentered');
  for(const key of ['layout','stool','table','potPose','cupPose','placed','cup']){
    assert.deepEqual(report.reentered[key],placed[key]);
  }
  assert.equal(await frame.locator('#home-table-cue').count(),0);
  assert.deepEqual(report.errors,[]);
  await save();
} finally {
  await browser.close();
}
