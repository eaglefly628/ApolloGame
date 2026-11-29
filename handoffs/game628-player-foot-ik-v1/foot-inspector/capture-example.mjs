import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const soleEdge = process.argv.includes('--sole-edge');
const monotone = soleEdge || process.argv.includes('--monotone-landing');
const continuous = monotone || process.argv.includes('--continuous-landing');
const rightHeel = continuous || process.argv.includes('--right-heel-first');
const independent = rightHeel || process.argv.includes('--independent-feet');
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const port = soleEdge ? 20867 : monotone ? 20866 : continuous ? 20865 : rightHeel ? 19785 : independent ? 19728 : 18871;
  assert.ok((await page.goto(`http://127.0.0.1:${port}/`))?.ok());
  await page.getByRole('button', { name: '回到游戏' }).click();
  const play = page.frameLocator('#game');
  await play.getByRole('button', { name: '游客进入', exact: true }).click();
  await play.getByRole('button', { name: '确认角色', exact: true }).click();
  await play.getByText('正在进入梧桐街…', { exact: true }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '开始录制' }).click();
  await page.waitForFunction(() => window.game628FootInspector.getFrames().length > 3);
  await play.frameLocator('#preview').locator('canvas').first().click({ position: { x: 40, y: 40 } });
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => {
    const frames = window.game628FootInspector.getFrames().filter(frame => frame.info.clip === 'walk');
    return frames.length > 20 && frames.at(-1).info.player.x - frames[0].info.player.x >= 3.0;
  });
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => {
    const frames = window.game628FootInspector.getFrames();
    const stop = frames.findLastIndex(frame => frame.info.clip === 'walk');
    return stop >= 0 && frames.at(-1).info.time - frames[stop].info.time > 580;
  });
  await page.getByRole('button', { name: '停止并逐帧' }).click();
  const frames = await page.evaluate(() => window.game628FootInspector.getFrames());
  const summary = frames.filter(frame => frame.info.clip === 'walk');
  assert.ok(summary.length >= 25 && frames.some(frame => frame.info.clip === 'idle'));
  assert.ok(summary.every(({ info }) => info.collider.kind === 'circle' && info.collider.radius === .25 && !info.collider.vertical));
  assert.ok(summary.some(({ info }) => info.feet.flat().every(point => point.surfaceY !== null)));
  assert.ok(summary.every(({ image, info }) => image.startsWith('data:image/jpeg') && info.lines.length >= 70));
  if (independent) {
    assert.ok(summary.some(({ info }) => info.targets?.[0].contact === 'approach' && info.targets?.[1].contact === 'support'));
    assert.ok(summary.some(({ info }) => info.targets?.[0].contact === 'support' && info.targets?.[1].contact === 'support'));
  }
  if (rightHeel) {
    assert.ok(summary.some(({ info }) => info.targets?.[1].contact === 'heel-roll' &&
      info.feet[1][0].gap <= .0015 && info.feet[1][1].gap > .006));
  }
  const index = await page.getByRole('slider').getAttribute('value') ?? '0';
  await page.getByRole('button', { name: '下一帧' }).click();
  assert.notEqual(await page.getByRole('slider').inputValue(), index);
  const anchor = await page.getByRole('slider').inputValue();
  await page.getByRole('button', { name: '上一帧' }).click();
  assert.equal(+await page.getByRole('slider').inputValue(), +anchor - 1);
  await page.getByRole('checkbox', { name: '显示线框' }).uncheck();
  await page.getByRole('checkbox', { name: '显示线框' }).check();
  assert.deepEqual(errors, []);
  const filename = soleEdge ? 'sole-edge-example.json' : monotone ? 'monotone-landing-example.json' : continuous ? 'continuous-landing-example.json' :
    rightHeel ? 'right-heel-first-example.json' : independent ? 'independent-example-v2.json' : 'example.json';
  await writeFile(new URL(filename, import.meta.url), JSON.stringify(frames));
  console.log('Captured', frames.length, 'real rendered frames.', summary.length, 'walking frames.');
} finally {
  await browser.close();
}
