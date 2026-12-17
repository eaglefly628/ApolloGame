import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
const page=await browser.newPage({viewport:{width:1280,height:720}});
page.setDefaultTimeout(15000);
page.on('pageerror',e=>console.log('ERROR',e.message));
page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,135))});
page.on('requestfailed',r=>console.log('failed',r.url().slice(-70)));
const role=(t,name)=>t.getByRole('button',{name,exact:true});
try{
 await page.goto('http://127.0.0.1:'+process.argv[2]+'/');
 await role(page,'点击进入游戏').click();
 const f=page.frameLocator('#preview');
 const click=name=>role(f,name).click();
 await click('继续');await click(process.argv[3]==='m'?'男性角色':'女性角色');
 const frame=page.frames().find(f=>f.url().includes('appearance-preview'));
 const state=()=>frame.evaluate(()=>{const a=window.apolloPrototype,w=a.snapshot();return [a.shownAvatar(),Object.fromEntries(Object.entries(w).filter(([k])=>k.startsWith('draft-')).map(([k,v])=>[k.slice(6),v.State?.current])),document.body.innerText.slice(0,110)]});
 const choose=async n=>{const options=f.locator('#look-answers button');await options.nth(n).click()};
 for(let n=0;n<8;n++){
   for(const b of [2,1,0])await choose((n>>b)&1);
   try{await f.locator('#look-hair-next:not(:disabled)').waitFor({timeout:2500})}catch{console.log('STUCK',n,await state());throw new Error('Preview timeout')}
   console.log('face',n,(await state())[0]);
   if(n!==7)for(let i=0;i<3;i++)await click('上一步');
   else {
    await click('接着选发型');await click('继续');
    for(let j=0;j<16;j++){
      for(const v of [j>>3,(j>>2)&1,j&3])await choose(v);
      try{await f.locator('#look-confirm:not(:disabled)').waitFor({timeout:2200})}catch{console.log('hair STUCK',j,await state());throw new Error('Preview timeout')}
      console.log('hair',j,(await state())[0]);
      if(j!==15)for(let i=0;i<3;i++)await click('上一步');
      else {
        await click('确认角色');
        await page.frameLocator('#preview').locator('#town-stage').waitFor({timeout:90000});
        await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:90000});
        const world=page.frames().find(f=>f.url().includes('/play.html'));
        console.log('home',await world.evaluate(()=>[window.townSlice().morning.place,window.townSlice().modelKey,JSON.parse(localStorage.getItem('game628.appearance.v1')).look.starter]));
      }
    }
   }
 }
}catch(e){process.exitCode=1;console.log(String(e).slice(-330));console.log(await page.frameLocator('#preview').locator('body').innerText())}finally{await browser.close()}
