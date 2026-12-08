import type { Page } from '@playwright/test';
import { PNG } from 'pngjs';

/**
 * How well the bugs stand off the ground (plan 2026-12-08-cenarios-4-10, Task 4): takes a capture and, for up to n bugs on screen, compares the
 * luminance at the bug with a ring of 6-10 px around it. Returns the median and the 10th percentile of |difference|, in 0-255.
 * The game should be frozen (setPausedForScreenshot) so the capture and the positions match.
 */
export async function readability(page: Page, n = 80): Promise<{ median: number; worst10: number; samples: number }> {
  const points = await page.evaluate((count) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as { enemyScreens(n: number): { x: number; y: number }[] }).enemyScreens(count), n);
  const view = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
  const png = PNG.sync.read(await page.screenshot());
  const scale = png.width / view.w;
  const lum = (x: number, y: number) => {
    const px = Math.round(x * scale), py = Math.round(y * scale);
    if (px < 0 || py < 0 || px >= png.width || py >= png.height) return NaN;
    const i = (py * png.width + px) * 4;
    return 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
  };
  const diffs: number[] = [];
  for (const p of points) {
    // Skip the top bar and the bottom tray: what lies under the HUD is not the ground.
    if (p.x < 12 || p.x > view.w - 12 || p.y < 80 || p.y > view.h * 0.78) continue;
    let body = 0, bodyN = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const l = lum(p.x + dx, p.y + dy); if (!Number.isNaN(l)) { body += l; bodyN++; } }
    let ring = 0, ringN = 0;
    for (let a = 0; a < 16; a++) for (const r of [6, 8, 10]) {
      const l = lum(p.x + Math.cos(a * Math.PI / 8) * r, p.y + Math.sin(a * Math.PI / 8) * r);
      if (!Number.isNaN(l)) { ring += l; ringN++; }
    }
    if (bodyN && ringN) diffs.push(Math.abs(body / bodyN - ring / ringN));
  }
  diffs.sort((a, b) => a - b);
  const at = (q: number) => diffs.length ? diffs[Math.min(diffs.length - 1, Math.floor(q * diffs.length))] : 0;
  return { median: at(0.5), worst10: at(0.1), samples: diffs.length };
}
