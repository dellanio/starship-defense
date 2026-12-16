import { expect, test, type Page } from '@playwright/test';
import { PHASE3 } from '../src/game/stages/phase3.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';
import { LOOKS } from '../src/render/looks.ts';

// Phase 3, Echo Canyon: the ground (pure rules) and the scenery (through the real renderer).
const map = laneMapFor(PHASE3);
/** Distance from a point to the route's polyline (its vertices alone leave long straights unmeasured). */
function distanceToRoute(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < map.path.length; i++) {
    const a = map.path[i - 1], b = map.path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
const pure = (name: string, fn: () => void) => test(name, ({}, info) => { test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'); fn(); });

pure('the phase 3 map has at least four bends and a straight of four or more tiles before each', () => {
  const w = PHASE3.waypoints;
  let bends = 0;
  for (let i = 1; i < w.length - 1; i++) {
    const [c0, r0] = w[i - 1], [c1, r1] = w[i], [c2, r2] = w[i + 1];
    const turns = Math.sign(c1 - c0) !== Math.sign(c2 - c1) || Math.sign(r1 - r0) !== Math.sign(r2 - r1);
    if (!turns) continue;
    bends += 1;
    expect(Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)), `straight before bend ${i}`).toBeGreaterThanOrEqual(4);
  }
  expect(bends).toBeGreaterThanOrEqual(4);
});

pure('Echo Canyon takes guns on 22 marked pads, 3 ledges of high ground and 2 amps; the rest is canyon floor and wall', () => {
  const count: Record<string, number> = {};
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    const type = map.tileType(c, r)!;
    count[type] = (count[type] ?? 0) + 1;
    if (type !== 'pad' && type !== 'high' && type !== 'amp') continue;
    // A pad no gun can reach would be a tile the player pays for in vain: the Sentinel's first range is 2.6 tiles (3.12 from a ledge).
    expect(distanceToRoute(map.tileX(c), map.tileZ(r)), `${type} ${c},${r}`).toBeLessThanOrEqual(type === 'high' ? 3.12 : 2.6);
  }
  expect(count.pad).toBe(22);
  expect(count.high).toBe(3);
  expect(count.amp).toBe(2);
  expect(map.walls).toBe(true);
  // Blocked and amp tiles must not sit on the path (the path wins the tile type, so they would silently vanish).
  for (const [c, r] of PHASE3.blocked) expect(map.tileType(c, r), `blocked ${c},${r}`).toBe('blocked');
  for (const [c, r] of PHASE3.amps) expect(map.tileType(c, r), `amp ${c},${r}`).toBe('amp');
});

pure('every pad sees some of the road, and no pad on the canyon floor sees more than two thirds of it', () => {
  // One sample every tenth of a tile, so a count is a length.
  const pts: { x: number; z: number }[] = [];
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let d = 0; d < map.pathLength; d += 0.1) { map.samplePath(d, probe); pts.push({ x: probe.x, z: probe.z }); }
  let hidden = 0;
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    const type = map.tileType(c, r);
    if (type !== 'pad' && type !== 'amp') continue;
    const seen = pts.filter((p) => map.sees(c, r, p.x, p.z));
    const near = seen.filter((p) => Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= 2.6);
    expect(near.length * 0.1, `${type} ${c},${r} sees road within a Sentinel's reach`).toBeGreaterThanOrEqual(1.5);
    expect(seen.length / pts.length, `${type} ${c},${r} share of the road in sight`).toBeLessThanOrEqual(0.67);
    if (seen.length / pts.length < 0.45) hidden += 1;
  }
  // The walls matter: most pads lose more than half the road to them.
  expect(hidden).toBeGreaterThanOrEqual(12);
});

pure('bends() lists a distance per interior waypoint, increasing, inside pathLength', () => {
  const bends = map.bends();
  expect(bends.length).toBe(PHASE3.waypoints.length - 2);
  let last = 0;
  bends.forEach((b, i) => {
    expect(b.distance, `bend ${i}`).toBeGreaterThan(last);
    expect(b.distance).toBeLessThan(map.pathLength);
    last = b.distance;
    // It sits at the corner of the matching waypoint.
    const [c, r] = PHASE3.waypoints[i + 1];
    expect(Math.hypot(b.x - map.tileX(c), b.z - map.tileZ(r)), `bend ${i} position`).toBeLessThan(0.3);
  });
});

pure('the canyon look is complete, warm and low', () => {
  const look = LOOKS.canyon, aurora = LOOKS.aurora;
  expect(look.id).toBe('canyon');
  expect(look.backdrop).toBe('canyon');
  expect(look.landmark).toBe('bridge');
  expect(look.sky.sun).not.toBeNull();
  for (const key of ['horizon', 'low', 'zenith', 'band', 'far'] as const) expect(look.sky[key], key).toHaveLength(3);
  expect(look.fog.color).toHaveLength(3);
  expect(look.exposure).toBeGreaterThan(0);
  expect(Object.keys(look.ground).sort()).toEqual(['pale', 'rust', 'sand', 'trodden']);
  const redness = (hex: number) => ((hex >> 16) & 255) / Math.max(1, hex & 255);
  expect(redness(look.lights.key.color)).toBeGreaterThan(redness(aurora.lights.key.color));
  const elevation = (p: number[]) => Math.asin(p[1] / Math.hypot(...p));
  expect(elevation(look.lights.key.pos)).toBeLessThan(elevation(aurora.lights.key.pos) * 0.65);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Echo Canyon draws its own look, landmark and path, inside the lane budget', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'canyon');
  await page.waitForTimeout(1500);
  const d = await diag(page);
  expect(d.look).toBe('canyon');
  expect(d.mode).toBe('lane');
  expect(d.field.landmark).toBe('bridge');
  expect(d.fieldPath).toBeCloseTo(map.pathLength, 6);
  await page.screenshot({ path: `artifacts/campaign/canyon-empty-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 750_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
