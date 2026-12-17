import { expect, it } from 'vitest';
import { daylight, regimes, wrapMinutes } from './weather-cycle.js';

it('wraps the clock at midnight and fades through both twilight horizons', () => {
  expect(wrapMinutes(1440+60)).toBe(60);
  expect(wrapMinutes(-1)).toBe(1439);
  expect(daylight(0,0)).toEqual(daylight(1440,0));
  const noon=daylight(720,0), midnight=daylight(0,0);
  expect(noon.sun).toBe(1);
  expect(noon.stars).toBe(0);
  expect(midnight.sun).toBe(0);
  expect(midnight.moon).toBe(1);
  expect(midnight.stars).toBe(1);
  expect(daylight(1080,0).twilight).toBeCloseTo(1);
  expect(midnight.direct).toBeLessThan(noon.direct);
});

it('composes cloud cover with sunlight, night sky visibility and rain presets', () => {
  expect(regimes.storm.rain).toBeGreaterThan(regimes.shower.rain);
  expect(regimes.typhoon.wind).toBeGreaterThan(regimes.storm.wind);
  expect(daylight(720,regimes.storm.cloud).direct).toBeLessThan(daylight(720,0).direct);
  expect(daylight(0,regimes.storm.cloud).stars).toBeLessThan(daylight(0,0).stars);
});
