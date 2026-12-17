import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const origin = new URL(process.env.G628_PERF_URL ?? 'http://127.0.0.1:21665/');
const build = await fetch(new URL('build-info.json', origin)).then(r => r.json());
assert.equal(build.buildId, process.env.G628_PERF_BUILD ?? 'G628-BAKERY-BREAKFAST-6d078c861e9a55b2');
const label = process.env.G628_PERF_LABEL ?? 'baseline';
const count = Number(process.env.G628_PERF_PAIRS ?? 2);
const startupOnly = process.env.G628_PERF_STARTUP_ONLY === '1';
const traceEnabled = process.env.G628_PERF_TRACE !== '0';
const output = new URL('evidence/' + label + '/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({channel:'chrome', args:process.platform==='darwin'?['--use-angle=metal']:[]});
const system = await browser.newBrowserCDPSession();
const hardware = await system.send('SystemInfo.getInfo');
await writeFile(new URL('environment.json',output), JSON.stringify({
  build:build.buildId, fingerprint:build.fingerprint, browser:browser.version(),
  viewport:[1440,810], dpr:1, headless:true, gpu:hardware.gpu.devices.map(({vendorString,deviceString})=>({vendorString,deviceString}))
},null,2)+'\n');

function instrument() {
  if (!/^https?:/.test(location.protocol)) return;
  const rows = { document: location.pathname, timeOrigin: performance.timeOrigin, raf: [], tasks: [], frames: [], marks: [] };
  globalThis.perfWitness = rows;
  performance.setResourceTimingBufferSize(1500);
  let previous;
  const tick = timestamp => {
    if (previous !== undefined) rows.raf.push([timestamp, timestamp-previous]);
    previous = timestamp;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries()) rows.tasks.push({at:entry.startTime,ms:entry.duration,
        name:entry.name,attribution:entry.attribution?.map(x=>x.containerSrc)});
    }).observe({type:'longtask',buffered:true});
  }
  if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries()) rows.frames.push({
        at:entry.startTime,ms:entry.duration, blocking:entry.blockingDuration,
        renderStart:entry.renderStart, scripts:entry.scripts?.map(s=>({src:s.sourceURL,fn:s.sourceFunctionName,
           ms:s.duration,layout:s.forcedStyleAndLayoutDuration,char:s.sourceCharPosition,invoker:s.invoker}))
      });
    }).observe({type:'long-animation-frame',buffered:true});
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('button, [role=button]');
    if (target) {
      const text=target.textContent.trim();
      rows.marks.push({at:performance.now(),text});
      performance.mark('g628-click:'+text.slice(0,45));
    }
  },{capture:true});
}

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
async function run(context,page,tag) {
  const cdp=await context.newCDPSession(page);
  const report={build:build.buildId,tag,ns:[],steps:[],frames:[],network:[],errors:[]};
  const network=new Map();
  const pageError=e=>report.errors.push({type:'pageerror',message:e.message});
  const badResponse=r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico')) report.errors.push({type:'http',message:r.status()+' '+r.url()});};
  page.on('pageerror',pageError);
  page.on('response',badResponse);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent',event=>{
    if (event.request.url.startsWith(origin.origin)) network.set(event.requestId,{url:new URL(event.request.url).pathname, t0:event.timestamp,kind:event.type});
  });
  cdp.on('Network.responseReceived',event=>{
    const row=network.get(event.requestId);
    if(row) Object.assign(row,{status:event.response.status,disk:event.response.fromDiskCache,timing:event.response.timing});
  });
  cdp.on('Network.requestServedFromCache',event=>{const row=network.get(event.requestId);if(row)row.cached=true;});
  cdp.on('Network.loadingFinished',event=>{
    const row=network.get(event.requestId);if(row)Object.assign(row,{bytes:event.encodedDataLength,ms:(event.timestamp-row.t0)*1000});
  });
  cdp.on('Network.loadingFailed',event=>{
    const row=network.get(event.requestId);if(row)row.failure=event.errorText;
  });
  const traceComplete=traceEnabled?new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve)):null;
  if(traceEnabled) await cdp.send('Tracing.start',{transferMode:'ReturnAsStream',streamCompression:'gzip',traceConfig:{
    includedCategories:['devtools.timeline','loading','blink.user_timing','disabled-by-default-devtools.timeline',
      'disabled-by-default-v8.cpu_profiler']
  }});
  let frame;
  async function mark(name,scope=page) {
    const row=await scope.evaluate(label=>{
      performance.mark('g628:'+label);
      const s=window.townSlice?.();
      return {name:label,time:performance.timeOrigin+performance.now(),
        place:s?.morning.place,clock:s?.clock,x:s?.x,z:s?.z,models:s?.stage.models};
    },name);
    report.steps.push(row);
    console.log(tag,name,row.clock??'',row.place??'');
    return row;
  }
  async function snapshot(scope) {
    const witness=await scope.evaluate(()=>{
      const w=window.perfWitness;
      return w?{...w,navigation:performance.getEntriesByType('navigation').map(x=>x.toJSON()),
        resources:performance.getEntriesByType('resource').map(x=>({name:x.name,kind:x.initiatorType,t0:x.startTime,
          ms:x.duration,transfer:x.transferSize,body:x.encodedBodySize,decoded:x.decodedBodySize}))}:null;
    });
    if(witness) report.frames.push(witness);
  }
  async function walk(axis,target,fast=false) {
    await frame.locator('#town-stage').focus();
    await frame.evaluate(({axis,target,fast})=>new Promise((resolve,reject)=>{
      const start=window.townSlice()[axis];
      if(Math.abs(start-target)<.025){resolve();return;}
      const sign=Math.sign(target-start);
      const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
      const key=(type,name=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:name,bubbles:true}));
      let last=start, progress=performance.now(), pulse=0;
      if(fast) key('keydown','ShiftLeft');
      function step(){
        const view=window.townSlice(),v=view[axis],now=performance.now();
        if(Math.abs(last-v)>.001){last=v;progress=now;}
        const reached=(v-target)*sign>=-.007;
        if(reached||now-progress>9000){
          key('keyup');if(fast)key('keyup','ShiftLeft');
          if(reached)resolve();else reject(Error('Blocked '+axis+' '+target+' at '+view.x+','+view.z));
          return;
        }
        if(now>=pulse){key('keydown');pulse=now+280;}
        requestAnimationFrame(step);
      }
      step();
    }),{axis,target,fast});
  }
  try {
    await page.goto(origin.href,{waitUntil:'domcontentloaded'});
    await button(page,'点击进入游戏').waitFor();
    await mark('title-ready');
    await mark('before-title-click');
    await button(page,'点击进入游戏').click();
    await page.locator('#entry[data-face-ready=true]').waitFor({timeout:90000});
    const editor=await (await page.waitForSelector('#preview')).contentFrame();
    await button(editor,'确认角色').waitFor();
    await mark('face-ready',editor);
    await snapshot(editor);
    await mark('before-face-confirm',editor);
    await button(editor,'确认角色').click();
    await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:100000});
    frame=await (await page.waitForSelector('#preview')).contentFrame();
    await frame.waitForFunction(()=>window.townSlice?.()?.morning.place==='home' &&
      window.townSlice().stage.models.includes('player'),null,{timeout:75000,polling:120});
    await mark('home-ready',frame);
    if(!startupOnly){
    await walk('x',49.02);
    await walk('z',-59.78);
    await button(frame,'出门去后街').waitFor();
    await mark('door-click',frame);
    await button(frame,'出门去后街').dispatchEvent('click');
    await frame.waitForFunction(()=>window.townSlice().morning.place==='street',null,{polling:60});
    await mark('rear-ready',frame);
    try {
      await walk('x',52.03);
    } catch(error) {
      if(!error.message.includes('Blocked x 52.03')) throw error;
      await mark('rear-detour',frame);
      await walk('z',-13.78);
      await walk('x',52.03);
    }
    if(await frame.evaluate(()=>window.townSlice().x>52.24)) await walk('x',52.14);
    await walk('z',-6.25,true);
    await mark('alley',frame);
    await walk('z',1.8,true);
    await walk('z',2.20);
    await walk('x',59.60,true);
    await walk('x',59.90);
    await mark('front-ready',frame);
    await walk('z',1.06);
    await frame.locator('#town-stage').focus();
    if(await frame.evaluate(()=>window.townSlice().clock<'07:00')){
      await mark('waiting-shop-hours',frame);
      await frame.waitForFunction(()=>window.townSlice().clock>='07:00',null,{timeout:130000,polling:160});
    }
    await mark('bakery-press',frame);
    const enter=button(frame,'进面包房');
    for(let attempt=0;attempt<10;attempt++){
      if(await frame.evaluate(()=>window.townSlice().morning.place==='bakery'))break;
      if(await enter.isVisible()) await enter.dispatchEvent('click',{timeout:1000}).catch(()=>{});
      else {
        if(attempt===3) {await walk('z',.84);await walk('x',59.98);}
        await frame.locator('#town-stage').focus();
        await page.keyboard.press('e');
      }
      await page.waitForTimeout(140);
    }
    await frame.waitForFunction(()=>window.townSlice().morning.place==='bakery' &&
      window.townSlice().stage.models.includes('player'),null,{polling:65,timeout:18000});
    await mark('bakery-ready',frame);
    await walk('z',-39.5);
    await mark('bakery-moved',frame);
    }
    assert.deepEqual(report.errors,[]);
    report.complete=true;
  } catch(error) {
    report.failure=error.stack;
    console.error(tag,error.message);
  } finally {
    if(frame)await snapshot(frame).catch(()=>{});
    await snapshot(page).catch(()=>{});
    report.network=[...network.values()];
    await writeFile(new URL(tag+'.json',output),JSON.stringify(report,null,2)+'\n');
    if(traceEnabled){
      try {
        await Promise.race([saveTrace(), new Promise((_,reject)=>{
          const clock=setTimeout(()=>reject(Error('Trace export exceeded 55 s')),55000);
          clock.unref();
        })]);
      } catch(error) {
        console.error(tag,error.message);
        report.traceFailure=error.message;
        await writeFile(new URL(tag+'.json',output),JSON.stringify(report,null,2)+'\n');
      }
    }
    await cdp.detach();
    page.off('pageerror',pageError);
    page.off('response',badResponse);
    if(report.complete) await page.screenshot({path:new URL(tag+'-bakery.png',output).pathname,timeout:10000}).catch(()=>{});
  }
  async function saveTrace(){
    await cdp.send('Tracing.end');
    const {stream}=await traceComplete;
    const chunks=[];
    for(;;){
      const chunk=await cdp.send('IO.read',{handle:stream,size:1<<23});
      chunks.push(Buffer.from(chunk.data,chunk.base64Encoded?'base64':'utf8'));
      if(chunk.eof)break;
    }
    await cdp.send('IO.close',{handle:stream});
    let raw=Buffer.concat(chunks);
    if(raw[0]!==31||raw[1]!==139) raw=gzipSync(raw);
    await writeFile(new URL(tag+'.trace.json.gz',output),raw);
  }
  return report.complete;
}

try {
  for(let i=1;i<=count;i++){
    const context=await browser.newContext({viewport:{width:1440,height:810},deviceScaleFactor:1});
    await context.addInitScript(instrument);
    const cold=await context.newPage();
    cold.setDefaultTimeout(45000);
    if(!await run(context,cold,'cold-'+i)) process.exitCode=1;
    await cold.close();
    const warm=await context.newPage();
    warm.setDefaultTimeout(45000);
    const storage=await context.newCDPSession(warm);
    await storage.send('Storage.clearDataForOrigin',{origin:origin.origin,storageTypes:'local_storage,indexeddb'});
    await storage.detach();
    if(!await run(context,warm,'warm-'+i)) process.exitCode=1;
    await context.close();
  }
}finally{await browser.close();}
