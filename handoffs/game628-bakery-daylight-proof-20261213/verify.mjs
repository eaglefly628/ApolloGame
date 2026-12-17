import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origins=(process.env.G628_LIGHT_ORIGINS??'http://127.0.0.1:21634/,http://127.0.0.1:21634/').split(',');
assert.equal(origins.length,2);
const output=new URL(process.env.G628_LIGHT_OUTPUT??'./matched/',import.meta.url);
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[],reports={},normal={};
const save=()=>writeFile(new URL('review.json',output),JSON.stringify({normal,reports,errors},null,2)+'\n');
const render='((post)=>post?this.post.render(this.scene,P,post,Ye):this.gl.render(this.scene,P))(Ue??(bloomOutside?bloomModes[bloomMode]:null));';
function once(source,a,b){
  assert.equal(source.split(a).length,2,a);
  return source.replace(a,b);
}
async function selected(origin){
  const play=new URL('play.html',origin);
  const meta=await fetch(new URL('build-info.json',origin)).then(r=>r.json());
  const html=await fetch(play).then(r=>r.text());
  const sourceUrl=new URL(html.match(/src="(\/assets\/town-[^"]+\.js)"/)[1],origin);
  const source=await fetch(sourceUrl).then(r=>r.text());
  const cloud=await fetch(new URL('art/weather-clouds/cloud-belt.png',origin)).then(r=>r.arrayBuffer());
  return {play,meta,sourceUrl,source,cloudSha:createHash('sha256').update(Buffer.from(cloud)).digest('hex')};
}
async function sample(set,label,clock){
  const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));
  const url=new URL(set.play);
  if(clock){
    url.search=new URLSearchParams({qa:'1',crowd:'morning-bakery'});
    let script=once(set.source,'id:"morning-bakery",townDayIndex:1,time:"07:05"',
      'id:"morning-bakery",townDayIndex:1,time:"'+clock+'"');
    script=once(script,'id==="morning-bakery"?{x:55.8,y:2.45}',
      'id==="morning-bakery"?{x:59.92,y:2.27}');
    // Photo clock in this browser response only. Let rendering and animations run.
    assert.equal(script.split('this.held?0:').length,3);
    script=script.replaceAll('this.held?0:','true?0:');
    script=once(script,render,`{
      ${render}
      const state=window.townSlice?.();
      const birds=window.streetBirdsState?.();
      const yaw=this.sky?.rotation.y;
      if(!window.lightPhoto && state?.clock===${JSON.stringify(clock)} && state.morning.place==='street'
        && birds?.district==='front'&&birds.phase==='waiting'&&birds.count===0
        && yaw>=.0168 && this.sky.material.map.image.width===1024 && state.stage.frame>=100
        && state.stream?.sections?.some(section=>section.id==='town-block-02'&&section.ready&&section.active>0)){
        const world=window.apolloPrototype.snapshot();
        window.lightPhoto={state:{clock:state.clock,time:state.time,x:state.x,z:state.z,speed:state.speed,camera:state.camera},
          projection:P.projectionMatrix.toArray(),worldCamera:P.matrixWorld.toArray(),cameraNear:P.near,cameraFar:P.far,
          sky:{...world.sky?.Sky3D,yaw,mode:'art',width:this.sky.material.map.image.width,
            height:this.sky.material.map.image.height,radius:this.sky.geometry.parameters.radius*this.sky.scale.x},
          bakeryStream:state.stream, models:state.stage.models,
          rain:world.sky?.Rain3D??null,weather:world.sky?.Sky3D?.weather??null,
          fog:KI(e)??null,sun:{...world.sun?.Light3D},ambient:{...world.ambient?.Light3D},
          birds, motionPreference:matchMedia('(prefers-reduced-motion: reduce)').matches,
          png:this.gl.domElement.toDataURL('image/png')};
      }
    }`);
    await page.route(set.sourceUrl.href,route=>route.fulfill({status:200,contentType:'text/javascript',body:script}));
  }
  try{
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:80000});
    await page.getByRole('button',{name:'开始生活',exact:true}).click({timeout:80000});
    if(!clock){
      await page.waitForFunction(()=>window.townSlice?.().morning.place==='home',undefined,{timeout:65000});
      normal[label]=await page.evaluate(()=>{
        const s=window.townSlice();
        return {clock:s.clock,place:s.morning.place,birds:window.streetBirdsState?.()};
      });
      console.log('ordinary',label,normal[label]);
      await save();
      return;
    }
    await page.waitForFunction(()=>Boolean(window.lightPhoto),undefined,{timeout:200000});
    const {png,...photo}=await page.evaluate(()=>window.lightPhoto);
    reports[label]={build:set.meta.buildId,cloudSha:set.cloudSha,...photo};
    await writeFile(new URL(label+'.png',output),Buffer.from(png.split(',')[1],'base64'));
    await save();
    console.log(label,photo.state.clock,photo.state.x,photo.state.z,photo.sky.yaw,photo.birds.phase,photo.sun,photo.ambient);
  }catch(e){
    console.error(label,await page.evaluate(()=>({
      clock:window.townSlice?.().clock, place:window.townSlice?.().morning.place,
      birds:window.streetBirdsState?.(),stage:window.townSlice?.().stage,
    })).catch(()=>null),String(e));
    throw e;
  }finally{await page.close();}
}
try{
  const builds=await Promise.all(origins.map(selected));
  if(process.env.G628_LIGHT_SKIP_INTRO!=='1')await sample(builds[0],'reference');
  for(const [key,clock] of [['morning','07:00'],['noon','12:00']]){
    for(const i of [0,1])await sample(builds[i],key+(i?'B':'A'),clock);
    const a=reports[key+'A'],b=reports[key+'B'];
    assert.deepEqual(a.state,b.state,key+' game clock and camera');
    for(const name of ['worldCamera','projection','sun','ambient','fog','weather','rain','cloudSha','motionPreference']){
      assert.deepEqual(a[name],b[name],key+' '+name);
    }
    const {yaw:ay,...as}=a.sky,{yaw:by,...bs}=b.sky;
    assert.deepEqual(as,bs);
    assert(Math.abs(ay-by)<=.0002);
    for(const name of ['phase','district','reason','count','clip']){
      assert.deepEqual(a.birds[name],b.birds[name],key+' birds '+name);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('matched two cold starts at both clocks');
} finally{
  await save();
  await browser.close();
}
