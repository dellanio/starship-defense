import { expect, test } from '@playwright/test';
import { ACT_ENDINGS, ACTS, PHASES, endingOf } from '../src/game/campaign.ts';
import { BLOW, BLOWS } from '../src/sim/blows.ts';
import type { Enemy, SimEvent } from '../src/sim/combat.ts';
import type { EnemyKind, WaveGroup } from '../src/sim/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { Sim } from '../src/sim/sim.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';
import { toPortuguese } from '../src/ui/i18n.ts';

/** Every phase boss has a blow of its own: a warning that marks the ground, the hit, and a moment with its guard down; a Strike or an EMP breaks it. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('the screen'), 'rules are platform independent'));

const STEP = 1 / 60;
type Any = Sim | SiegeSim;
/** Steps until a blow event of this kind comes and returns it. */
function until(sim: Any, op: string, seconds = 20): Extract<SimEvent, { type: 'blow' }> {
  for (let t = 0; t < seconds; t += STEP) {
    sim.events.length = 0;
    sim.step(STEP);
    const found = sim.events.find((e) => e.type === 'blow' && e.op === op);
    if (found) return found as Extract<SimEvent, { type: 'blow' }>;
  }
  throw new Error(`no ${op}`);
}
/** A phase under way with nothing coming but this boss, and a base that cannot fall. */
function face(phase: number, kind: EnemyKind, name: string): { sim: Any; boss: Enemy } {
  const stage = PHASES[phase - 1].stage, sim: Any = 'burrows' in stage ? new SiegeSim('commander', 3, stage as SiegeStage) : new Sim('commander', 3, stage as LaneStage);
  sim.lives = sim.maxLives = 9999; sim.credits = 9999;
  sim.callWave();
  (sim as unknown as { queue: unknown[] }).queue.length = 0;
  const boss = sim instanceof SiegeSim ? sim.spawn(kind, 1, { x: 4.6, z: 0 }) : sim.spawn(kind, 1, 8);
  boss.hp = boss.maxHp = 1e6;
  sim.crown(boss, { rank: 'boss', name });
  return { sim, boss };
}
/** Guns round a spot, none of them shooting back hard enough to matter. */
function guns(sim: Any, x: number, z: number, n: number): void {
  const spots: { c: number; r: number; d: number }[] = [];
  for (let c = 0; c < 25; c++) for (let r = 0; r < 19; r++) if (sim.canBuild(c, r)) { const p = sim.tileCentre(c, r); spots.push({ c, r, d: Math.hypot(p.x - x, p.z - z) }); }
  for (const s of spots.sort((a, b) => a.d - b.d).slice(0, n)) sim.place('pulse', s.c, s.r);
}

test('every boss of the campaign that is not the Ram or the Queen has a blow, and each is different', () => {
  const names = PHASES.flatMap((p) => (p.stage.waves as WaveGroup[][]).flat()).filter((g) => g.elite?.rank === 'boss' && g.kind !== 'ram' && g.kind !== 'leviathan').map((g) => g.elite!.name);
  expect(new Set(names)).toEqual(new Set(Object.keys(BLOWS)));
  expect(new Set(Object.values(BLOWS).map((b) => b.id)).size).toBe(names.length);
  for (const b of Object.values(BLOWS)) expect(toPortuguese(b.title), b.title).not.toBe(b.title);
});

test('a blow warns where it stands, lands on time, and leaves the boss open before it moves again', () => {
  const { sim, boss } = face(4, 'bulwark', 'Foreman');
  guns(sim as SiegeSim, boss.x, boss.z, 3);
  const warn = until(sim, 'warn');
  expect(warn.marks.length).toBeGreaterThan(0);
  const at = { x: boss.x, z: boss.z }, start = sim.time;
  // Braced: what stands still is no easier to kill.
  const braced = boss.hp;
  sim.damage(boss, 100, null, true);
  expect(braced - boss.hp).toBeCloseTo(100 * BLOW.braced, 5);
  until(sim, 'hit');
  expect(sim.time - start).toBeCloseTo(BLOW.warn, 1);
  expect(Math.hypot(boss.x - at.x, boss.z - at.z), 'it stood still').toBeLessThan(0.5);
  expect(sim.towers.some((t) => (t.jam ?? 0) > 0) || (sim as SiegeSim).structures.some((s) => s.hp < s.maxHp)).toBe(true);
  // Guard down: armor counts for nothing and the round bites deeper.
  const before = boss.hp;
  sim.damage(boss, 100, null, false);
  expect(before - boss.hp).toBeCloseTo(100 * BLOW.bare, 5);
  until(sim, 'over');
  const closed = boss.hp;
  sim.damage(boss, 100, null, false);
  expect(closed - boss.hp).toBeLessThan(100);
});

