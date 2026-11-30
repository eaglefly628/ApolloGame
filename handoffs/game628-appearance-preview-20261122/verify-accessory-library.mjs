import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const root = new URL('./', import.meta.url);
const evidence = new URL('./evidence/', root);
const catalog = JSON.parse(await readFile(new URL('./appearance-catalog.json', root), 'utf8'));
const url = 'http://127.0.0.1:18854/appearance-preview/?scene=avatar-studio';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1180,height:840}});
  const errors=[];
  page.on('pageerror', error => errors.push(error.message));
  const click = id => page.locator('#'+id).click();
  const select = (key,index) => page.locator(`#${key}-${index}-available, #${key}-${index}-selected`).click();
  const check = async (key,index) => await page.locator(`#${key}-${index}-selected`).waitFor();
  const shot = async name => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({path:fileURLToPath(new URL(`accessory-library-${name}.jpg`, evidence)),quality:93});
  };
  await page.goto(url);
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  await click('face-picker-brows');
  for (let i=0;i<24;i++) {
    if (i&&i%6===0) await click('brows-next');
    await select('brows',i);
    await check('brows',i);
    if ([2,8,13,18,23].includes(i)) await shot(`brows-${i}`);
  }
  await select('brows',22);
  await click('tab-extras');
  for (let i=0;i<9;i++) {
    if (i===6) await click('glasses-next');
    await select('glasses',i);
    await check('glasses',i);
  }
  await click('extras-picker-facialHair');
  for (const part of ['moustache','beard']) {
    for (const index of catalog.fields[part].options.keys()) {
      await select(part,index);
      await check(part,index);
    }
  }
  await shot('goggles-and-beard');
  await click('extras-picker-glasses');
  await select('glasses',6);
  await check('glasses',6);
  await click('extras-picker-facialHair');
  await check('beard',3);
  await check('moustache',3);
  await select('moustache',2);
  await select('beard',0);
  await shot('hex-and-curled');
  await click('avatar-apply');
  await page.locator('#applied-status').waitFor();
  await page.waitForFunction(() => {
    const look=JSON.parse(localStorage.getItem('game628.appearance.v1')).look;
    return look.glasses===6&&look.moustache===2&&look.beard===0&&look.brows===22;
  });
  await page.reload();
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  await click('tab-extras');
  await check('glasses',6);
  await click('extras-picker-facialHair');
  await check('moustache',2);
  await check('beard',0);
  assert.deepEqual(errors,[]);
  console.log('All 24 eyebrow choices and 17 accessory choices exercised. A mixed look reopened with only chin hair removed.');
} finally {await browser.close();}
