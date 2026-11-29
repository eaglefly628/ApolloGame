import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const scope = process.argv[2] ?? 'all';
const origin = process.env.GAME628_AUDIO_URL ?? 'http://127.0.0.1:19064';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
const errors = [];
const page = await browser.newPage({viewport: {width: 1450, height: 860}, reducedMotion: 'reduce'});
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error' && !message.text().includes('404')) errors.push(message.text());
});
await page.addInitScript(() => {
  window.audioEvidence = {events: [], oscillators: 0, cuts: 0, media: [], contexts: []};
  window.addEventListener('game628:audio', event => window.audioEvidence.events.push(event.detail));
  const create = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () {
    window.audioEvidence.oscillators++;
    if (!window.audioEvidence.contexts.includes(this.state)) window.audioEvidence.contexts.push(this.state);
    const source = create.call(this);
    const stop = source.stop;
    source.stop = function (...args) {
      if (!args.length) window.audioEvidence.cuts++;
      return stop.apply(this, args);
    };
    return source;
  };
  const mediaPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    return mediaPlay.call(this).then(() => {
      window.audioEvidence.media.push({path: new URL(this.src).pathname, paused: this.paused, loop: this.loop, volume: this.volume});
    });
  };
});

const hit = (type, id) => page.waitForFunction(({type, id}) =>
  window.audioEvidence.events.some(event => event.type === type && event.id === id), {type, id});
const read = () => page.evaluate(() => window.audioEvidence);
const button = name => page.getByRole('button', {name, exact: true});
async function move(frame, key, target, shift = false) {
  if (shift) await page.keyboard.down('Shift');
  await page.keyboard.down(key);
  try {
    await frame.waitForFunction(target, null, {timeout: 42000});
  } finally {
    await page.keyboard.up(key);
    if (shift) await page.keyboard.up('Shift');
  }
}


async function alignX(frame, target) {
  for (let attempt = 0; attempt < 16; attempt++) {
    const x = await frame.evaluate(() => window.apolloPrototype.position().x);
    const delta = target - x;
    if (Math.abs(delta) < .21) return;
    await page.keyboard.press(delta < 0 ? 'ArrowLeft' : 'ArrowRight',
      {delay: Math.min(400, Math.max(45, Math.abs(delta) * 540))});
  }
  throw Error(`Could not align player to x=${target}`);
}

