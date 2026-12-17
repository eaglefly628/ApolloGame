import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.G628_CLOUD_URL??'http://127.0.0.1:21482/';
const out=new URL(process.env.G628_CLOUD_OUTPUT??'./evidence/',import.meta.url);
await mkdir(out,{recursive:true});
const meta=await fetch(new URL('build-info.json',base)).then(r=>r.json());
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
const errors=[],stages={};
page.on('pageerror',error=>errors.push(error.message));
page.on('console', msg=>{if(msg.type()==='error')console.error(msg.text());});
function once(source,old,patched) {
  assert.equal(source.split(old).length,2,old);
  return source.replace(old,patched);
}
try {
  await page.route('**/town-canopy-489d0255f80a.js',async route=>{
    const response=await route.fetch();
    let body=await response.text();
    body=once(body,'const cloudArt=','if(window.cloudCaptureRequest)this.lastRenderSig="";const cloudArt=');
    body=once(body,'placeStreetSky(this.sky,P,cloudOutdoors),',`placeStreetSky(this.sky,P,cloudOutdoors),(()=>{
      if(!window.cloudCaptureRequest||!this.sky)return;
      const sky=this.sky;
      const offset=sky.position.distanceTo(P.position);
      const radius=sky.geometry.parameters.radius*sky.scale.x;
      const info=window.cloudProbe={cameraMatrix:P.matrixWorld.toArray(),
        projectionInverse:P.projectionMatrixInverse.toArray(),yaw:sky.rotation.y,
        inside:offset+radius<P.far&&radius-offset>P.near,draws:0,triangles:sky.geometry.index.count/3,
        width:sky.material.map.image.width,height:sky.material.map.image.height};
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
    await route.fulfill({response,body});
  });
  await page.goto(base);
  await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
  await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click({timeout:120000});
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:120000});
  const frame=await (await page.waitForSelector('#preview')).contentFrame();
  const wait=(fn,arg,timeout=110000)=>frame.waitForFunction(fn,arg,{timeout});
  const walk=async(axis,target,run=false)=>{
    await frame.locator('#town-stage').focus();
    return frame.evaluate(({axis,target,run})=>new Promise((resolve,reject)=>{
    const direction=Math.sign(target-window.townSlice()[axis]);if(!direction){resolve();return;}
    const code=axis==='x'?(direction>0?'KeyD':'KeyA'):(direction>0?'KeyS':'KeyW');
    const key=(type,id=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:id,bubbles:true}));
    if(run)key('keydown','ShiftLeft');key('keydown');
    let position=window.townSlice()[axis];
    let until=performance.now()+4500;
    let nextKey=performance.now()+500;
    function sample(){
      const current=window.townSlice()[axis];
      if(Math.abs(current-position)>.04){position=current;until=performance.now()+4500;}
      if((window.townSlice()[axis]-target)*direction>=0||performance.now()>until){
        key('keyup');if(run)key('keyup','ShiftLeft');
        if((window.townSlice()[axis]-target)*direction>=0)resolve();
        else reject(Error('Movement blocked '+axis+' '+target+' at '+JSON.stringify([window.townSlice().x,window.townSlice().z])));
      }else {
        if(performance.now()>nextKey){key('keydown');nextKey=performance.now()+500;}
        setTimeout(sample,25);
      }
    }
    sample();
  }),{axis,target,run});
  };
  const save=(extra={})=>writeFile(new URL('review.json',out),JSON.stringify({build:meta.buildId,stages,errors,...extra},null,2)+'\n');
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
    console.log(name,clock,camera.distance,camera.pitch,sky.draws,sky.triangles,bus.moving);
    await save();
    return sample;
  }
  await wait(()=>window.townSlice?.().morning.place==='home');
  await walk('z',-59.8);
  await frame.getByRole('button',{name:'出门去后街',exact:true}).press('Enter');
  await wait(()=>window.townSlice().morning.place==='street');
  try {
    await walk('x',52.03);
  } catch (error) {
    console.log(String(error));
    await walk('z',-13.48);
    await walk('x',52.03);
  }
  await walk('z',2.18,true);
  for(const [label,x] of [['west',55.6],['bakery',59.9],['east',65.5]]){
    try {
      await walk('x',x);
    } catch (error) {
      console.log(String(error));
      await walk('z',3.15);
      await walk('x',x);
      await walk('z',2.19);
    }
    await wait(()=>{const s=window.townSlice();return Math.abs(s.speed)<.03&&Math.abs(s.camera.pivotX-s.x)<.05;});
    const shot=await capture(label);
    assert.equal(shot.phase,'street');
    assert(Math.abs(shot.x-x)<.25 && shot.camera.distance<11);
  }
  assert.deepEqual(errors,[]);
  await save({passed:true});
} catch(e) {
  console.error(e);
  await writeFile(new URL('review-failure.json',out),JSON.stringify({build:meta.buildId,stages,errors,error:String(e)},null,2)+'\n');
  throw e;
} finally {await browser.close();}