test('a Strike or an EMP during the warning breaks the blow and leaves the guard down for longer', () => {
  for (const by of ['strike', 'emp'] as const) {
    const { sim, boss } = face(8, 'stalker', 'Reaper');
    guns(sim, boss.x, boss.z, 2);
    const { marks } = until(sim, 'warn');
    if (by === 'emp') expect(sim.emp()).toBe(true); else expect(sim.strike(boss.x, boss.z)).toBe(true);
    if (by === 'strike') until(sim, 'broken', 2);
    const start = sim.time;
    expect(boss.blow!.phase).toBe('open');
    expect(sim.towers.find((t) => t.id === marks[0].tower)!.jam ?? 0, by).toBe(0);
    until(sim, 'over');
    expect(sim.time - start, by).toBeCloseTo(BLOW.broken, 1);
  }
});

test('each blow does what its name says', () => {
  const cases: [number, EnemyKind, string, (sim: Any, boss: Enemy, marks: readonly { tower?: number }[]) => void][] = [
    [1, 'strider', 'Pack Leader', (sim, boss) => expect(sim.enemies.filter((e) => e !== boss && (e.haste ?? 0) > 3).length).toBeGreaterThan(0)],
    [2, 'spitter', 'Salt Tyrant', (sim, _b, marks) => { expect(marks.length).toBeGreaterThan(1); for (const m of marks) expect(sim.towers.find((t) => t.id === m.tower)!.jam).toBeGreaterThan(3); }],
    [5, 'bloater', 'Matriarch', (sim, boss) => { const young = sim.enemies.filter((e) => e.kind === 'mite'); expect(young.length).toBe(BLOWS.Matriarch.brood!); for (const y of young) expect(y.dist, 'laid ahead of her').toBeGreaterThan(boss.dist); }],
    [6, 'burrower', 'Tunneler', (sim, boss, marks) => { expect(boss.underground).toBe(false); expect(sim.towers.find((t) => t.id === marks[0].tower)!.jam).toBeGreaterThan(5); }],
    [7, 'warden', 'Stormwing', (sim) => expect(sim.towers.filter((t) => (t.jam ?? 0) > 2).length).toBeGreaterThan(0)],
    [8, 'stalker', 'Reaper', (sim, _b, marks) => { expect(marks.length).toBe(1); expect(sim.towers.find((t) => t.id === marks[0].tower)!.jam).toBeGreaterThan(6); }],
  ];
  for (const [phase, kind, name, check] of cases) {
    const { sim, boss } = face(phase, kind, name);
    if (name === 'Pack Leader') for (let i = 0; i < 4; i++) { const e = (sim as Sim).spawn('strider', 50, 7 + i * 0.3); e.hp = e.maxHp = 1e6; }
    else guns(sim, boss.x, boss.z, 4);
    const { marks } = until(sim, 'hit', 30);
    check(sim, boss, marks);
  }
});

test('a gun sold during the warning is spared, a boss with nothing in reach keeps walking, and the same seed plays the same', () => {
  const a = face(8, 'stalker', 'Reaper');
  for (let t = 0; t < BLOW.first + 1; t += STEP) a.sim.step(STEP);
  expect(a.boss.blow!.phase, 'no gun to mark').toBe('ready');
  guns(a.sim, a.boss.x, a.boss.z, 1);
  until(a.sim, 'warn');
  a.sim.sell(a.sim.towers[0].id);
  until(a.sim, 'hit');
  expect(a.sim.towers).toHaveLength(0);
  const play = () => { const { sim, boss } = face(6, 'burrower', 'Tunneler'); guns(sim, boss.x, boss.z, 4); for (let t = 0; t < 40; t += STEP) sim.step(STEP); return [boss.x, boss.z, boss.hp, ...sim.towers.map((t) => t.jam ?? 0)]; };
  expect(play()).toEqual(play());
});

test('every act closes on its own words', () => {
  for (const act of ACTS) {
    const last = PHASES.filter((p) => p.act === act.n).at(-1)!;
    expect(endingOf(last), act.name).toBe(ACT_ENDINGS[act.n]);
    for (const text of [ACT_ENDINGS[act.n].title, ...ACT_ENDINGS[act.n].text]) expect(toPortuguese(text), text).not.toBe(text);
  }
});

test('the screen says what the boss is about to do, how to stop it, and when its guard is down', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?quality=low');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__);
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.startStage('marsh', false, undefined, true); h.faceBoss(); });
  await expect(page.locator('#banner strong')).toHaveText('Tunneler: Digging under a tower', { timeout: 60_000 });
  await expect(page.locator('#banner span')).toHaveText('Strike or EMP breaks it');
  await expect(page.locator('#boss label')).toHaveText('Tunneler · Guard down', { timeout: 60_000 });
  expect(errors).toEqual([]);
});
