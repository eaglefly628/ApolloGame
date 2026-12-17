import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.G628_CLOUD_URL??'http://127.0.0.1:21495/';
const out=new URL(process.env.G628_CLOUD_OUTPUT??'./evidence/',import.meta.url);
await mkdir(out,{recursive:true});
const meta=await fetch(new URL('build-info.json',base)).then(r=>r.json());
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
const errors=[],stages={};
const afternoon=process.env.G628_CLOUD_AFTERNOON==='1';
page.on('pageerror',error=>errors.push(error.message));
page.on('console', msg=>{if(msg.type()==='error')console.error(msg.text());});
function once(source,old,patched) {
  assert.equal(source.split(old).length,2,old);
  return source.replace(old,patched);
}
try {
  await page.route('**/town-canopy-489d0255f80a.js',async route=>{
    const path=meta.skyGuardParent?'./dist/assets/town-canopy-489d0255f80a.js'
      :'../game628-weather-cloud-front-street-20261212/dist/assets/town-canopy-489d0255f80a.js';
    let body=await readFile(new URL(path,import.meta.url),'utf-8');
    if(afternoon)body=once(body,'id:"afternoon-shopfront-station",townDayIndex:1,time:"14:08"',
      'id:"afternoon-shopfront-station",townDayIndex:1,time:"14:18"');
    body=once(body,'const cloudArt=','if(window.cloudCaptureRequest)this.lastRenderSig="";const cloudArt=');
    body=once(body,'placeStreetSky(this.sky,P,cloudOutdoors),',`placeStreetSky(this.sky,P,cloudOutdoors),(()=>{
      const sky=this.sky;
      if(!sky)return;
      const state=window.townSlice?.();
      const radius=sky.geometry.parameters.radius * sky.scale.x;
      const offset=sky.position.distanceTo(P.position);
      const info=window.cloudProbe={
        yaw:sky.rotation.y,far:P.far,near:P.near,eye:P.position.toArray(),radius,offset,
        inside:offset+radius<P.far && radius-offset>P.near,
        mode:sky.material.map.image.width===1024?'art':'clear',
        orientation:[sky.rotation.x,sky.rotation.y,sky.rotation.z],
        camYaw:state?.camera.yaw, camPitch:state?.camera.pitch,
        textureId:sky.material.map.uuid,draws:0,
      };
      const track=window.cloudTrack;
      if(track && cloudOutdoors){
        const phase=state?.crossing??(state?.aboard?(state.bus.moving?'ride-moving':'ride-seated'):'walking');
        const row=track[phase]??={frames:0,failed:0,minFarMargin:Infinity,skyFrames:0,textures:[],camYawMin:Infinity,camYawMax:-Infinity,camPitchMax:0,skyYawMax:0};
        row.frames++;
        if(Number.isFinite(info.camYaw)){
          row.camYawMin=Math.min(row.camYawMin,info.camYaw);
          row.camYawMax=Math.max(row.camYawMax,info.camYaw);
          row.camPitchMax=Math.max(row.camPitchMax,Math.abs(info.camPitch));
          row.skyYawMax=Math.max(row.skyYawMax,Math.abs(info.yaw));
        }
        row.minFarMargin=Math.min(row.minFarMargin,P.far-offset-radius);
        if(!info.inside)row.failed++;
        if(info.mode==='art'){
          row.skyFrames++;
          if(!row.textures.includes(info.textureId))row.textures.push(info.textureId);
        }
      }
      sky.onBeforeRender=()=>{info.draws++};
    })(),`);
    const render='((post)=>post?this.post.render(this.scene,P,post,Ye):this.gl.render(this.scene,P))(Ue??(bloomOutside?bloomModes[bloomMode]:null));';
    body=once(body,render,`{
      const render=()=>${render.slice(0,-1)};
      const canvas=this.gl.domElement;
      if(window.cloudCaptureRequest&&cloudArt&&this.sky){
        const request=window.cloudCaptureRequest;
        let clearPng;
        if(request.pair){
          const map=this.sky.material.map;
          const clear=RT({...O,clouds:false});
          try {
            this.sky.material.map=clear;
            render();
            clearPng=canvas.toDataURL('image/png');
          } finally {
            this.sky.material.map=map;
            clear.dispose();
          }
        }
        window.cloudProbe.draws=0;
        render();
        window.cloudCaptureResult={clear:clearPng,art:canvas.toDataURL('image/png'),
          town:structuredClone(window.townSlice()),sky:{...window.cloudProbe}};
        window.cloudCaptureRequest=null;
      } else render();
    }`);
    await route.fulfill({status:200,contentType:'text/javascript',body});
  });
  let frame;
  if(afternoon){
    const route='play.html?qa=1&crowd=afternoon-shopfront-station';
    await page.goto(new URL(route,base).href);
    await page.getByRole('button',{name:'开始生活',exact:true}).click({timeout:120000});
    frame=page.mainFrame();
  }else{
    await page.goto(base);
    await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
    await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click({timeout:120000});
    await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:120000});
    frame=await (await page.waitForSelector('#preview')).contentFrame();
  }
  const wait=(fn,arg,timeout=110000)=>frame.waitForFunction(fn,arg,{timeout});
  const walk=async(axis,target,run=false)=>{
    await frame.locator('#town-stage').focus();
    return frame.evaluate(({axis,target,run})=>new Promise((resolve,reject)=>{
    const direction=Math.sign(target-window.townSlice()[axis]);if(!direction){resolve();return;}
    const code=axis==='x'?(direction>0?'KeyD':'KeyA'):(direction>0?'KeyS':'KeyW');
    const key=(type,id=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:id,bubbles:true}));
    if(run)key('keydown','ShiftLeft');key('keydown');
    const until=performance.now()+60000;
    let nextKey=performance.now()+500;
    function sample(){
      if((window.townSlice()[axis]-target)*direction>=0||performance.now()>until){
        key('keyup');if(run)key('keyup','ShiftLeft');
        if((window.townSlice()[axis]-target)*direction>=0)resolve();
        else reject(Error('Movement blocked '+axis+' '+target));
      }else {
        if(performance.now()>nextKey){key('keydown');nextKey=performance.now()+500;}
        setTimeout(sample,25);
      }
    }
    sample();
  }),{axis,target,run});
  };
  const save=(extra={})=>writeFile(new URL('review.json',out),JSON.stringify({build:meta.buildId,stages,errors,...extra},null,2)+'\n');
  const state=()=>frame.evaluate(()=>{
    const s=window.townSlice();
    return {x:s.x,z:s.z,clock:s.clock,bus:s.bus,aboard:s.aboard,crossing:s.crossing??null,speed:s.speed,
      camera:s.camera,sky:window.cloudProbe,phase:s.morning.place};
  });
  async function capture(name,pair=true){
    await frame.evaluate(pair=>{
      window.cloudCaptureResult=null;
      window.cloudCaptureRequest={pair};
    },pair);
    await wait(()=>Boolean(window.cloudCaptureResult),undefined,25000);
    const {town,sky,...images}=await frame.evaluate(()=>window.cloudCaptureResult);
    assert(sky.inside && sky.draws>0,name);
    const {x,z,clock,bus,aboard,crossing,speed,camera,morning}=town;
    const sample={x,z,clock,bus,aboard,crossing,speed,camera,phase:morning.place,sky};
    for(const mode of pair?['clear','art']:['art']){
      const image=Buffer.from(images[mode].split(',')[1],'base64');
      await writeFile(new URL(name+'-'+mode+'.png',out),image);
      stages[name+'-'+mode]={...sample,sky:{...sky,mode},sameRenderedFrame:pair};
    }
    console.log(name,clock,camera.distance,camera.pitch,sky.radius,sky.offset,bus.moving);
    await save();
    return sample;
  }
  if(!afternoon){
    await wait(()=>window.townSlice?.().morning.place==='home');
    await walk('z',-59.8);
    await frame.getByRole('button',{name:'出门去后街',exact:true}).press('Enter');
    await wait(()=>window.townSlice().morning.place==='street');
    await walk('x',52.03);
    await walk('z',1.05,true);
    await walk('x',59.9,true);
  } else {
    await wait(()=>window.townSlice?.().morning.place==='street');
  }
  await walk('z',2.45);
  await walk('x',114.82,true);
  await walk('z',3.27);
  await wait(()=>{const s=window.townSlice();return s.near==='wutong-east'&&Math.abs(s.speed)<.03;});
  await frame.evaluate(()=>window.cloudTrack={});
  console.log('reached platform', (await state()).clock);
  const platform=await capture('platform');
  assert(platform.camera.distance<11 && !platform.aboard && !platform.bus.boardable);
  const waiting=(await state()).clock;
  console.log('waiting for the scheduled bus',waiting);
  const arrival=await frame.evaluate(()=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+180000;
    function tryBoard(){
      const state=window.townSlice();
      const board=document.getElementById('street-prompt-boarding');
      if(state.bus.station==='wutong-east'&&state.bus.boardable&&board?.getClientRects().length&&!board.disabled){
        board.click();
        resolve({clock:state.clock});
      }else if(performance.now()>deadline)reject(Error('Scheduled boarding window did not appear'));
      else requestAnimationFrame(tryBoard);
    }
    tryBoard();
  }));
  await wait(()=>{const s=window.townSlice();return s.aboard==='riverside-park'&&!s.crossing&&s.camera.distance>20.45;});
  const seated=await capture('seated');
  assert.equal(seated.aboard,'riverside-park');
  assert(seated.camera.distance>20 && seated.camera.pitch>.37);
  await wait(()=>{const s=window.townSlice();return s.bus.moving&&s.bus.x>114&&s.aboard;});
  const moving=await capture('moving',false);
  assert(moving.bus.moving);
  await wait(()=>{const s=window.townSlice();return !s.crossing&&!s.aboard&&s.x>240&&s.camera.distance<10.7;},undefined,200000);
  await wait(()=>{const s=window.townSlice();return Math.abs(s.camera.distance-10.6)<.005&&Math.abs(s.camera.pivotX-s.x)<.02;});
  const alighted=await capture('alighted');
  assert(alighted.x>240 && !alighted.aboard && alighted.camera.distance<10.7);
  const tracking=await frame.evaluate(()=>window.cloudTrack);
  for(const phase of ['walking','board','ride-seated','ride-moving','alight']){
    assert(tracking[phase]?.skyFrames>0,phase+' has no cloud samples');
    assert.equal(tracking[phase].failed,0,phase+' had clipped samples');
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  const from=await frame.evaluate(()=>window.cloudProbe.yaw);
  await wait(yaw=>Math.abs(window.cloudProbe.yaw-yaw)>.001,from,20000);
  const to=await frame.evaluate(()=>window.cloudProbe.yaw);
  await page.emulateMedia({reducedMotion:'reduce'});
  await wait(()=>window.cloudProbe.yaw===0,undefined,15000);
  const reduced=await frame.evaluate(()=>window.cloudProbe.yaw);
  assert.deepEqual(errors,[]);
  const textureIds=new Set(Object.values(tracking).flatMap(row=>row.textures));
  assert.equal(textureIds.size,1,'same sunny texture should survive the full route');
  assert(Math.max(...Object.values(tracking).map(row=>row.camYawMax))-
    Math.min(...Object.values(tracking).map(row=>row.camYawMin))>.4);
  assert(Object.values(tracking).some(row=>row.camPitchMax>.4));
  assert(Object.values(tracking).every(row=>row.skyYawMax===0));
  await save({passed:true,scenario:afternoon?'afternoon QA clock seed':'normal title',waiting,arrival:arrival.clock,tracking,drift:{from,to,reduced}});
} catch(e) {
  console.error(e);
  await writeFile(new URL('review-failure.json',out),JSON.stringify({build:meta.buildId,stages,errors,error:String(e)},null,2)+'\n');
  throw e;
} finally {await browser.close();}
