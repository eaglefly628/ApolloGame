import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const evidence = new URL('./evidence/', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('./appearance-catalog.json', import.meta.url), 'utf8'));
const url = 'http://127.0.0.1:18854/appearance-preview/?scene=avatar-studio';
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({viewport: {width: 1180, height: 840}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const screenshot = async name => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: fileURLToPath(new URL(`face-library-${name}.jpg`, evidence)), quality: 93 });
  };
  await page.goto(url);
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  const picks = {};
  const examples = { eyes: 42, brows: 14, nose: 8, mouth: 7 };
  for (const [part, pages] of Object.entries(catalog.facePages)) {
    await page.locator(`#face-picker-${part}, #face-picker-${part}-selected`).click();
    assert.ok(await page.locator(`#${part}-prev-limit`).isDisabled());
    const seen = [];
    for (const index of pages.keys()) {
      await page.locator(`#${part}-page-label-${index}`).waitFor();
      for (let i = index * 6; i < index * 6 + 6; i++) {
        const option = page.locator(`#${part}-${i}-available, #${part}-${i}-selected`);
        seen.push((await option.innerText()).replace(/^✓ /, ''));
        await option.click();
        picks[part] = String(i);
        await page.waitForFunction(picks => Object.entries(picks).every(([key,value]) =>
          window.apolloPrototype.snapshot()[`draft-${key}`].State.current === value), picks);
        assert.equal(await page.evaluate(() => window.apolloPrototype.stats().models), 1);
        if (i === examples[part]) await screenshot(part);
      }
      if (index < pages.length - 1) await page.locator(`#${part}-next`).click();
    }
    assert.deepEqual(seen, catalog.fields[part].options);
    assert.ok(await page.locator(`#${part}-next-limit`).isDisabled());
  }
  await page.locator('#avatar-apply').click();
  await page.locator('#applied-status').waitFor();
  await page.reload();
  await page.waitForFunction(() => window.apolloPrototype?.stats().models === 1);
  for (const [key,value] of Object.entries(picks)) {
    await page.locator(`#face-picker-${key}, #face-picker-${key}-selected`).click();
    await page.locator(`#${key}-${value}-selected`).waitFor();
  }
  assert.deepEqual(errors, []);
  console.log('Checked 108 independent choices in Chrome and reopened the combined look.');
} finally {
  await browser.close();
}
