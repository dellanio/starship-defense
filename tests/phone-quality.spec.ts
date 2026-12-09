import { expect, test } from '@playwright/test';

// Phones are fill-rate bound: past 1.25 device pixels per CSS pixel the extra sharpness costs a quarter of the GPU frame
// for detail a phone screen barely shows. Desktop keeps its cap.
test('phones draw at 1.25x at most; desktop keeps its sharpness', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  const { dpr, quality, device } = await page.evaluate(() => ({
    dpr: window.__THREE_GAME_DIAGNOSTICS__!.canvas.dpr,
    quality: window.__THREE_GAME_DIAGNOSTICS__!.quality,
    device: window.devicePixelRatio,
  }));
  if (quality === 'low') {
    expect(isMobile).toBe(true);
    expect(dpr).toBeLessThanOrEqual(1.25);
  } else {
    expect(dpr).toBeCloseTo(Math.min(device, 1.75), 5);
  }
});
