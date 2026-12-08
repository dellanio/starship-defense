import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { playable, scatter } from '../src/render/scenery/scatter.ts';
import { WeatherVolume } from '../src/render/scenery/weather.ts';
import { flowMaterial } from '../src/render/scenery/flow.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';
import { siegeMapFor } from '../src/sim/siege/siegeMap.ts';
import { PHASE4 } from '../src/game/stages/phase4.ts';
import { PHASE5 } from '../src/game/stages/phase5.ts';
import { PHASE6 } from '../src/game/stages/phase6.ts';
import { PHASE7 } from '../src/game/stages/phase7.ts';
import { PHASE8 } from '../src/game/stages/phase8.ts';
import { PHASE9 } from '../src/game/stages/phase9.ts';
import { PHASE10 } from '../src/game/stages/phase10.ts';
import { createSeededRandom } from '../src/utils/random.ts';

/** The shared scenery kit of the campaign looks (plan 2026-12-08-cenarios-4-10, Task 1). Data checks, run once. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'data check'));

const FIELDS = [
  ['lane', laneMapFor(PHASE5)], ['lane', laneMapFor(PHASE7)], ['lane', laneMapFor(PHASE9)],
  ['siege', siegeMapFor(PHASE4)], ['siege', siegeMapFor(PHASE6)], ['siege', siegeMapFor(PHASE8)], ['siege', siegeMapFor(PHASE10)],
] as const;

test('scatter never places inside the playable area of any campaign map, and repeats with the same seed', () => {
  for (const [layout, map] of FIELDS) {
    const blocked = playable(layout, map);
    const run = () => scatter({ rng: createSeededRandom(3), count: 400, area: { x0: -30, x1: 30, z0: -24, z1: 24 }, blocked, minGap: 0.4 });
    const points = run();
    expect(points.length, layout).toBeGreaterThan(100);
    for (const p of points) expect(blocked(p.x, p.z), `${layout} ${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(false);
    expect(run()).toEqual(points);
  }
  // The board itself and the road are always playable.
  expect(playable('siege', siegeMapFor(PHASE6))(0, 0)).toBe(true);
  const lane = laneMapFor(PHASE7);
  const [c, r] = lane.waypoints[1];
  expect(playable('lane', lane)(lane.tileX(c), lane.tileZ(r))).toBe(true);
});

test('the weather volume is deterministic and accumulates time', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(4, 18, 12);
  camera.updateMatrixWorld();
  const positions = (w: WeatherVolume) => Array.from(((w.object as THREE.Points).geometry.attributes.position as THREE.BufferAttribute).array as Float32Array);
  for (const kind of ['snow', 'rain', 'ash', 'spores', 'pollen', 'embers', 'mist'] as const) {
    const a = new WeatherVolume(kind, false, 5), b = new WeatherVolume(kind, false, 5);
    a.update(10, camera);
    for (let t = 0.1; t <= 10.0001; t += 0.1) b.update(t, camera);
    b.update(10, camera);
    expect(positions(a), kind).toEqual(positions(b));
    const low = new WeatherVolume(kind, true, 5);
    expect(positions(low).length, `${kind}: the phone draws fewer`).toBeLessThan(positions(a).length);
    a.dispose(); b.dispose(); low.dispose();
  }
});

test('flow material output is clamped and NaN-free', () => {
  const m = flowMaterial({ dark: 0x1a1918, hot: 0xb8401e, speed: 0.3, pulse: 0.5 });
  const source = m.fragmentShader;
  const pows = source.match(/pow\(/g) ?? [];
  const guarded = source.match(/pow\(max\(1e-4/g) ?? [];
  expect(guarded.length).toBe(pows.length);
  expect(source).toMatch(/min\([^;]*4\.0\)/);
  m.dispose();
});
