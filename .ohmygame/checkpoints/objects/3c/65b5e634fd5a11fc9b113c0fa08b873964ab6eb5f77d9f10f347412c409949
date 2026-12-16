import { expect, test } from '@playwright/test';
import { ENEMIES, TOWERS, TOWER_ORDER, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { SIEGE_ENEMIES } from '../src/sim/siege/config.ts';
import { tileX, tileZ } from '../src/sim/siege/map.ts';
import { FREE_LANE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.10: the Stalker (notes D1), a camouflaged bug. A tower that is not a detector cannot pick it unless something has revealed it for 3 s (an
 * Optical level 2 hit, the napalm of a Mortar, the artillery strike; a Radar level 2 gives the towers in its aura their own thermal vision). Whatever does
 * not pick its victim hits it all the same: a Howitzer blast, a ricochet hop, the flame, the flak, the Drone's bombs. A wave of them always ends.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const STALKER = 'stalker' as EnemyKind;
const DT = 1 / 60;
const ARSENAL = [...TOWER_ORDER, 'optical', 'mortar', 'radar'] as TowerKind[];

function lane(waves = FREE_LANE_STAGE.waves) {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'stalker-test', waves, arsenal: ARSENAL });
  sim.phase = 'running';
  sim.credits = 100_000;
  return sim;
}
function build(sim: CombatSim, kind: TowerKind, col: number, row: number): Tower {
  const t = sim.place(kind, col, row)!;
  t.age = 1; t.cooldown = 0;
  return t;
}
/** A stalker (or another bug) that survives the test, set down beside a tower. */
function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = STALKER): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = 1e6;
  return e;
}
const inner = (sim: CombatSim) => sim as unknown as { stepTowers(dt: number): void; stepProjectiles(dt: number): void; stepZones(dt: number): void; tickStatuses(e: Enemy, dt: number): void };

test('its numbers are the notes D1 row (lane) and the siege row, and it is camouflaged', () => {
  const e = ENEMIES[STALKER];
  expect([e.hp, e.armor, e.shield, e.speed, e.reward, e.leak, e.radius, e.hover]).toEqual([70, 0, 0, 1.5, 9, 2, 0.26, 0.3]);
  expect(e.camo).toBe(true);
  const s = SIEGE_ENEMIES[STALKER];
  expect([s.hp, s.structure, s.base, s.reward]).toEqual([0.6, 2, 0.4, 5]);
  const sim = lane();
  expect(sim.spawn(STALKER, 1).camo, 'every one it spawns').toBe(true);
});

test('a single-target tower that is not a detector cannot pick it, and so never fires at it', () => {
  const sim = lane();
  const gun = build(sim, 'pulse', 3, 3);
  const e = bug(sim, gun.x + 1, gun.z);
  expect(sim.canTarget(e, gun)).toBe(false);
  expect(sim.pickTarget(gun, sim.stats(gun).range)).toBeNull();
  for (let i = 0; i < 120; i++) { inner(sim).stepTowers(DT); inner(sim).stepProjectiles(DT); }
  expect(e.hp, 'untouched').toBe(e.maxHp);
  expect(sim.projectiles, 'no round in the air').toHaveLength(0);
});

test('an Optical level 2 hit reveals it to every tower for 3 s', () => {
  const sim = lane();
  const eye = build(sim, 'optical', 3, 3);
  expect(sim.upgrade(eye.id)).toBe(true);
  const gun = build(sim, 'pulse', 5, 4);
  const e = bug(sim, eye.x + 1, eye.z);
  for (let i = 0; i < 30 && e.hp === e.maxHp; i++) inner(sim).stepTowers(DT);
  expect(e.hp, 'the Optical, a detector, shot it').toBeLessThan(e.maxHp);
  expect(e.reveal).toBeCloseTo(3, 1);
  expect(sim.canTarget(e, gun), 'now the Sentinel may pick it').toBe(true);
  sim.towers.splice(sim.towers.indexOf(eye), 1);
  for (let i = 0; i < 3.1 / DT; i++) inner(sim).tickStatuses(e, DT);
  expect(sim.canTarget(e, gun), 'hidden again after 3 s').toBe(false);
});

test('a Radar level 2 lets the guns in its aura see it with their own eyes', () => {
  const sim = lane();
  const radar = build(sim, 'radar', 3, 3);
  const gun = build(sim, 'pulse', 5, 4);
  const e = bug(sim, gun.x + 1, gun.z);
  expect(sim.upgrade(radar.id)).toBe(true);
  MECHANICS.radar!.step(sim, radar, sim.stats(radar), DT);
  expect(sim.canTarget(e, gun)).toBe(true);
  expect(e.reveal, 'thermal vision is the gun\'s, not a reveal on the bug').toBe(0);
});

