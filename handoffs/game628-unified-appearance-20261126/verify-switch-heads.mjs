import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const url = 'http://127.0.0.1:19074/';
const browser = await chromium.launch({channel:'chrome',args:[...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),'--enable-unsafe-swiftshader']});
const reports = [];
const failures = [];
const page = await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'});
page.on('response', response => { if(response.status() >= 400) failures.push([response.status(),new URL(response.url()).pathname]); });
await page.addInitScript(() => {
  window.avatarEvidence = [];
  window.addEventListener('game628:street-avatar', event => window.avatarEvidence.push(event.detail));
});
const editor = page.frameLocator('#preview');
const frame = () => page.frames().find(frame => frame.parentFrame() === page.mainFrame());
const label = name => page.getByRole('button',{name,exact:true});
const click = id => editor.locator(`#${id},#${id}-selected`).click();
const choose = async (field,id) => {
  const selected = editor.locator(`#${field}-${id}-selected`);
  const available = editor.locator(`#${field}-${id}-available`);
  await selected.or(available).waitFor();
  if (!await selected.isVisible()) await available.click();
  await selected.waitFor();
  assert.equal(await selected.getAttribute('aria-pressed'),'true');
};
async function enter() {
  await label('点击进入游戏').click();
  await editor.locator('#workbench-confirm:enabled').waitFor({timeout:45000});
  await page.locator('#entry[data-face-ready=true]').waitFor({timeout:45000});
}
async function confirmAndReturn(starter,shape,walk) {
  await editor.locator('#workbench-confirm').click();
  await page.locator('#entry[data-screen=street]').waitFor({timeout:45000});
  await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:45000});
  const street = frame();
  const observed = await street.evaluate(() => ({
    model:window.apolloPrototype.snapshot().player.Model3D.modelKey,
    appearance:window.avatarEvidence.at(-1),
    location:document.getElementById('scene-stage').dataset.streetLocation,
  }));
  assert.equal(observed.location,'A 前街');
  assert.equal(observed.model,observed.appearance.key);
  assert.ok(observed.appearance.meshes.includes('head'));
  assert.equal(observed.appearance.look.starter,starter);
  assert.equal(observed.appearance.look.headShape,shape);
  assert.equal(observed.model.split('.').at(-1),shape.toString(36));
  if (walk) {
    await page.keyboard.down('ArrowUp');
    try {await street.waitForFunction(() => window.apolloPrototype.position().y < -12.3,null,{timeout:45000});}
    finally {await page.keyboard.up('ArrowUp');}
    assert.equal(await street.locator('#scene-stage').getAttribute('data-street-location'),'B 后街');
    assert.equal(await street.evaluate(() => window.apolloPrototype.snapshot().player.Model3D.modelKey),observed.model);
    await page.keyboard.press('Escape');
    await label('继续游戏').click();
    await page.locator('#street-card').waitFor();
    assert.equal(await street.evaluate(() => window.apolloPrototype.snapshot().player.Model3D.modelKey),observed.model);
  }
  await page.screenshot({path:`evidence/street-${starter}-${shape}.png`});
  await label('菜单').click();
  await label('返回标题').click();
  await page.reload();
  await enter();
  await click('tab-body');
  await editor.locator(`#starter-${starter}-selected`).waitFor();
  await click('tab-head');
  await editor.locator(`#headShape-${shape}-selected`).waitFor();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('game628.appearance.v1')));
  assert.equal(saved.look.headShape,shape);
  assert.equal(saved.look.starter,starter);
  reports.push({model:observed.model,shape,starter,walkedBack:walk,restored:true,look:observed.appearance.look});
}
try {
  const entry = await page.goto(url+'?avatar-probe=1');
  const build = entry.headers()['x-game628-build'];
  assert.match(build,/^G628-SWITCH-12-FACE-/);
  await enter();
  await click('tab-body');
  await choose('starter',1);
  const defaults = await frame().evaluate(() => window.apolloPrototype.snapshot());
  assert.equal(defaults['draft-hair'].State.current,'32');
  assert.equal(defaults['draft-hairColor'].State.current,'3');
  assert.equal(defaults['draft-headShape'].State.current,'1');
  await confirmAndReturn(1,1,false);
  for (const starter of [0,1]) {
    await click('tab-body');
    await choose('starter',starter);
    await click('tab-head');
    for (let id=0;id<12;id++) {
      await choose('headShape',id);
      assert.equal(await frame().evaluate(() => window.apolloPrototype.snapshot()['draft-headShape'].State.current),String(id));
    }
    await confirmAndReturn(starter,11,true);
    for (const id of [8,9,10]) {
      await choose('headShape',id);
      await confirmAndReturn(starter,id,false);
    }
  }
  await page.setViewportSize({width:320,height:568});
  await choose('headShape',8);
  await editor.locator('#headShape-11-available').focus();
  await page.keyboard.press('Enter');
  await editor.locator('#headShape-11-selected').waitFor();
  const options = await editor.locator('#workbench-options').boundingBox();
  const confirm = await editor.locator('#workbench-confirm').boundingBox();
  const shapes = editor.locator('#head-catalog button');
  assert.equal(await shapes.count(),12);
  const boxes = await Promise.all((await shapes.all()).map(locator=>locator.boundingBox()));
  for (let i=0;i<boxes.length;i++) {
    const a=boxes[i];
    assert.ok(a && a.x >= 0 && a.x+a.width <= 320 && a.height>=44);
    for (const b of boxes.slice(i+1)) {
      assert.ok(Math.min(a.x+a.width,b.x+b.width)<=Math.max(a.x,b.x) ||
                Math.min(a.y+a.height,b.y+b.height)<=Math.max(a.y,b.y));
    }
  }
  assert.ok(options && confirm && confirm.y+confirm.height<=568);
  await page.screenshot({path:'evidence/editor-narrow.png'});
  assert.deepEqual(failures,[]);
  await writeFile('evidence/browser.json',JSON.stringify({url,build,reports,failures},null,2)+'\n');
  console.log(`${reports.length} confirmed looks with actual player meshes and restored saves`);
} finally {await browser.close();}
