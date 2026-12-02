import { expect, test } from '@playwright/test';
import { FocusPlanner, sidePressure, type FocusBug, type FocusInput } from '../src/render/focus.ts';
import type { EnemyKind } from '../src/sim/config.ts';

// Pure decision; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'math is platform independent'));

const STANDING = [{ x: 6, z: 0 }, { x: 0, z: -6 }];
const bug = (x: number, z: number, kind: EnemyKind = 'skitter', attacking = false, atBase = false): FocusBug => ({ x, z, kind, attacking, atBase });
const input = (time: number, bugs: FocusBug[], calm = false): FocusInput => ({ time, calm, bugs, standing: STANDING });
const east = (n: number) => Array.from({ length: n }, (_, i) => bug(8 + (i % 2) * 0.5, -1 + (i % 3), 'skitter', true));
const north = (n: number) => Array.from({ length: n }, (_, i) => bug(-1 + (i % 3), -8 - (i % 2) * 0.5, 'skitter', true));

test('calm returns the base view at once, even inside a hold', () => {
  const p = new FocusPlanner();
  expect(p.decide(input(0, east(8))).kind).toBe('side');
  expect(p.decide(input(1, east(8), true))).toEqual({ kind: 'base', x: 0, z: 0, zoom: 1, side: null });
});

test('three common bugs in the yard are an invasion', () => {
  const f = new FocusPlanner().decide(input(0, [bug(1, 1), bug(2, 0), bug(0, 2)]));
  expect(f.kind).toBe('invasion');
  expect(f.zoom).toBe(1.35);
  expect(f.x).toBeCloseTo(1, 5);
  expect(f.z).toBeCloseTo(1, 5);
});

test('one Bulwark in the yard is an invasion; two common bugs or a lone flyer are not', () => {
  expect(new FocusPlanner().decide(input(0, [bug(1, 1, 'bulwark')])).kind).toBe('invasion');
  expect(new FocusPlanner().decide(input(0, [bug(1, 1), bug(2, 0)])).kind).toBe('base');
  expect(new FocusPlanner().decide(input(0, [bug(1, 1, 'warden')])).kind).toBe('base');
});

test('a loose bug biting the base counts as invasion weight', () => {
  const bugs = [bug(6, 1, 'skitter', true, true), bug(6, 2, 'skitter', true, true), bug(6, 3, 'skitter', true, true)];
  expect(new FocusPlanner().decide(input(0, bugs)).kind).toBe('invasion');
});

test('the Queen within two tiles of a standing structure takes the camera', () => {
  const near = new FocusPlanner().decide(input(0, [bug(7, 0, 'leviathan')]));
  expect(near).toMatchObject({ kind: 'queen', zoom: 1.6, x: 7, z: 0 });
  expect(new FocusPlanner().decide(input(0, [bug(10, 0, 'leviathan')])).kind).toBe('base');
});

test('eight common bugs biting one side are a side focus; seven are not', () => {
  const f = new FocusPlanner().decide(input(0, east(8)));
  expect(f).toMatchObject({ kind: 'side', side: 'E', zoom: 1.8 });
  expect(f.x).toBeGreaterThan(5);
  expect(new FocusPlanner().decide(input(0, east(7))).kind).toBe('base');
});

test('a side needs twice the second side', () => {
  expect(new FocusPlanner().decide(input(0, [...east(8), ...north(5)])).kind).toBe('base');
  expect(new FocusPlanner().decide(input(0, [...east(10), ...north(5)]))).toMatchObject({ kind: 'side', side: 'E' });
});

test('yard bugs add no side pressure', () => {
  const p = sidePressure(input(0, [bug(3, 0, 'skitter', true), bug(2, 1, 'bulwark', true)]));
  expect(p).toEqual({ N: 0, E: 0, S: 0, W: 0 });
  expect(sidePressure(input(0, [bug(8, 0, 'bulwark', true), bug(8, 1)])).E).toBe(3 + 0);
});

test('a new target waits four seconds', () => {
  const p = new FocusPlanner();
  expect(p.decide(input(0, east(8))).kind).toBe('side');
  const withQueen = [...east(8), bug(7, 0, 'leviathan')];
  expect(p.decide(input(2, withQueen)).kind).toBe('side');
  expect(p.decide(input(4, withQueen)).kind).toBe('queen');
});

test('invasion interrupts at once', () => {
  const p = new FocusPlanner();
  p.decide(input(0, east(8)));
  expect(p.decide(input(1, [...east(8), bug(1, 1), bug(2, 0), bug(0, 2)])).kind).toBe('invasion');
});

test('a side switch needs 1.5 times the current pressure', () => {
  const p = new FocusPlanner();
  expect(p.decide(input(0, east(10))).side).toBe('E');
  expect(p.decide(input(5, [...east(10), ...north(14)])).side).toBe('E');
  expect(p.decide(input(6, [...east(10), ...north(16)])).side).toBe('N');
});

test('a side is kept down to pressure 5 and dropped below, after the hold', () => {
  const p = new FocusPlanner();
  expect(p.decide(input(0, east(8))).kind).toBe('side');
  expect(p.decide(input(1, east(6))).side).toBe('E');
  expect(p.decide(input(2, east(4))).side).toBe('E');
  expect(p.decide(input(4.5, east(4))).kind).toBe('base');
});

test('same input, same decision', () => {
  const run = () => {
    const p = new FocusPlanner();
    return [0, 1, 2, 3, 5, 8].map((t) => p.decide(input(t, t < 3 ? east(9) : [...east(9), bug(7, 0, 'leviathan')])));
  };
  expect(run()).toEqual(run());
});

test('an invasion that thins out does not flicker with the base view', () => {
  const p = new FocusPlanner();
  const three = [bug(1, 1), bug(2, 0), bug(0, 2)];
  expect(p.decide(input(0, three)).kind).toBe('invasion');
  // Long after the hold, two invaders remain, then one leaves and comes back: still the same target.
  expect(p.decide(input(6, three.slice(0, 2))).kind).toBe('invasion');
  expect(p.decide(input(6.1, three.slice(0, 1))).kind).toBe('invasion');
  expect(p.decide(input(6.2, three)).kind).toBe('invasion');
  // Only when nobody is left inside does it let go.
  expect(p.decide(input(6.3, [])).kind).toBe('base');
});
