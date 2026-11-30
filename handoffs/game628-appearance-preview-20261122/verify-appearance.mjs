import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const evidence = new URL('./evidence/', import.meta.url);
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const url = 'http://127.0.0.1:18854/appearance-preview/?scene=avatar-studio';
const screenshot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(`${name}.jpg`, evidence)), quality: 93 });
const ready = page => page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
try {
  const page = await browser.newPage({viewport: {width: 1180, height: 840}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(url);
  await ready(page);
  const click = (stem, suffix = 'available') => page.locator(`#${stem}-${suffix}`).click();
  await screenshot(page, 'male-starter');
  await click('starter-1');
  await page.locator('#eyes-2-selected').waitFor();
  await ready(page);
  await screenshot(page, 'female-starter');
  await page.locator('#tab-hair').click();
  await page.locator('#hair-3-selected').waitFor();
  await click('hairColor-4');
  await click('hair-1');
  await page.locator('#hairColor-4-selected').waitFor();
  await page.locator('#tab-colors').click();
  await click('skin-2');
  await click('iris-2');
  await click('outfit-1');
  await page.locator('#tab-extras').click();
  await click('glasses-1');
  await page.locator('#extras-picker-facialHair').click();
  await click('moustache-1');
  await click('beard-1');
  await page.locator('#beard-1-selected').waitFor();
  await screenshot(page, 'custom-look');
  await page.locator('#tab-body').click();
  await click('build-2');
  await page.locator('#avatar-apply').click();
  await page.locator('#applied-status').waitFor();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('game628.appearance.v1') ?? 'null');
    return saved?.body === '0210' && saved.look.hairColor === 4 && saved.look.beard === 1;
  });
  await page.reload();
  await ready(page);
  await page.locator('#starter-1-selected').waitFor();
  await page.locator('#tab-hair').click();
  await page.locator('#hair-1-selected').waitFor();
  await page.locator('#hairColor-4-selected').waitFor();
  await page.locator('#tab-extras').click();
  await page.locator('#glasses-1-selected').waitFor();
  await page.locator('#extras-picker-facialHair').click();
  await page.locator('#beard-1-selected').waitFor();
  await page.locator('#tab-body').click();
  await page.locator('#build-2-selected').waitFor();
  await page.locator('#open-cape').click();
  await page.locator('#cape-enter').click();
  await page.locator('#cape-dressed').waitFor();
  assert.deepEqual(errors, []);

  const switching = await browser.newPage({viewport: {width: 1180, height: 840}});
  let slow = false;
  await switching.route('**/shared-body.bin', async route => {
    if (slow) await new Promise(resolve => setTimeout(resolve, 300));
    await route.continue();
  });
  await switching.goto(url);
  await ready(switching);
  await switching.locator('#tab-body').click();
  assert.equal(await switching.locator('#starter-0-selected').innerText(), '✓ 男性');
  await switching.evaluate(() => {
    const probe = { frames: 0, blank: 0, stop: false };
    window.avatarFrameProbe = probe;
    const sample = () => {
      if (probe.stop) return;
      probe.frames++;
      if (window.apolloPrototype.stats().models !== 1) probe.blank++;
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  slow = true;
  await switching.locator('#build-0-available').focus();
  await switching.keyboard.press('Enter');
  await switching.locator('#build-0-selected').waitFor();
  assert.equal(await switching.locator('#build-0-selected').evaluate(el => el === document.activeElement), true);
  await switching.waitForFunction(() => window.apolloPrototype.shownAvatar() === 'avatar-0000');
  await screenshot(switching, 'male-slim');
  await switching.locator('#hand-1-available').click();
  await switching.waitForFunction(() => window.apolloPrototype.shownAvatar() === 'avatar-0001');
  await switching.locator('#build-2-available').click();
  await switching.waitForFunction(() => window.apolloPrototype.shownAvatar() === 'avatar-0201');
  await switching.locator('#starter-1-available').click();
  await switching.waitForFunction(() => window.apolloPrototype.shownAvatar() === 'avatar-0211');
  for (const index of [0, 1, 2, 0, 2, 1, 0]) {
    await switching.locator(`#build-${index}-available`).click();
    await switching.waitForFunction(index => window.apolloPrototype.shownAvatar() === `avatar-0${index}11`, index);
  }
  await screenshot(switching, 'female-slim');
  const frames = await switching.evaluate(() => {
    window.avatarFrameProbe.stop = true;
    return window.avatarFrameProbe;
  });
  assert.ok(frames.frames > 15);
  assert.equal(frames.blank, 0);
  console.log('Continuous avatar during cold loading and repeated body switches:', frames);

  const broken = await browser.newPage();
  await broken.route('**/avatar-0000.gltf', route => route.fulfill({ body: '{broken gltf', contentType: 'model/gltf+json' }));
  await broken.goto(url);
  await ready(broken);
  await broken.locator('#tab-body').click();
  await broken.locator('#build-0-available').click();
  await broken.locator('#avatar-load-failed').waitFor();
  assert.equal(await broken.evaluate(() => window.apolloPrototype.shownAvatar()), 'avatar-0100');
  assert.equal(await broken.evaluate(() => window.apolloPrototype.stats().models), 1);
  await broken.locator('#build-2-available').click();
  await broken.waitForFunction(() => window.apolloPrototype.shownAvatar() === 'avatar-0200');

  const mobile = await browser.newPage({viewport: {width: 320, height: 568}, hasTouch: true});
  await mobile.goto(url);
  await ready(mobile);
  for (const panel of ['hair', 'head', 'colors', 'extras', 'body', 'face']) {
    await mobile.locator(`#tab-${panel}`).click();
    const rect = await mobile.locator(`#footer button`).evaluateAll(buttons => buttons.map(button => {
      const r = button.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    }));
    for (const {x, y, right, bottom, w, h} of rect) {
      assert.ok(x >= 0 && y >= 0 && right <= 321 && bottom <= 569 && w >= 36 && h >= 44, JSON.stringify({panel,x,y,right,bottom,w,h}));
    }
  }
  await screenshot(mobile, 'mobile-face');
  console.log('Applied combined appearance, reopened it, tried fitted cape, and checked all six narrow panels.');
} finally {
  await browser.close();
}
