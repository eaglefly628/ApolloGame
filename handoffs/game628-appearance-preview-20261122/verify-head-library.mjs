import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const evidence = new URL('./evidence/', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('./appearance-catalog.json', import.meta.url), 'utf8'));
const url = 'http://127.0.0.1:18854/appearance-preview/?scene=avatar-studio';
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: {width: 1180, height: 840} });
  const errors = [];
  const shots = new Map([[4, 'flat'], [39, 'cloud'], [45, 'pigtails'], [50, 'buns'], [55, 'braids'], [66, 'bald']]);
  const screenshot = async name => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: fileURLToPath(new URL(`head-library-${name}.jpg`, evidence)), quality: 93 });
  };
  page.on('pageerror', error => errors.push(error.message));

  // An earlier browser save lacks headShape. It should retain its body, hair and colors.
  const oldLook = Object.fromEntries(Object.keys(catalog.fields).filter(key => key !== 'headShape').map(key => [key, 0]));
  await page.addInitScript(oldLook => {
    if (!localStorage.getItem('game628.appearance.v1')) {
      localStorage.setItem('game628.appearance.v1', JSON.stringify({body:'0110', look:{...oldLook, hairColor:1}}));
    }
  }, oldLook);
  await page.goto(url);
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  await page.locator('#tab-hair').click();
  await page.locator('#hairColor-1-selected').waitFor();
  assert.equal(await page.locator('#hair-prev-limit').isDisabled(), true);
  const hairSeen = [];
  for (const [index, title] of catalog.hairPages.entries()) {
    const first = index * 6;
    const label = page.locator(`#hair-page-label-${index}`);
    assert.equal(await label.innerText(), `${title} · ${index + 1}/12`);
    for (let option = first; option < first + 6; option++) {
      const button = page.locator(`#hair-${option}-available, #hair-${option}-selected`);
      hairSeen.push((await button.innerText()).replace(/^✓ /, ''));
      if (await page.locator(`#hair-${option}-available`).count()) await button.click();
      await page.waitForFunction(option => window.apolloPrototype.snapshot()['draft-hair'].State.current === String(option), option);
      assert.equal(await page.evaluate(() => window.apolloPrototype.stats().models), 1);
      if (shots.has(option)) await screenshot(shots.get(option));
    }
    if (index < catalog.hairPages.length - 1) await page.locator('#hair-next').click();
  }
  assert.deepEqual(hairSeen, catalog.fields.hair.options);
  assert.equal(new Set(hairSeen).size, 72);
  assert.equal(await page.locator('#hair-next-limit').isDisabled(), true);

  await page.locator('#hair-66-available').click();
  await page.locator('#tab-head').click();
  for (const index of catalog.fields.headShape.options.keys()) {
    const button = page.locator(`#headShape-${index}-available, #headShape-${index}-selected`);
    if (await page.locator(`#headShape-${index}-available`).count()) await button.click();
    await page.waitForFunction(index => window.apolloPrototype.snapshot()['draft-headShape'].State.current === String(index), index);
    if ([0, 2, 4, 7].includes(index)) await screenshot(`outline-${index}`);
  }
  await page.locator('#avatar-apply').click();
  await page.locator('#applied-status').waitFor();
  await page.waitForFunction(() => {
    const stored = JSON.parse(localStorage.getItem('game628.appearance.v1'));
    return stored.look.hair === 66 && stored.look.headShape === 7 && stored.look.hairColor === 1;
  });
  await page.reload();
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  await page.locator('#tab-hair').click();
  await page.locator('#hair-66-selected').waitFor();
  await page.locator('#tab-head').click();
  await page.locator('#headShape-7-selected').waitFor();
  assert.deepEqual(errors, []);
  console.log('All 72 hairstyles and eight head outlines exercised. Prior look migrated; latest head, hair, page and color reopened.');
} finally {
  await browser.close();
}
