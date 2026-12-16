import { expect, test } from '@playwright/test';
import { FUNNEL, WALL } from '../src/sim/siege/config.ts';
import { BASE_TILES, BURROWS, COLS, ROCKS, ROWS, SIDES, START, buildable, index, tileX, tileZ } from '../src/sim/siege/map.ts';
import { flowField, passCost } from '../src/sim/siege/nav.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

/** A bare field with the goal on the middle of the right edge and a wall down column 20. */
function walled(gap: number | null) {
  const cols = 31, rows = 41;
  const cost = new Float32Array(cols * rows).fill(1);
  const solid = new Uint8Array(cols * rows);
  const wall = new Set<number>();
  for (let row = 0; row < rows; row++) {
    if (gap !== null && row === 20 + gap) continue;
    const t = row * cols + 20;
    cost[t] = passCost(WALL.hp);
    solid[t] = 1;
    wall.add(t);
  }
  const goal = 20 * cols + 30;
  const field = flowField(cols, cost, solid, [goal]);
  const walk = (from: number) => {
    const path = [from];
    while (path[path.length - 1] !== goal && path.length < 200) path.push(field.next[path[path.length - 1]]);
    return path;
  };
  return { cols, field, walk, wall, goal, solid };
}

test('every step across open ground gets closer to the goal', () => {
  const { field, walk, goal, cols } = walled(0);
  const path = walk(3 * cols + 2);
  expect(path.at(-1)).toBe(goal);
  for (let i = 1; i < path.length; i++) expect(field.dist[path[i]]).toBeLessThan(field.dist[path[i - 1]]);
});

test('a short detour is taken, a long one is not', () => {
  expect(passCost(WALL.hp)).toBe(1 + FUNNEL);
  const near = walled(3);
  expect(near.walk(20 * near.cols + 14).some((t) => near.wall.has(t)), 'gap 3 tiles away').toBe(false);
  const far = walled(15);
  expect(far.walk(20 * far.cols + 14).some((t) => far.wall.has(t)), 'gap 15 tiles away').toBe(true);
  // A battered wall is the better way through.
  expect(passCost(WALL.hp / 10)).toBeLessThan(passCost(WALL.hp));
});

test('no diagonal step squeezes between two structures', () => {
  const { walk, solid, cols } = walled(null);
  for (const from of [0, 11 * cols + 3, 20 * cols + 19, 40 * cols + 18]) {
    const path = walk(from);
    for (let i = 1; i < path.length; i++) {
      const ax = path[i - 1] % cols, ay = Math.floor(path[i - 1] / cols), bx = path[i] % cols, by = Math.floor(path[i] / cols);
      if (ax === bx || ay === by) continue;
      expect([solid[path[i - 1]], solid[path[i]], solid[ay * cols + bx], solid[by * cols + ax]]).toEqual([0, 0, 0, 0]);
    }
  }
});

test('a fully enclosed base can still be reached from every burrow', () => {
  const cost = new Float32Array(COLS * ROWS).fill(1);
  const solid = new Uint8Array(COLS * ROWS);
  for (const r of ROCKS) { cost[index(r.col, r.row)] = Infinity; solid[index(r.col, r.row)] = 1; }
  for (const s of START) { cost[index(s.col, s.row)] = passCost(WALL.hp); solid[index(s.col, s.row)] = 1; }
  const field = flowField(COLS, cost, solid, BASE_TILES.map((t) => index(t.col, t.row)));
  for (const side of SIDES) expect(Number.isFinite(field.dist[index(BURROWS[side].col, BURROWS[side].row)]), side).toBe(true);
});

test('the field and the starting wall are laid out as designed', () => {
  expect([COLS, ROWS]).toEqual([25, 19]);
  expect(BASE_TILES.length).toBe(9);
  expect([tileX(12), tileZ(9)]).toEqual([0, 0]);
  expect(START.length).toBe(40);
  expect(START.filter((s) => s.kind === 'gate').length).toBe(12);
  expect(START.filter((s) => s.kind === 'post').length).toBe(4);
  for (const s of START) expect(buildable(s.col, s.row), `${s.col},${s.row}`).toBe(true);
  for (const side of SIDES) {
    const b = BURROWS[side];
    expect(buildable(b.col, b.row)).toBe(false);
  }
  expect(buildable(BURROWS.N.col + 2, 2)).toBe(false);
  expect(buildable(BURROWS.N.col + 3, 2)).toBe(true);
});
