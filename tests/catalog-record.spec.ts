import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ART, TOWER_ORDER, TOWERS, type Role, type TowerKind, type TowerLevel } from '../src/sim/config.ts';
import { muzzleHeight, muzzleReach } from '../src/sim/sim.ts';

/** Plan Task A3: one catalog record per tower, so a new tower is one row and the compiler lists every table that still lacks it. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const ROLES: Role[] = ['core', 'aoe', 'antiArmor', 'control', 'support', 'economy', 'detect', 'global'];
const kinds = Object.keys(TOWERS) as TowerKind[];

test('every kind has division, roles and art', () => {
  for (const kind of kinds) {
    const spec = TOWERS[kind];
    expect([1, 2, 3, 4], `${kind} division`).toContain(spec.div);
    expect(spec.roles.length, `${kind} roles`).toBeGreaterThan(0);
    for (const role of spec.roles) expect(ROLES, `${kind} role ${role}`).toContain(role);
    expect(TOWER_ART[kind].muzzleHeight, `${kind} muzzle height`).toBeGreaterThan(0);
    expect(TOWER_ART[kind].muzzleReach, `${kind} muzzle reach`).toBeGreaterThan(0);
  }
  // The optional mechanic parameters exist on the type (checked by tsc, which includes tests): one line per tower fills them later.
  const level: TowerLevel = {
    cost: 1, damage: 1, range: 1, rate: 1, shards: 8, dot: 1, dotTime: 1, corrode: 1, armorPierce: 0.5, ramp: 3, income: 30, mines: 6, minis: 2, aura: 3, stun: 1, crit: 5,
  };
  expect(level.shards).toBe(8);
});

test('legacy muzzle values unchanged', () => {
  const height = { pulse: 0.58, cryo: 0.69, arc: 0.52, nova: 0.71, rail: 0.71 };
  const reach = { pulse: 0.79, cryo: 0.89, arc: 0.85, nova: 0.8, rail: 0.79 };
  for (const kind of ['pulse', 'cryo', 'arc', 'nova', 'rail'] as TowerKind[]) {
    expect(muzzleHeight(kind), `${kind} height`).toBe(height[kind]);
    expect(muzzleReach(kind), `${kind} reach`).toBe(reach[kind]);
    expect(TOWER_ART[kind], kind).toEqual({ muzzleHeight: height[kind], muzzleReach: reach[kind] });
  }
});

test('CATALOG_ORDER has no duplicates and excludes arc', () => {
  expect(new Set(CATALOG_ORDER).size).toBe(CATALOG_ORDER.length);
  expect(CATALOG_ORDER).not.toContain('arc');
  // Every catalog tower is a real kind, and the legacy ones keep the catalog's own numbers: Sentinel #1, Cryo #5, Howitzer #6, Sniper #7.
  for (const kind of CATALOG_ORDER) expect(kinds).toContain(kind);
  expect(CATALOG_ORDER.indexOf('pulse')).toBeLessThan(CATALOG_ORDER.indexOf('cryo'));
  expect(CATALOG_ORDER.indexOf('cryo')).toBeLessThan(CATALOG_ORDER.indexOf('nova'));
  expect(CATALOG_ORDER.indexOf('nova')).toBeLessThan(CATALOG_ORDER.indexOf('rail'));
  // Free play's own order, with Ricochet, is not the catalog's.
  expect(TOWER_ORDER).toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
});