async function verifyStreet(build) {
  await button('点击进入游戏').waitFor();
  assert.deepEqual((await read()).events, []);
  await button('点击进入游戏').click();
  await hit('music', 'title');
  await hit('music', 'wardrobe');
  await page.locator('#confirm:enabled').waitFor({timeout: 45000});
  await page.frameLocator('#preview').locator('#nose-1').click();
  await hit('effect', 'avatar.step');
  await button('确认角色').click();
  await page.locator('#entry[data-screen="street"]').waitFor();
  await page.locator('#entry-curtain').waitFor({state: 'hidden', timeout: 45000});
  const street = page.frames().find(frame => frame.parentFrame() === page.mainFrame());
  assert.ok(street);
  await hit('music', 'street-day');
  const streetMix = (await read()).events.find(event => event.type === 'music' && event.id === 'street-day');
  assert.ok(streetMix.musicGain < .12 && streetMix.ambienceGain < .11, JSON.stringify(streetMix));
  await hit('effect', 'scene.arrive');
  await page.waitForFunction(() => window.audioEvidence.media.some(media =>
    media.path.endsWith('/front-day.flac') && !media.paused && media.loop && media.volume < .11));
  await move(street, 'ArrowLeft', () => window.apolloPrototype.position().x < -4.30, true);
  await hit('effect', 'movement.run-start');
  await hit('effect', 'footstep.stone.1');
  await move(street, 'ArrowUp', () => document.querySelector('#conversation-hint')?.textContent.includes('面包房店主'));
  await page.keyboard.press('KeyE');
  await street.getByText(/今天的第一炉面包刚出炉/).waitFor();
  await hit('voice', 'baker.hello');
  await hit('music', 'shop-bakery');
  assert.ok((await read()).contexts.includes('running'));
  const scheduled = (await read()).oscillators;
  await page.waitForTimeout(150);
  assert.equal((await read()).oscillators, scheduled);
  await page.keyboard.press('KeyE');
  await street.getByText('想聊些什么？', {exact: true}).waitFor();
  await hit('voice-stop', 'baker.hello');
  await hit('voice', 'baker.pick');
  const choice = street.getByRole('button', {name: '今天的街上怎么样？'});
  await choice.click();
  await hit('voice', 'baker.street');
  await page.keyboard.press('Escape');
  await hit('voice-stop', 'baker.street');
  assert.ok((await read()).cuts > 0);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', {name: '游戏菜单'}).waitFor();
  const musicBeforeSettings = (await read()).events.filter(event => event.type === 'music').length;
  await button('设置').click();
  const gain = page.getByRole('slider', {name: '总音量'});
  await gain.focus();
  await gain.press('Home');
  assert.equal(await gain.inputValue(), '0');
  const beforeSilence = (await read()).events.filter(event => event.type === 'effect').length;
  await button('试听音效').click();
  assert.equal((await read()).events.filter(event => event.type === 'effect').length, beforeSilence);
  await gain.press('End');
  assert.equal(await gain.inputValue(), '100');
  await button('试听音效').click();
  await hit('effect', 'ui.notification');
  await page.keyboard.press('Escape');
  await button('继续游戏').click();
  assert.equal((await read()).events.filter(event => event.type === 'music').length, musicBeforeSettings);
  await page.keyboard.press('Digit4');
  await hit('music', 'rain');
  const rainMix = (await read()).events.find(event => event.type === 'music' && event.id === 'rain');
  assert.ok(rainMix.musicGain <= .13 && rainMix.ambienceGain <= .10, JSON.stringify(rainMix));
  await page.waitForFunction(() => window.audioEvidence.media.some(media =>
    media.path.endsWith('/rain-street.flac') && !media.paused && media.loop && media.volume <= .10));
  await page.keyboard.press('Digit6');
  await hit('music', 'snow');
  await page.waitForFunction(() => window.audioEvidence.media.some(media =>
    media.path.endsWith('/snow-street.flac') && !media.paused && media.loop));
  if (scope === '--mix-only') {
    assert.deepEqual(errors, []);
    await writeFile(new URL('./mix-browser.json', import.meta.url),
      JSON.stringify({...build, street: await read()}, null, 2) + '\n');
    console.log(`${build.buildId}: quiet title-to-street mix, rain/snow, speech ducking, muting, and footsteps passed`);
    return;
  }
  await page.keyboard.press('Digit5');
  await move(street, 'ArrowDown', () => window.apolloPrototype.position().y > 2.55);
  await move(street, 'ArrowLeft', () => window.apolloPrototype.position().x < -8.03);
  await alignX(street, -8.25);
  await move(street, 'ArrowUp', () => document.querySelector('#conversation-hint')?.textContent.includes('杂货铺店主'));
  await street.getByRole('button', {name: '交谈', exact: true}).click();
  await hit('voice', 'grocer.greet');
  await page.keyboard.press('Escape');
  await move(street, 'ArrowDown', () => window.apolloPrototype.position().y > 2.55);
  await move(street, 'ArrowRight', () => window.apolloPrototype.position().x >= -2.05);
  await alignX(street, -1.64);
  const passage = await street.evaluate(() => window.apolloPrototype.position().x);
  assert.ok(passage > -2.05 && passage < -1.30, `Off-center corridor approach: ${passage}`);
  await move(street, 'ArrowUp', () => window.apolloPrototype.position().y < -12.3);
  await hit('music', 'back-street');
  await page.waitForFunction(() => window.audioEvidence.media.some(media =>
    media.path.endsWith('/back-day.flac') && !media.paused && media.loop));
  await move(street, 'ArrowDown', () => window.apolloPrototype.position().y > 2.55, true);
  await move(street, 'ArrowRight', () => window.apolloPrototype.position().x > 4.0);
  await alignX(street, 4.40);
  await move(street, 'ArrowUp', () => document.querySelector('#conversation-hint')?.textContent.includes('猫咖照料者'));
  await street.getByRole('button', {name: '交谈', exact: true}).click();
  await hit('voice', 'cafe.greet');
  await hit('music', 'cat-cafe');
  await page.keyboard.press('Escape');
  const streetEvidence = await read();
  assert.deepEqual(errors, []);
  await writeFile(new URL('./audio-browser.json', import.meta.url),
    JSON.stringify({...build, street: streetEvidence}, null, 2) + '\n');
  console.log(`${build.buildId}: quiet street mix, three shopkeepers, street movement, rain/snow, volume, and back street passed`);
  await button('菜单').click();
  await button('返回标题').click();
  return streetEvidence;
}

