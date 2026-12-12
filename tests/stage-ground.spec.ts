import { expect, test } from '@playwright/test';
import { PHASE1 } from '../src/game/stages/phase1.ts';
import { PHASE5 } from '../src/game/stages/phase5.ts';
import { PHASE7 } from '../src/game/stages/phase7.ts';
import { PHASE9 } from '../src/game/stages/phase9.ts';
import { TOWERS } from '../src/sim/config.ts';
import { TERRAIN } from '../src/sim/dynamics.ts';
import { laneMapFor, type LaneMap } from '../src/sim/laneMap.ts';

/** The ground of the redesigned lane phases 1, 5, 7 and 9 (docs/superpowers/specs/2026-12-11-fases-desafio-design.md). */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const tiles = (map: LaneMap, type: string) => {
  const out: [number, number][] = [];
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) if (map.tileType(c, r) === type) out.push([c, r]);
  return out;
};
/** The length of road a Sentinel on this tile reaches. */
const reach = (map: LaneMap, [c, r]: [number, number]) => {
  const range = TOWERS.pulse.levels[0].range * (map.tileType(c, r) === 'high' ? 1 + TERRAIN.highRange : 1);
  return samples(map).flat().filter((p) => Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= range).length * STEP;
};
const STEP = 0.25;
/** Points every quarter tile along each road, each stretch once (a side road up to where it joins). */
function samples(map: LaneMap): { x: number; z: number }[][] {
  return map.routes.map((route, i) => {
    const out: { x: number; z: number }[] = [];
    const probe = { x: 0, z: 0, dx: 0, dz: 0 };
    for (let d = 0; d < (i === 0 ? route.length : route.merge); d += STEP) { route.samplePath(d, probe); out.push({ x: probe.x, z: probe.z }); }
    return out;
  });
}

test('Aurora Road: 21 pads, two hills and three amps; each hill reaches more road than any amp and stands away from them', () => {
  const map = laneMapFor(PHASE1);
  expect(tiles(map, 'pad')).toHaveLength(21);
  expect(map.high).toHaveLength(2);
  expect(PHASE1.amps).toHaveLength(3);
  for (const pad of [...tiles(map, 'pad'), ...map.high]) expect(reach(map, pad), `pad ${pad}`).toBeGreaterThan(1);
  const best = Math.max(...PHASE1.amps.map((a) => reach(map, a)));
  for (const h of map.high) {
    expect(reach(map, h), `hill ${h}`).toBeGreaterThan(best);
    for (const a of PHASE1.amps) expect(Math.hypot(h[0] - a[0], h[1] - a[1]), `hill ${h} to amp ${a}`).toBeGreaterThanOrEqual(3);
  }
});

test('Fungus Grove: three sheds, each a roof over two tiles of its own entry, opening on waves 1, 3 and 5 and each nearer the base', () => {
  const map = laneMapFor(PHASE5);
  expect(map.routes).toHaveLength(3);
  expect(map.routes[1].length).toBeLessThan(map.routes[0].length * 0.75);
  expect(map.routes[2].length).toBeLessThan(map.routes[1].length * 0.75);
  expect(PHASE5.cover).toHaveLength(6);
  for (const [c, r] of PHASE5.cover!) expect(map.tileType(c, r), `cover ${c},${r}`).toBe('path');
  // Every route starts under a roof.
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const route of map.routes) { route.samplePath(1, probe); expect(map.covered(probe.x, probe.z)).toBe(true); }
  const first = (path: number) => PHASE5.waves.findIndex((w) => w.some((g) => (g.path ?? 0) === path)) + 1;
  expect([first(0), first(1), first(2)]).toEqual([1, 3, 5]);
  for (const pad of [...tiles(map, 'pad'), ...map.high]) expect(reach(map, pad), `pad ${pad}`).toBeGreaterThan(1);
});

test('Ice Plateau: the north road is ice down to the joint and nowhere else; few pads reach both roads', () => {
  const map = laneMapFor(PHASE7);
  expect(PHASE7.ice).toHaveLength(10);
  for (const [c, r] of PHASE7.ice!) expect(map.tileType(c, r), `ice ${c},${r}`).toBe('path');
  // The side road and the shared road past the joint are bare.
  expect(map.onIce(map.tileX(3), map.tileZ(9))).toBe(false);
  expect(map.onIce(map.tileX(8), map.tileZ(5))).toBe(false);
  const range = TOWERS.pulse.levels[0].range;
  // Each road before the joint: the first ten tiles of it.
  const roads = samples(map).map((road) => road.slice(0, Math.round((map.routes[1].merge - 1) / STEP)));
  const near = (road: number, [c, r]: [number, number]) => roads[road].some((p) => Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= range);
  const both = tiles(map, 'pad').filter((pad) => near(0, pad) && near(1, pad));
  expect(both.length).toBeGreaterThanOrEqual(2);
  expect(both.length).toBeLessThanOrEqual(6);
});

test('Ash Fields: three vents in the strip, each with pads in its reach, one burning on each even wave', () => {
  const map = laneMapFor(PHASE9);
  expect(PHASE9.vents).toHaveLength(3);
  const pads = [...tiles(map, 'pad'), ...tiles(map, 'amp')];
  PHASE9.vents!.forEach(([c, r], v) => {
    expect(map.tileType(c, r), `vent ${v}`).toBe('blocked');
    const shut = pads.filter(([pc, pr]) => map.nearVent(v, map.tileX(pc), map.tileZ(pr)));
    expect(shut.length, `pads round vent ${v}`).toBeGreaterThanOrEqual(2);
    expect(shut.length, `pads round vent ${v}`).toBeLessThanOrEqual(7);
  });
  expect(PHASE9.waves.map((_, i) => map.ventOn(i + 1))).toEqual([-1, 0, -1, 1, -1, 2]);
  // Most of the strip never burns.
  expect(pads.filter(([c, r]) => PHASE9.vents!.some((_, v) => map.nearVent(v, map.tileX(c), map.tileZ(r)))).length).toBeLessThan(pads.length * 0.6);
});
