import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const root='http://127.0.0.1:21938/';
const cases=process.argv.slice(2).length?process.argv.slice(2):['off','on'];
const out='evidence';
await mkdir(out,{recursive:true});
try {
  for(const name of cases){
    const off=name.startsWith('off'), side=name.endsWith('-side');
    const videoDir=out+'/video-'+name;
    const ctx=await browser.newContext({viewport:{width:1280,height:820},recordVideo:{dir:videoDir,size:{width:1280,height:820}}});
    const page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.supportSamples=[];
      addEventListener('game628:support-r2',event=>{
        const state=typeof window.townSlice==='function'?window.townSlice():null;
        window.supportSamples.push({...event.detail,accepted:state?[state.x,state.z]:null});
      });
    });
    try {
      const info=await page.request.get(root+'build-info.json').then(r=>r.json());
      await page.goto(root+'?ground-r3-probe=1'+(off?'&ground-r4-off=1':'')+(side?'&support-side=1':''));
      await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#entry')?.dataset.faceReady==='true',null,{timeout:60000});
      await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click();
      const frame=await (await page.waitForSelector('#preview')).contentFrame();
      await frame.waitForURL(/\/play\.html\?/);
      await page.waitForFunction(()=>document.querySelector('#entry-curtain').hidden,null,{timeout:60000});
      const state=()=>frame.evaluate(()=>window.townSlice());
      const key=async(code,down)=>frame.evaluate(([code,down])=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true})),[code,down]);
      const move=async(code,axis,goal,dir)=>{
        const current=await state();
        if((current[axis]-goal)*dir>=0)return;
        await key(code,true);
        try{await frame.waitForFunction(([a,g,d])=>(window.townSlice()[a]-g)*d>=0,[axis,goal,dir],{timeout:45000});}
        finally{await key(code,false);}
      };
      const advance=async(axis,meters)=>frame.evaluate(([axis,meters])=>new Promise((ok,bad)=>{
        const start=window.townSlice()[axis], sign=Math.sign(meters), deadline=performance.now()+18000;
        function frame(){
          if(sign*(window.townSlice()[axis]-start)>=Math.abs(meters))return ok();
          if(performance.now()>deadline)return bad(Error('Travel blocked from '+start+' at '+window.townSlice()[axis]));
          requestAnimationFrame(frame);
        }
        frame();
      }),[axis,meters]);
      const atWalkPhase=phase=>frame.waitForFunction(t=>{
        const last=window.supportSamples.at(-1);
        return last?.clip==='walk'&&last.phase>=t&&last.phase<t+.055;
      },phase,{timeout:22000});
      const idle=()=>frame.evaluate(()=>new Promise(ok=>{
        let ticks=0;
        function step(){if(++ticks>=35)ok();else requestAnimationFrame(step);}
        requestAnimationFrame(step);
      }));
      await move('KeyS','z',-59.70,1);
      await frame.getByRole('button',{name:'出门去后街',exact:true}).click();
      await frame.waitForFunction(()=>window.townSlice().morning.place==='street');
      const segments=[];
      async function record(label,exec,keys,done){
        const start=await state();
        const index=await frame.evaluate(()=>window.supportSamples.length);
        await exec();
        const rows=await frame.evaluate(i=>window.supportSamples.slice(i),index);
        const end=await state();
        assert(rows.length>=3,label);
        segments.push({label,start:{x:start.x,z:start.z,camera:start.camera},end:{x:end.x,z:end.z,motion:end.motion},keys,rows});
        await writeFile(out+'/'+name+'.json',JSON.stringify({build:info.buildId,model:end.modelKey,errors,segments})+'\n');
        if(done)assert.ok(done(start,end),label);
      }
      await record('后街 D 同向',async()=>{await key('KeyD',true);await advance('x',3.5);},['KeyD'],(a,b)=>b.x>a.x+2);
      await record('后街 松 D',async()=>{await key('KeyD',false);await idle();},[],(_,b)=>b.motion==='idle');
      await move('KeyA','x',52.05,-1);
      await move('KeyS','z',2.27,1);
      await record('前街 D 两周期',async()=>{await key('KeyD',true);await advance('x',3.6);},['KeyD'],(a,b)=>b.x>a.x+2);
      await atWalkPhase(.135);
      await record('前街 D 走转跑',async()=>{await key('ShiftLeft',true);await advance('x',2.5);},['KeyD','ShiftLeft'],(_,b)=>b.motion==='run');
      await record('前街 D 跑转走',async()=>{await key('ShiftLeft',false);await advance('x',1.4);},['KeyD'],(_,b)=>b.motion==='walk');
      await atWalkPhase(.835);
      await record('前街 D 左侧支撑走转跑',async()=>{await key('ShiftLeft',true);await advance('x',1.75);},['KeyD','ShiftLeft'],(_,b)=>b.motion==='run');
      await record('前街 D 左侧支撑跑转走',async()=>{await key('ShiftLeft',false);await advance('x',1.4);},['KeyD'],(_,b)=>b.motion==='walk');
      await record('前街 D 转 A',async()=>{await key('KeyD',false);await key('KeyA',true);await advance('x',-1.3);},['KeyA'],(a,b)=>b.x<a.x-.35);
      await record('前街 松 A',async()=>{await key('KeyA',false);await idle();},[],(_,b)=>b.motion==='idle');
      await record('前街 W 起停',async()=>{await key('KeyW',true);await advance('z',-.65);await key('KeyW',false);await idle();},['KeyW'],(a,b)=>b.z<a.z-.2);
      await record('前街右 Shift S 起停',async()=>{await key('ShiftRight',true);await key('KeyS',true);await advance('z',1.15);await key('KeyS',false);await key('ShiftRight',false);await idle();},['KeyS','ShiftRight']);
      await page.screenshot({path:out+'/'+name+'-front.png'});
      assert.deepEqual(errors,[]);
      assert.equal((await state()).modelKey,'street-player-performances-martial.v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1');
      console.log(name,info.buildId,segments.map(s=>s.label).join(' / '));
    } finally {
      const video=page.video();
      await ctx.close();
      await video?.saveAs(out+'/'+name+'.webm');
      const generated=await video?.path();
      if(generated){const {unlink}=await import('node:fs/promises');await unlink(generated);}
    }
  }
} finally {await browser.close();}
