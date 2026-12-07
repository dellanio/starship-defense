import { readFileSync, existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { TOWERS, type TowerKind } from '../src/sim/config.ts';

/**
 * The build cards and the inspector show each tower's own picture (src/assets/icons/towers/<kind>.webp, cut from the reference art by
 * tools/make_tower_icons.py) in place of the line drawing. Files: one per tower kind in `TOWERS`, a 160 px WebP with alpha, kept light.
 * Cards: on the three viewports of the suite every tower card of a real dock (a lane row and the tabbed siege column) carries its loaded picture inside
 * the card, the price under it and the name whole above it, or, in the short landscape column where a row is too low for all three, no name at all.
 */
const ICONS = 'src/assets/icons/towers';
const KINDS = Object.keys(TOWERS) as TowerKind[];

/** Width, height and alpha flag of a WebP written with an alpha channel (a VP8X container). */
function webpInfo(buffer: Buffer): { width: number; height: number; alpha: boolean } {
  expect(buffer.toString('ascii', 0, 4), 'RIFF container').toBe('RIFF');
  expect(buffer.toString('ascii', 8, 12), 'WebP payload').toBe('WEBP');
  expect(buffer.toString('ascii', 12, 16), 'extended format (needed for alpha)').toBe('VP8X');
  return { alpha: (buffer[20] & 0x10) !== 0, width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
}

test.describe('the picture files', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'files are platform independent'));

  for (const kind of KINDS) {
    test(`${kind} has a 160 px WebP with transparency, light enough for a card`, () => {
      const path = `${ICONS}/${kind}.webp`;
      expect(existsSync(path), `${path} exists`).toBe(true);
      const file = readFileSync(path);
      const info = webpInfo(file);
      expect(info).toEqual({ width: 160, height: 160, alpha: true });
      expect(file.length, 'bytes').toBeLessThan(16 * 1024);
    });
  }
});

const DOCKS = [
  { mode: 'lane' as const, arsenal: ['pulse', 'cryo', 'flak', 'polymer', 'disc'] },
  // The whole Kit 1 catalog in the siege: division tabs, and the wall and the soldier share the column (the tightest rows, on a landscape phone).
  { mode: 'siege' as const, arsenal: ['pulse', 'cryo', 'flak', 'disc', 'polymer', 'nova', 'rail', 'mortar', 'optical', 'tesla', 'extractor'] },
];

for (const dock of DOCKS) {
  test(`every ${dock.mode} build card shows its tower picture whole, with the price under it and the name whole above it or given way`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?debug');
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
    await page.evaluate(([arsenal, mode]) => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__!;
      hooks.seed(7);
      hooks.startArsenal(arsenal as string[], mode as 'lane' | 'siege');
      hooks.hideDebugUi(true);
    }, [dock.arsenal, dock.mode] as const);
    await expect(page.locator('#dock .card[data-kind="pulse"]')).toBeVisible();
    const cards = await page.evaluate(async (towers) => {
      const rect = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const within = (a: ReturnType<typeof rect>, c: ReturnType<typeof rect>) => a.l >= c.l - 0.5 && a.r <= c.r + 0.5 && a.t >= c.t - 0.5 && a.b <= c.b + 0.5;
      const out: { kind: string; loaded: boolean; width: number; inside: boolean; priceBelow: boolean; name: 'whole' | 'gave way' | 'clipped' }[] = [];
      for (const card of document.querySelectorAll<HTMLElement>('#dock .card[data-kind]:not([hidden])')) {
        if (!towers.includes(card.dataset.kind!)) continue;
        const img = card.querySelector('img');
        if (!img) { out.push({ kind: card.dataset.kind!, loaded: false, width: 0, inside: false, priceBelow: false, name: 'clipped' }); continue; }
        await img.decode().catch(() => undefined);
        const c = rect(card), i = rect(img), plate = card.querySelector('b')!, n = rect(plate), price = rect(card.querySelector('span')!);
        out.push({
          kind: card.dataset.kind!,
          loaded: img.naturalWidth === 160,
          width: i.r - i.l,
          inside: within(i, c),
          priceBelow: within(price, c) && i.b <= price.t + 1,
          name: getComputedStyle(plate).display === 'none' ? 'gave way' : within(n, c) && n.b <= i.t + 1 ? 'whole' : 'clipped',
        });
      }
      return out;
    }, dock.arsenal);
    expect(cards.length, 'tower cards on the dock').toBeGreaterThanOrEqual(5);
    for (const card of cards) {
      expect(card, `${card.kind} card`).toMatchObject({ loaded: true, inside: true, priceBelow: true });
      expect(card.name, `${card.kind} name plate`).not.toBe('clipped');
      expect(card.width, `${card.kind} picture is big enough to read`).toBeGreaterThanOrEqual(18);
    }
    expect(errors).toEqual([]);
  });
}
