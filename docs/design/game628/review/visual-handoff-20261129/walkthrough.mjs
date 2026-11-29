import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const [origin, output] = process.argv.slice(2);
assert.ok(origin && output, 'Usage: node walkthrough.mjs <origin> <output-dir>');
const dir = pathToFileURL(resolve(output) + '/');
await mkdir(dir, {recursive:true});
const browser = await chromium.launch({channel:'chrome', args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
const page = await browser.newPage({viewport:{width:1680,height:945}, deviceScaleFactor:1});
page.setDefaultTimeout(25000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const views = {};
try {
  const response = await page.goto(origin);
  assert.ok(response?.ok());
  await page.getByRole('button',{name:'点击进入游戏'}).click();
  await page.locator('#confirm:enabled').click();
  await page.locator('#instructions').waitFor();
  await page.locator('#entry-curtain').waitFor({state:'hidden'});
  const street = page.frames().find(frame => frame.url().includes('reference-walk'));
  assert.ok(street);
  await street.locator('canvas').click({position:{x:30,y:65}});
  const move = async (key, axis, goal, direction) => {
    await page.keyboard.down(key);
    try {
      await street.waitForFunction(([axis, goal, direction]) =>
        (window.apolloPrototype.position()[axis]-goal)*direction>=0,[axis,goal,direction]);
    } finally {
      await page.keyboard.up(key);
    }
  };
  const capture = async (name, place) => {
    await street.waitForFunction(place => document.querySelector('#scene-stage').dataset.streetLocation===place,place);
    await page.waitForTimeout(550);
    await page.screenshot({path:new URL(name+'.png', dir).pathname});
    views[name] = await street.evaluate(() => ({
      camera:window.apolloPrototype.camera(), position:window.apolloPrototype.position(),
      place:document.querySelector('#scene-stage').dataset.streetLocation,
    }));
  };
  await capture('front-center','A 前街');
  await move('w','y',-6.5,-1);
  await capture('middle-passage','中走廊');
  await move('w','y',-14.6,-1);
  await capture('back-center','B 后街');
  await move('a','x',-8.5,-1);
  await capture('back-west','B 后街');
  await move('d','x',8.5,1);
  await capture('back-east','B 后街');
  await move('a','x',-1.6,-1);
  await move('s','y',2.55,1);
  await capture('front-return','A 前街');
  const scene = await page.request.get(origin+'/scenes/crowd-street.json');
  assert.ok(scene.ok());
  const bytes=await scene.body();
  assert.deepEqual(errors,[]);
  assert.deepEqual(await street.evaluate(()=>window.apolloPrototype.errors()),[]);
  await writeFile(new URL('evidence.json',dir),JSON.stringify({
    origin,build:response.headers()['x-game628-build'],sceneSha256:createHash('sha256').update(bytes).digest('hex'),
    street:street.url(),views,errors
  },null,2)+'\n');
} finally {
  await browser.close();
}
