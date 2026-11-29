import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1440,height:940}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:20872/');
  await page.getByRole('button',{name:'游客进入',exact:true}).click();
  await page.getByRole('button',{name:'确认角色',exact:true}).click();
  const frame = page.frames().find(frame=>frame.url().includes('/prototype'));
  assert.ok(frame);
  const wait = (predicate,arg) => frame.waitForFunction(predicate,arg,{timeout:25000});
  await wait(()=>window.apolloPrototype?.roadFrame()?.zoom);
  const read = () => frame.evaluate(()=>({
    bike:window.apolloPrototype.bicycle(), camera:window.apolloPrototype.roadFrame(),
    player:window.apolloPrototype.snapshot().player.Transform,
  }));
  const onFoot = await read();
  await frame.locator('canvas').first().click({position:{x:40,y:40}});
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyD');
  await wait(()=>window.apolloPrototype.snapshot().player.Transform.x >= 7.99);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.down('KeyS');
  await wait(()=>window.apolloPrototype.snapshot().player.Transform.y >= 4.16);
  await frame.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  const walkingAtCurb = await read();
  assert.ok(walkingAtCurb.player.y <= 4.171);
  await page.keyboard.press('KeyE');
  await wait(()=>window.apolloPrototype.bicycle().mounted);
  const mounted = await read();
  const verifyTurn = async () => {
    await page.keyboard.press('KeyQ');
    await wait(()=>window.apolloPrototype.bicycle().turnProgress > .1);
    await page.keyboard.press('KeyE');
    await wait(()=>window.apolloPrototype.bicycle().result === 'turned');
    const {bike} = await read();
    const start = bike.turnOrigin;
    const deviation = (bike.x-start.x)*Math.cos(start.heading)-(bike.y-start.y)*Math.sin(start.heading);
    assert.ok(bike.mounted && Math.abs(deviation) < .002, JSON.stringify({start,bike,deviation}));
    assert.ok(Math.abs(Math.cos(bike.heading-start.heading)+1) < .00001);
    return {...bike,deviation};
  };
  const curbTurn = await verifyTurn();
  assert.ok(curbTurn.distance - mounted.bike.distance > 4);
  await page.keyboard.press('KeyE');
  await wait(()=>!window.apolloPrototype.bicycle().mounted);
  const backOnSidewalk = await read();
  assert.ok(backOnSidewalk.player.y <= 4.171);
  await page.keyboard.press('KeyE');
  await wait(()=>window.apolloPrototype.bicycle().mounted);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyS');
  await wait(()=>window.apolloPrototype.bicycle().y > 6.55);
  await page.keyboard.up('KeyS');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyE');
  await wait(()=>window.apolloPrototype.bicycle().result === 'park-at-curb');
  const parkingDenied = await read();
  assert.ok(parkingDenied.bike.mounted);
  const angledTurn = await verifyTurn();
  assert.ok(Math.abs(Math.cos(angledTurn.turnOrigin.heading)) > .15);
  await page.keyboard.down('KeyA');
  await page.keyboard.down('KeyW');
  await wait(({distance,y}) => {
    const bike = window.apolloPrototype.bicycle();
    return bike.distance > distance+.35 && bike.y < y-.4 && bike.speed < .002;
  },angledTurn);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyA');
  const ridingAtCurb = await read();
  assert.ok(ridingAtCurb.bike.mounted &&
    Math.min(ridingAtCurb.bike.y-.39,
      ridingAtCurb.bike.y+.62*Math.cos(ridingAtCurb.bike.heading)-.24,
      ridingAtCurb.bike.y-.59*Math.cos(ridingAtCurb.bike.heading)-.24) >= 4.869);
  assert.deepEqual(errors,[]);
  const result={onFoot,walkingAtCurb,mounted,curbTurn,backOnSidewalk,parkingDenied,angledTurn,ridingAtCurb};
  await writeFile(new URL('browser-verification.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
  console.log({walkingZ:walkingAtCurb.player.y,curbDeviation:curbTurn.deviation,angledDeviation:angledTurn.deviation,
    angledHeading:angledTurn.turnOrigin.heading,parkingDenied:parkingDenied.bike.y});
} finally {
  await browser.close();
}