test('the artillery strike hurts it and reveals it for 3 s', () => {
  const sim = lane();
  const gun = build(sim, 'pulse', 3, 3);
  const e = bug(sim, gun.x + 1, gun.z);
  sim.strikeCooldown = 0;
  expect(sim.strike(e.x, e.z)).toBe(true);
  const s = sim as unknown as { stepStrikes(dt: number): void };
  for (let i = 0; i < 1 / DT; i++) s.stepStrikes(DT);
  expect(e.hp).toBeLessThan(e.maxHp);
  expect(e.reveal).toBeGreaterThan(2.8);
  expect(sim.canTarget(e, gun)).toBe(true);
});

test('Mortar napalm reveals what stands in it for 3 s', () => {
  const sim = lane();
  const mortar = build(sim, 'mortar', 3, 3);
  const gun = build(sim, 'pulse', 5, 4);
  const e = bug(sim, gun.x + 1, gun.z);
  sim.zones.push({ x: e.x, z: e.z, radius: 1, time: 3, dps: 10, reveal: 3, owner: mortar.id });
  inner(sim).stepZones(DT);
  expect(e.reveal).toBeCloseTo(3, 6);
  expect(sim.canTarget(e, gun)).toBe(true);
});

test('what does not pick its victim hits it anyway: a Howitzer blast and a ricochet hop', () => {
  const sim = lane();
  const nova = build(sim, 'nova', 3, 3);
  const e = bug(sim, nova.x + 2, nova.z);
  sim.launch({ kind: 'nova', x: e.x, y: 1, z: e.z, sx: e.x, sy: 1, sz: e.z, tx: e.x, ty: 0.3, tz: e.z, target: 0, t: 0, duration: 0.05, damage: 40, splash: 1, owner: nova.id, level: 0, struck: [], bounces: 0 });
  for (let i = 0; i < 6; i++) inner(sim).stepProjectiles(DT);
  expect(e.maxHp - e.hp, 'the blast').toBeCloseTo(40, 6);
  const arc = build(sim, 'arc', 5, 4);
  const lead = bug(sim, arc.x + 1, arc.z, 'mite');
  const hidden = bug(sim, arc.x + 1.5, arc.z);
  sim.launch({ kind: 'arc', x: lead.x, y: 0.3, z: lead.z, sx: lead.x, sy: 0.3, sz: lead.z, tx: lead.x, ty: 0.3, tz: lead.z, target: lead.id, t: 0, duration: 0.02, damage: 20, splash: 0, owner: arc.id, level: 0, struck: [], bounces: 1 });
  for (let i = 0; i < 30; i++) inner(sim).stepProjectiles(DT);
  expect(lead.hp).toBeLessThan(lead.maxHp);
  expect(hidden.hp, 'the hop jumped onto the hidden one').toBeLessThan(hidden.maxHp);
});

test('stalemate guard: a stalker wave ends with only detectors in the arsenal, and with none at all', () => {
  const play = (kind: TowerKind) => {
    const sim = lane([[{ kind: STALKER, count: 8, gap: 0.6, delay: 0, hpScale: 1 }]]);
    for (const [c, r] of [[3, 3], [5, 4], [7, 4]] as const) build(sim, kind, c, r);
    sim.callWave();
    for (let i = 0; i < 150 / DT && sim.phase === 'running'; i++) sim.step(DT);
    expect(sim.enemies.length, `${kind}: nobody left on the field`).toBe(0);
    expect(sim.kills + sim.leaked, `${kind}: all eight killed or through`).toBe(8);
    return sim.kills;
  };
  expect(play('optical' as TowerKind), 'the Optical sees and kills them').toBeGreaterThan(0);
  expect(play('pulse'), 'Sentinels never see them: they all walk through').toBe(0);
});

test('siege: a soldier does not shoot a stalker he cannot see, and does once it is revealed', () => {
  const sim = new SiegeSim('cadet', 1);
  const e = sim.spawn(STALKER, 1000, { x: tileX(11), z: tileZ(5) });
  let fired = 0;
  const walk = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { sim.squad.step(1 / 60); fired += sim.events.filter((v) => v.type === 'rifle').length; sim.events.length = 0; } };
  walk(2);
  expect(fired, 'hidden: no shots').toBe(0);
  e.reveal = 3;
  walk(1);
  expect(fired, 'revealed: he fires').toBeGreaterThan(0);
});

test('a kill pays 9 credits and a leak costs two lives', () => {
  const sim = lane([[{ kind: STALKER, count: 1, gap: 1, delay: 0, hpScale: 1 }]]);
  const lives = sim.lives;
  sim.callWave();
  for (let i = 0; i < 120 / DT && sim.phase === 'running'; i++) sim.step(DT);
  expect(lives - sim.lives).toBe(2);
  const other = lane();
  const e = other.spawn(STALKER, 1);
  const before = other.credits;
  other.damage(e, 1e4, null, true);
  expect(other.credits - before).toBe(9);
  void TOWERS;
});
