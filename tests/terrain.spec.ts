import { expect, test } from '@playwright/test';
import { groundHeight, liftAboveGround } from '../src/render/terrain.ts';
import { COLS, PATH, ROWS, tileX, tileZ } from '../src/sim/map.ts';

// The desert must never get in the way of the game; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'terrain is platform independent'));

test('the ground is flat wherever the game happens', () => {
  for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) {
    expect(groundHeight(tileX(col), tileZ(row)), `tile ${col},${row}`).toBe(0);
  }
  for (const point of PATH) expect(groundHeight(point.x, point.z)).toBe(0);
  // Room for the burrow at the start and the base at the end of the lane.
  expect(groundHeight(PATH[0].x - 0.4, PATH[0].z)).toBe(0);
  expect(groundHeight(COLS / 2 + 1.6, tileZ(7))).toBe(0);
});

test('dunes rise around the board, gently at first, and stay deterministic', () => {
  let highest = 0;
  for (let x = -40; x <= 40; x += 1) for (let z = -30; z <= 30; z += 1) {
    const h = groundHeight(x, z);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBe(groundHeight(x, z));
    highest = Math.max(highest, h);
    // Nothing near the board is tall enough to hide it from the tactical camera.
    if (Math.abs(x) < COLS / 2 + 3 && Math.abs(z) < ROWS / 2 + 3) expect(h).toBeLessThan(0.8);
  }
  expect(highest).toBeGreaterThan(2);
  expect(highest).toBeLessThan(9);
});

test('the free camera is kept above the sand', () => {
  const low = { x: 30, y: 0.1, z: 22 };
  liftAboveGround(low);
  expect(low.y).toBeCloseTo(groundHeight(30, 22) + 0.5, 5);
  const high = { x: 0, y: 12, z: 3 };
  liftAboveGround(high);
  expect(high.y).toBe(12);
});
