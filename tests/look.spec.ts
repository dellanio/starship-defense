import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { LOOKS, type RGB } from '../src/render/looks.ts';

test.describe('looks', () => {
  test('aurora reproduces the constants it replaces', ({}, info) => {
    test.skip(info.project.name !== 'desktop-chrome', 'data check');
    const a = LOOKS.aurora;
    // The numbers the night desert hard-coded in the sky shader, the fog and the light rig.
    expect(a.sky.horizon).toEqual([0.062, 0.031, 0.022]);
    expect(a.sky.low).toEqual([0.012, 0.012, 0.03]);
    expect(a.sky.zenith).toEqual([0.003, 0.005, 0.017]);
    expect(a.sky.band).toEqual([0.05, 0.022, 0.012]);
    expect(a.sky.far).toEqual([0.03, 0.014, 0.013]);
    expect(a.sky.stars).toBe(1);
    expect(a.sky.sun).toBeNull();
    expect(a.sky.moons).toEqual([
      { dir: [-0.42, 0.17, -0.89], size: 0.055, tone: [0.62, 0.64, 0.7] },
      { dir: [0.16, 0.25, -0.95], size: 0.024, tone: [0.58, 0.4, 0.3] },
    ]);
    expect(a.fog).toEqual({ color: [0.062, 0.031, 0.022], nearScale: 1.2 });
    expect(a.exposure).toBe(1.22);
    expect(a.lights.hemiSky).toBe(0x9aa8d8);
    expect(a.lights.hemiGround).toBe(0x8a5a36);
    expect(a.lights.hemi).toEqual([1.15, 1.9]);
    expect(a.lights.key).toEqual({ color: 0xffd2a4, intensity: [3, 3.7], pos: [-8, 11, 7] });
    expect(a.lights.rim).toEqual({ color: 0x7f9dff, intensity: 1.5, pos: [7, 5, -10] });
    expect(a.ground).toEqual({ sand: 0x7d4527, rust: 0x4a2316, pale: 0xb27a4c, trodden: 0x54362a });
    expect(a.rocks).toEqual({ tone: 0x6d4430, dark: 0x472c20 });
    expect(a.ambience).toEqual({ wind: 0, hum: 0 });
  });

  test('every look is complete and in range', ({}, info) => {
    test.skip(info.project.name !== 'desktop-chrome', 'data check');
    const unit = (c: RGB) => c.every((v) => v >= 0 && v <= 1);
    const hex = (n: number) => Number.isInteger(n) && n >= 0 && n <= 0xffffff;
    for (const [id, look] of Object.entries(LOOKS)) {
      expect(look.id, id).toBe(id);
      for (const c of [look.sky.horizon, look.sky.low, look.sky.zenith, look.sky.band, look.sky.far, look.fog.color]) expect(unit(c), id).toBe(true);
      if (look.sky.sun) { expect(unit(look.sky.sun.color), id).toBe(true); expect(look.sky.sun.size).toBeGreaterThan(0); }
      for (const m of look.sky.moons) { expect(unit(m.tone), id).toBe(true); expect(m.size).toBeGreaterThan(0); }
      expect(look.sky.stars).toBeGreaterThanOrEqual(0);
      expect(look.sky.stars).toBeLessThanOrEqual(1);
      expect(look.fog.nearScale).toBeGreaterThan(0);
      expect(look.exposure).toBeGreaterThan(0.3);
      for (const n of [look.lights.hemiSky, look.lights.hemiGround, look.lights.key.color, look.lights.rim.color, ...Object.values(look.ground), look.rocks.tone, look.rocks.dark]) expect(hex(n), id).toBe(true);
      for (const v of [...look.lights.hemi, ...look.lights.key.intensity, look.lights.rim.intensity]) expect(v, id).toBeGreaterThan(0);
      if (look.wet !== undefined) { expect(look.wet, id).toBeGreaterThanOrEqual(0); expect(look.wet, id).toBeLessThanOrEqual(1); }
      if (look.road) for (const c of [look.road.bed, look.road.bank]) { expect(Number.isInteger(c), id).toBe(true); expect(c, id).toBeGreaterThanOrEqual(0); expect(c, id).toBeLessThanOrEqual(0xffffff); }
      if (look.paved !== undefined) { expect(look.paved, id).toBeGreaterThanOrEqual(0); expect(look.paved, id).toBeLessThanOrEqual(1); }
      if (look.cells !== undefined) { expect(look.cells, id).toBeGreaterThanOrEqual(0); expect(look.cells, id).toBeLessThanOrEqual(1); }
      expect(look.ambience.wind).toBeGreaterThanOrEqual(0);
      expect(look.ambience.wind).toBeLessThanOrEqual(1);
      expect(look.ambience.hum).toBeGreaterThanOrEqual(0);
      expect(look.ambience.hum).toBeLessThanOrEqual(1);
    }
  });

  test('free play runs on the built-in aurora look', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.look)).toBe('aurora');
  });
});

test('the three legacy looks never change (free play and phases 1-3 keep them)', ({}, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'data check');
  const legacy = JSON.parse(readFileSync('tests/fixtures/looks-legacy.json', 'utf8'));
  expect(JSON.parse(JSON.stringify({ aurora: LOOKS.aurora, salt: LOOKS.salt, canyon: LOOKS.canyon }))).toEqual(legacy);
});
