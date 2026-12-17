import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const out=new URL(process.env.G628_WEATHER_OUTPUT??'./weather-baseline/',import.meta.url);
const origin=process.env.G628_WEATHER_TARGET??'http://127.0.0.1:21495/';
const source=process.env.G628_WEATHER_SOURCE??'http://127.0.0.1:21496/';
const expectFixed=process.env.G628_WEATHER_FIXED==='1';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling']});
const errors=[];
const report={expectedFixed:expectFixed,source:{},stages:{}};
const save=()=>writeFile(new URL('review.json',out),JSON.stringify(report,null,2)+'\n');
function once(body,a,b){
  assert.equal(body.split(a).length,2,a);
  return body.replace(a,b);
}
async function start(page,url,inStreet){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'开始生活',exact:true}).click({timeout:120000});
  await page.waitForFunction(street=>window.townSlice?.().morning.place===(street?'street':'home'),inStreet,{timeout:60000});
}
async function newPage(){
  const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  return page;
}
try{
  const previous=process.env.G628_WEATHER_SOURCE_REPORT;
  if(previous){
    report.source=JSON.parse(await readFile(new URL(previous,import.meta.url),'utf-8')).source;
  }else{
    for(const weather of ['rain','snow']){
      const page=await newPage();
      await page.route('**/town-ChxYaqFh.js',async route=>{
        const response=await route.fetch();
        const anchor='scroll:.02+g.wind*.07});';
        const body=once(await response.text(),anchor,anchor+'window.weatherSkySample={...this.sky};');
        await route.fulfill({response,body});
      });
      await start(page,source+'play.html?qa=1&crowd=morning-bakery&weather='+weather,true);
      await page.waitForFunction(regime=>{
        const state=window.townSlice?.();
        return state?.weather?.regime===regime&&state.weather.rain>0&&window.weatherSkySample;
      },weather,{timeout:35000});
      report.source[weather]=await page.evaluate(()=>({
        weather:window.townSlice().weather,clock:window.townSlice().clock,sky:window.weatherSkySample
      }));
      assert(report.source[weather].sky.clouds);
      assert(report.source[weather].weather.fog);
      console.log('measured weather producer',weather,report.source[weather].weather.rain,report.source[weather].sky);
      await save();
      await page.close();
    }
  }
  report.build=(await fetch(origin+'build-info.json').then(response=>response.json())).buildId;
  const host=new URL(expectFixed?'./dist/assets/town-canopy-489d0255f80a.js'
    :'../game628-weather-cloud-front-street-20261212/dist/assets/town-canopy-489d0255f80a.js',import.meta.url);
  const hostBody=await readFile(host,'utf-8');
  let page;
  async function newProbePage() {
    const probe=await newPage();
    await probe.route('**/town-canopy-489d0255f80a.js',async route=>{
    let body=once(hostBody,'const O=XI(e);const cloudArt=',`const O=window.skyRegressionOverride??XI(e);
      if(window.skyRegressionCapture)this.lastRenderSig="";const cloudArt=`);
    const anchor='((post)=>post?this.post.render(this.scene,P,post,Ye):this.gl.render(this.scene,P))(Ue??(bloomOutside?bloomModes[bloomMode]:null));';
    body=once(body,anchor,`{
      const capture=window.skyRegressionCapture;
      ${anchor}
      if(capture&&this.sky){
        const texture=this.sky.material.map;
        window.skyRegressionResult={id:capture,outdoors:cloudOutdoors,art:cloudArt,
          input:{...O},texture:{id:texture.uuid,width:texture.image.width,height:texture.image.height},
          png:this.gl.domElement.toDataURL('image/png')};
        window.skyRegressionCapture=null;
      }
    }`);
    await route.fulfill({status:200,contentType:'text/javascript',body});
  });
    return probe;
  }
  async function capture(name,override=null){
    await page.evaluate(({name,override})=>{
      window.skyRegressionOverride=override;
      window.skyRegressionCapture=name;
    },{name,override});
    await page.waitForFunction(name=>window.skyRegressionResult?.id===name,name,{timeout:25000});
    const {png,...result}=await page.evaluate(()=>window.skyRegressionResult);
    report.stages[name]=result;
    await writeFile(new URL(name+'.png',out),Buffer.from(png.split(',')[1],'base64'));
    console.log(name,result.outdoors,result.art,result.texture.width,result.input.cloudTint);
    await save();
    return result;
  }
  // R3 has no live weather override. A real rainy QA URL must remain its ordinary indoor entry.
  page=await newProbePage();
  await start(page,origin+'play.html?qa=1&weather=rain',false);
  report.r3WeatherEntry=await page.evaluate(()=>({room:window.townSlice().morning.place,
    weatherConsumer:Object.hasOwn(window.townSlice(),'weather')}));
  assert.equal(report.r3WeatherEntry.weatherConsumer,false);
  const room=await capture('room');
  assert(!room.outdoors&&!room.art&&room.texture.width===512);
  await page.close();
  page=await newProbePage();
  await start(page,origin+'play.html?qa=1&crowd=morning-bakery',true);
  const sunny=await capture('sunny-before');
  assert(sunny.outdoors&&sunny.art&&sunny.texture.width===1024);
  for(const weather of ['rain','snow']){
    const tested=await capture(weather,report.source[weather].sky);
    assert(tested.outdoors&&tested.input.clouds);
    assert.equal(tested.art,!expectFixed);
    assert.equal(tested.texture.width,expectFixed?512:1024);
  }
  const restored=await capture('sunny-restored');
  assert(restored.outdoors&&restored.art&&restored.texture.width===1024);
  assert.deepEqual(errors,[]);
  report.errors=errors;
  report.passed=true;
  await save();
} catch(error) {
  report.failure=String(error);
  report.errors=errors;
  await save();
  throw error;
} finally {await browser.close();}