async function verifyRide() {
  await button('车道骑行').click();
  await page.waitForURL(url => url.hostname === 'localhost');
  await button('游客进入').click();
  await button('确认角色').click();
  const ride = page.frames().find(frame => frame.url().includes('/prototype'));
  assert.ok(ride);
  await ride.waitForFunction(() => window.apolloPrototype?.bicycle, null, {timeout: 35000});
  await ride.locator('canvas').first().click({position: {x: 40, y: 40}});
  const bikeAudio = id => ride.waitForFunction(id =>
    window.audioEvidence.events.some(event => event.type === 'effect' && event.id === id), id);
  await move(ride, 'KeyD', () => window.apolloPrototype.snapshot().player.Transform.x >= 7.99, true);
  await move(ride, 'KeyS', () => window.apolloPrototype.snapshot().player.Transform.y > 5.07);
  await page.keyboard.press('KeyE');
  await bikeAudio('bike.mount');
  const baseDistance = await ride.evaluate(() => window.apolloPrototype.bicycle().distance);
  await page.keyboard.down('KeyW');
  try {
    await ride.waitForFunction(distance => window.apolloPrototype.bicycle().distance > distance + 2, baseDistance);
    await bikeAudio('bike.pedal');
  } finally {
    await page.keyboard.up('KeyW');
  }
  await move(ride, 'KeyS', () => window.apolloPrototype.bicycle().speed < .002);
  await bikeAudio('bike.brake');
  await page.keyboard.press('KeyE');
  await bikeAudio('bike.dismount');
  const rideEvidence = await ride.evaluate(() => window.audioEvidence);
  const expectedVolume = scope === '--ride-only' ? 65 : 100;
  assert.ok(rideEvidence.events.some(event => event.id === 'bike.mount' && event.volume === expectedVolume));
  assert.deepEqual(errors, []);
  return rideEvidence;
}

try {
  const response = await page.goto(`${origin}/?audio-probe=1`);
  const build = await (await page.request.get(`${origin}/build-info.json`)).json();
  assert.equal(response.headers()['x-game628-build'], build.buildId);
  const street = scope === '--ride-only' ? undefined : await verifyStreet(build);
  if (scope !== '--mix-only') {
    const ride = await verifyRide();
    const file = scope === '--ride-only' ? 'ride-browser.json' : 'audio-browser.json';
    await writeFile(new URL(file, import.meta.url), JSON.stringify({...build, street, ride}, null, 2) + '\n');
    console.log(`${build.buildId}: mounted, pedaling, braking, and dismount sounds passed`);
  }
} catch (error) {
  console.error(JSON.stringify({errors, audio: await read().catch(() => null), frames: await Promise.all(page.frames().map(async frame => ({
    url: frame.url(), state: await frame.evaluate(() => ({position: window.apolloPrototype?.position(),
      text: document.body.innerText.slice(-650)})).catch(() => null),
  })))}, null, 2).slice(-6500));
  throw error;
} finally {
  await browser.close();
}
