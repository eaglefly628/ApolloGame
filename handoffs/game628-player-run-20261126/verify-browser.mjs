import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const url = 'http://127.0.0.1:20868';
  assert.ok((await page.request.get(url + '/')).ok());
  assert.ok((await page.goto(url + '/inspect')).ok());
  const enter = page.getByRole('button', { name: '回到游戏' });
  if (await enter.isVisible() && await enter.isEnabled()) await enter.click();
  const play = page.frameLocator('#game');
  await play.getByRole('button', { name: '游客进入', exact: true }).click();
  await play.getByRole('button', { name: '确认角色', exact: true }).click();
  const preview = play.frameLocator('#preview');
  const canvas = preview.locator('canvas').first();
  await canvas.waitFor();
  const frame = page.frames().find(frame => frame.url().includes('/prototype'));
  assert.ok(frame);
  await frame.waitForFunction(() => window.apolloPrototype);
  await canvas.click({position: {x: 40, y: 40}});
  const player = () => frame.evaluate(() => {
    const { player } = window.apolloPrototype.snapshot();
    return { x: player.Transform.x, y: player.Transform.y, clip: player.AnimState3D.clip,
      rate: player.AnimState3D.speed, moveSpeed: player.Controllable.speed };
  });
  const waitClip = async (clip, tickSpeed, distance = 0) => {
    const start = await player();
    await frame.waitForFunction(({ clip, tickSpeed, x, distance }) => {
      const { player } = window.apolloPrototype.snapshot();
      return player.AnimState3D.clip === clip && player.Controllable.speed === tickSpeed &&
        Math.abs(player.Transform.x - x) >= distance;
    }, { clip, tickSpeed, x: start.x, distance });
    return player();
  };

  await page.keyboard.down('ShiftLeft');
  const shiftOnly = await waitClip('idle', .02);
  await page.keyboard.up('ShiftLeft');
  await page.getByRole('button', { name: '开始录制' }).click();
  await canvas.click({position: {x: 40, y: 40}});
  await page.keyboard.down('KeyD');
  const walking = await waitClip('walk', .02, .7);
  await page.keyboard.down('ShiftLeft');
  const running = await waitClip('run', .04, 2.6);
  await page.keyboard.up('ShiftLeft');
  const walkAgain = await waitClip('walk', .02, .55);
  await page.keyboard.down('ShiftRight');
  const rightShift = await waitClip('run', .04, .7);
  await page.keyboard.up('KeyD');
  const stop = await waitClip('idle', .02);
  await page.keyboard.up('ShiftRight');
  await page.waitForFunction(() => {
    const rows = window.game628FootInspector.getFrames();
    const lastRun = rows.findLastIndex(row => row.info.clip === 'run');
    return lastRun >= 0 && rows.at(-1).info.time - rows[lastRun].info.time > 400;
  });
  await page.getByRole('button', { name: '停止并逐帧' }).click();
  const frames = await page.evaluate(() => window.game628FootInspector.getFrames());
  const renderedRuns = frames.filter(row => row.info.clip === 'run');
  assert.ok(renderedRuns.length >= 20);
  assert.ok(renderedRuns.some(row => row.info.feet.every(foot => foot.every(point => point.gap > .02))));
  const lowestRunSoleMm = Math.min(...renderedRuns.flatMap(row => row.info.feet.flatMap(foot =>
    foot.filter(point => point.gap !== null).map(point => point.gap * 1000))));
  assert.ok(lowestRunSoleMm >= -1.5, `Running shoes penetrated ${-lowestRunSoleMm} mm`);
  const speedByClip = {};
  for (const name of ['walk', 'run']) {
    const values = frames.flatMap(({ info }, i) => {
      const previous = frames[i - 1]?.info;
      if (info.clip !== name || previous?.clip !== name) return [];
      const dt = (info.time - previous.time) / 1000;
      const dx = info.player.x - previous.player.x;
      return dt > 0 && dx > 0 ? [dx / dt] : [];
    }).sort((a, b) => a - b);
    speedByClip[name] = values[Math.floor(values.length / 2)];
  }
  assert.ok(speedByClip.run > speedByClip.walk * 1.5, JSON.stringify(speedByClip));
  assert.deepEqual(errors, []);
  assert.deepEqual(await frame.evaluate(() => window.apolloPrototype.errors()), []);
  const report = {shiftOnly, walking, running, walkAgain, rightShift, stop, speedByClip, frames: frames.length,
    runningFrames: renderedRuns.length, firstRunFrame: frames.findIndex(row => row.info.clip === 'run') + 1,
    lowestRunSoleMm};
  await writeFile(new URL('run-frames.json', import.meta.url), JSON.stringify(frames));
  await writeFile(new URL('browser-verification.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
  console.log(report);
} finally {
  await browser.close();
}
