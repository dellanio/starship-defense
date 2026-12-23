import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { CATALOG_ORDER, TOWERS, type Role, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, cardCredits, type Archetype, creditsAvailable, cumulativeCost, effectiveDps, income, perCredit, pressureShape, strikeDps, threat, threatByKind, type ArchetypeId, type Mode } from '../src/sim/economics.ts';
import { CARDS, type CardId, type DrawContext } from '../src/sim/cards.ts';
import { WRITTEN } from './helpers/legacy-arsenal.ts';
import { FREE_LANE_STAGE, prototypeCandidates, type LaneStage, type SiegeStage } from '../src/sim/stage.ts';

/**
 * The user's three balance rules as executable tests (plan Task A8; thresholds are the advisor notes A1-A3 verbatim).
 *   Rule 1, wave budget: the counter to a new bug is owned and affordable before it arrives in mass.
 *   Rule 2, cost-benefit: cheap towers are efficient early and lose to armor, expensive ones scale per slot and never creep past the old guns.
 *   Rule 3, sawtooth: opener, two pressure waves, a breather that pays, the boss on the last pressure wave.
 * The checks are plain functions returning violations. They run on every tower in CATALOG_ORDER and every playable campaign phase from 4 on,
 * so they grow with the work: each new tower or phase makes its own rows real. The meta tests prove each check can fail.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

type Tier = 'low' | 'mid' | 'high';
/** Notes C. A new tower adds its row here in the same commit that adds it to CATALOG_ORDER. */
const TIER: Record<string, Tier> = {
  pulse: 'low', flak: 'low', disc: 'low', polymer: 'low', cryo: 'mid', nova: 'mid', rail: 'mid', mortar: 'mid', vulcan: 'mid', drone: 'mid',
  gunship: 'high', incin: 'mid', plasma: 'high', optical: 'mid', tesla: 'mid', overclock: 'mid', extractor: 'mid', mines: 'mid', radar: 'mid', engineer: 'mid',
};
const LEGACY: TowerKind[] = ['pulse', 'cryo', 'nova', 'rail'];
/** Towers whose value is not damage: they are judged by a listed metric, not per credit (R2h). */
// The Drone's niche is its reach (notes C2: it needs no trench-side pad and its bombs reach camouflaged bugs, tests/drone.spec.ts), not value per credit: the
// notes say it has none by design and send it to the R2j damage-share survey instead.
const METRIC: Record<string, string> = { cryo: 'control', polymer: 'control', extractor: 'economy', radar: 'detection', overclock: 'support', drone: 'reach', engineer: 'perPad' };
// The engineer's niche (notes C2: firepower from one pad): its minis stand off the pads, so one pad carries the carbine and up to four guns; tests/engineer.spec.ts.
const NO_DPS = ['polymer', 'extractor', 'radar', 'overclock'];
const GLOBAL = ['mortar', 'drone', 'gunship'];
const BALLISTIC = ['flak', 'disc', 'vulcan'];
const TAX = 0.65;

const MAIN: ArchetypeId[] = ['swarm', 'line', 'armored', 'shielded'];
const lane = ARCHETYPES.lane;
const E = (k: TowerKind, level: 0 | 1 | 2, a: ArchetypeId) => perCredit(k, level, lane[a], 'lane');
const SLOT = (k: TowerKind, level: 0 | 1 | 2, a: ArchetypeId) => effectiveDps(k, level, lane[a], 'lane');
const LEVELS = [0, 1, 2] as const;
const primary = (k: TowerKind) => MAIN.reduce((best, a) => (E(k, 0, a) > E(k, 0, best) ? a : best));

/** Best value any of the old guns reaches on each archetype, at any level: the yardstick of R2g and R2h, taken before anything can change. */
const BEST = Object.fromEntries((['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as ArchetypeId[])
  .map((a) => [a, Math.max(...LEGACY.flatMap((k) => LEVELS.map((l) => E(k, l, a))))])) as Record<ArchetypeId, number>;

/** The same yardstick in the siege: R2h accepts a niche in either mode, as the notes' niche column does (incin: siege swarm .95). */
const BEST_SIEGE = Object.fromEntries((['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as ArchetypeId[])
  .map((a) => [a, Math.max(...LEGACY.flatMap((k) => LEVELS.map((l) => perCredit(k, l, ARCHETYPES.siege[a], 'siege'))))])) as Record<ArchetypeId, number>;

// --------------------------------------------------------------------------------------------- Rule 2

function r2Violations(kinds: TowerKind[]): string[] {
  const out: string[] = [];
  for (const k of kinds) {
    const tier = TIER[k];
    if (!tier) { out.push(`${k}: no tier row in TIER`); continue; }
    const isNew = !LEGACY.includes(k);
    const dps = !NO_DPS.includes(k);
    const cost = TOWERS[k].levels[0].cost;
    if (isNew && dps) {
      const best = Math.max(...MAIN.map((a) => E(k, 0, a)));
      if (tier === 'low' && best < 0.4) out.push(`R2a ${k}: L1 primary ${best.toFixed(2)} < 0.40`);
      if (tier === 'low' && BALLISTIC.includes(k) && E(k, 0, 'armored') / E(k, 0, 'line') > 0.45) out.push(`R2b ${k}: armored/line ${(E(k, 0, 'armored') / E(k, 0, 'line')).toFixed(2)} > 0.45`);
      if (cost >= 250) {
        const top = Math.max(...[...MAIN, 'boss' as ArchetypeId].map((a) => E(k, 0, a)));
        if (GLOBAL.includes(k) ? top / TAX > 0.46 : top > 0.3) out.push(`R2c ${k}: L1 max ${top.toFixed(2)}`);
      }
      // A high-tier tower scales on the job it is bought for, the boss (notes B's R2d column: Plasma 1.33, Gunship 1.59 are boss ratios), not on its best L1 archetype.
      const p: ArchetypeId = tier === 'high' ? 'boss' : primary(k);
      const ratio = E(k, 2, p) / E(k, 0, p);
      const [lo, hi] = tier === 'low' ? [0.85, 1.3] : tier === 'mid' ? [0.9, 1.4] : [1.25, Infinity];
      if (ratio < lo || ratio > hi) out.push(`R2d ${k}: L3/L1 ${ratio.toFixed(2)} outside [${lo}, ${hi}]`);
      if (cost >= 250 && E(k, 2, 'armored') / E(k, 2, 'line') < 0.8) out.push(`R2e ${k}: L3 armored/line ${(E(k, 2, 'armored') / E(k, 2, 'line')).toFixed(2)} < 0.80`);
    }
    if ((k as string) === 'plasma') {
      const mid = CATALOG_ORDER.filter((m) => TIER[m] === 'mid' && !NO_DPS.includes(m));
      const bestMid = Math.max(...mid.map((m) => SLOT(m, 2, 'boss')));
      if (SLOT(k, 2, 'boss') < 1.4 * bestMid) out.push(`R2f plasma: L3 boss per slot ${SLOT(k, 2, 'boss').toFixed(0)} < 1.4 x ${bestMid.toFixed(0)}`);
    }
    if (dps) {
      // R2g: no power creep past the old guns (globals after the 0.65 tax; hidden bugs under an absolute cap).
      for (const l of LEVELS) for (const a of Object.keys(BEST) as ArchetypeId[]) {
        const v = E(k, l, a) / (GLOBAL.includes(k) ? TAX : 1);
        if ((a === 'camo' || a === 'burrow') ? v > 0.55 : BEST[a] >= 0.3 && v > 1.25 * BEST[a]) out.push(`R2g ${k} L${l + 1} ${a}: ${v.toFixed(2)} vs best ${BEST[a].toFixed(2)}`);
      }
    }
    // R2h: a niche. Either within 10% of the best old gun on an archetype, or a listed metric. A global tower is measured after the 0.65 tax, as in R2g
    // and in the notes' niche column (mortar: swarm .45-.56 becomes .69-.86), because a shell that reaches the whole field is worth more than the same damage in a short reach.
    if (!METRIC[k]) {
      const tax = GLOBAL.includes(k) ? TAX : 1;
      const niche = (Object.keys(BEST) as ArchetypeId[]).some((a) => Math.max(...LEVELS.map((l) => E(k, l, a))) / tax >= 0.9 * BEST[a]
        || Math.max(...LEVELS.map((l) => perCredit(k, l, ARCHETYPES.siege[a], 'siege'))) / tax >= 0.9 * BEST_SIEGE[a]);
      if (!niche) out.push(`R2h ${k}: no archetype within 10% of the best old gun and no listed metric`);
    }
  }
  return out;
}

test('every catalog tower has a tier row', () => {
  for (const k of CATALOG_ORDER) expect(TIER[k], `${k} needs a TIER row`).toBeDefined();
});
test('R2a-R2h hold for every tower in the catalog', () => {
  expect(r2Violations(CATALOG_ORDER)).toEqual([]);
});
/** Runs `body` with the tower table edited, then puts every level back exactly as it was. */
function withTowerLevels(kind: TowerKind, edit: (levels: (typeof TOWERS)[TowerKind]['levels']) => void, body: () => void): void {
  const levels = TOWERS[kind].levels;
  const saved = levels.map((l) => ({ ...l }));
  try {
    edit(levels);
    body();
  } finally {
    // Keys the edit added are taken out again, not just the old values put back.
    levels.forEach((l, i) => { for (const key of Object.keys(l)) if (!(key in saved[i])) delete (l as unknown as Record<string, unknown>)[key]; Object.assign(l, saved[i]); });
  }
}
/**
 * R2i (notes A, synergy cap): a support tower and the towers it lifts, all at level 3, must not be worth more per credit than 1.5 times the best single
 * tower of the catalog on that archetype. The lifted set is `auraMax` towers of one kind (a cluster of 4 when the aura has no cap, as the Radar's), each with
 * the aura's level 3 gift: rate and armor ignored (only for the `auraKit` card group when it names one), damage added (not for the Cryo and the Polymer);
 * range does not change the saturated value. The support tower's price is in the bill, and so is its own fire (the Overclock's flask).
 */
const CLUSTER = 4;
const RATE_ONLY: TowerKind[] = ['cryo', 'polymer'];
function r2iViolations(): string[] {
  const out: string[] = [];
  const fighting = CATALOG_ORDER.filter((k) => !NO_DPS.includes(k) && !TOWERS[k].roles.some((r) => r === 'support' || r === 'economy'));
  for (const sup of CATALOG_ORDER.filter((k) => TOWERS[k].roles.includes('support' as Role))) {
    const gift = TOWERS[sup].levels[2];
    for (const a of [...MAIN, 'boss' as ArchetypeId]) {
      const best = Math.max(...fighting.flatMap((k) => LEVELS.map((l) => E(k, l, a))));
      for (const k of fighting) {
        const size = gift.auraMax ?? CLUSTER;
        const rated = (!!gift.auraRate || !!gift.auraPierce) && (!gift.auraKit || (TOWERS[k].kit ?? []).includes(gift.auraKit));
        const dmg = RATE_ONLY.includes(k) ? 0 : gift.auraDamage ?? 0;
        let one = SLOT(k, 2, a);
        if (rated || dmg) withTowerLevels(k, (levels) => {
          if (rated) { levels[2].rate *= 1 + (gift.auraRate ?? 0); levels[2].armorPierce = Math.max(levels[2].armorPierce ?? 0, gift.auraPierce ?? 0); }
          levels[2].damage += dmg;
        }, () => { one = SLOT(k, 2, a); });
        const value = (size * one + SLOT(sup, 2, a)) / (size * cumulativeCost(k, 2) + cumulativeCost(sup, 2));
        if (value > 1.5 * best) out.push(`R2i ${sup} x ${k} on ${a}: ${value.toFixed(2)} > 1.5 x ${best.toFixed(2)}`);
      }
    }
  }
  return out;
}
test('R2i: a support tower and the towers it lifts stay under 1.5x the best single tower per credit', () => {
  expect(CATALOG_ORDER.filter((k) => TOWERS[k].roles.includes('support' as Role)), 'the Radar is the first support tower').toContain('radar');
  expect(r2iViolations()).toEqual([]);
});
test('meta: R2i can fail', () => {
  withTowerLevels('radar' as TowerKind, (levels) => { levels[2].auraRate = 6; }, () => {
    expect(r2iViolations().length, 'a radar that sextuples the rate breaks the cap').toBeGreaterThan(0);
  });
  expect(r2iViolations(), 'the table is restored').toEqual([]);
});
test('meta: R2g and R2h can fail', () => {
  // A pulse four times as hard-hitting is a power creep on every archetype it shoots.
  withTowerLevels('pulse', (l) => { l[0].damage *= 4; }, () => {
    expect(r2Violations(['pulse']).some((v) => v.startsWith('R2g pulse L1'))).toBe(true);
  });
  // A rail that hits for 1 has no niche left: nothing within 10% of the best old gun and no listed metric.
  withTowerLevels('rail', (l) => l.forEach((x) => { x.damage = 1; }), () => {
    expect(r2Violations(['rail']).some((v) => v.startsWith('R2h rail'))).toBe(true);
  });
  expect(r2Violations(CATALOG_ORDER), 'the table is restored').toEqual([]);
});
test('meta: a tower without a tier row is reported', () => {
  expect(r2Violations(['arc' as TowerKind])).toEqual(['arc: no tier row in TIER']);
});

// --------------------------------------------------------------------------------------------- Rule 1

/** Which archetype each bug kind is judged as. */
const ARCH_OF: Record<string, ArchetypeId> = {
  mite: 'swarm', skitter: 'swarm', strider: 'line', bulwark: 'armored', warden: 'shielded', leviathan: 'boss', ram: 'boss', stalker: 'camo', burrower: 'burrow',
  // The survival revision of 2026-12-22, by their health, shield and armor.
  spitter: 'line', bloater: 'line', mender: 'shielded', howler: 'line',
};
const HIDDEN = ['stalker', 'burrower'];
const detects = (k: string) => TOWERS[k as TowerKind]?.roles.includes('detect') || k === 'mines' || k === 'radar';

interface Subject { stage: LaneStage | SiegeStage; mode: Mode; n: number }
/** The first playable phase each bug kind appears in. */
function debutOf(kind: string): number {
  const first = PHASES.find((p) => p.playable && p.stage.waves.some((w) => w.some((g) => g.kind === kind)));
  return first ? first.n : Infinity;
}

function r1Violations({ stage, mode, n }: Subject): string[] {
  const out: string[] = [];
  const kinds = [...new Set(stage.waves.flat().map((g) => g.kind as string))];
  const arsenal = stage.arsenal.filter((k) => !NO_DPS.includes(k));
  for (const kind of kinds) {
    const arch = ARCH_OF[kind];
    const counters = HIDDEN.includes(kind) ? stage.arsenal.filter(detects) : (() => {
      const best = Math.max(...arsenal.map((k) => Math.max(...LEVELS.map((l) => perCredit(k, l, ARCHETYPES[mode][arch], mode)))));
      return arsenal.filter((k) => Math.max(...LEVELS.map((l) => perCredit(k, l, ARCHETYPES[mode][arch], mode))) >= 0.9 * best);
    })();
    if (!counters.length) { out.push(`R1.1 ${kind}: no counter in the arsenal`); continue; }
    if (debutOf(kind) !== n) continue; // only a bug's first phase has to teach it
    const total = (w: number) => threat(stage, 'commander', w);
    const share = (w: number) => (threatByKind(stage, 'commander', w)[kind] ?? 0) / total(w);
    const waves = stage.waves.length;
    const taste = Array.from({ length: waves }, (_, i) => i + 1).find((w) => (threatByKind(stage, 'commander', w)[kind] ?? 0) > 0)!;
    const mass = Array.from({ length: waves }, (_, i) => i + 1).find((w) => share(w) >= 0.25);
    if (mass === undefined) continue; // never a crowd: nothing to prepare for
    if (mass - taste < 1) out.push(`R1.2 ${kind}: taste before mass: taste w${taste}, mass w${mass}`);
    if (mass < 3) out.push(`R1.2 ${kind}: mass at w${mass} < 3`);
    if (share(taste) > 0.12) out.push(`R1.2 ${kind}: taste wave is ${(share(taste) * 100).toFixed(0)}% of the threat > 12%`);
    const cost = Math.min(...counters.map((k) => TOWERS[k as TowerKind].levels[0].cost));
    const afford = 0.35 * creditsAvailable(stage, 'commander', mass - 1);
    if (cost > afford) out.push(`R1.3 ${kind}: counter costs ${cost} > ${afford.toFixed(0)} (0.35 x credits before w${mass})`);
  }
  return out;
}

const PLAYABLE = PHASES.filter((p) => p.playable && p.n >= 4);

for (const phase of PLAYABLE) {
  test(`R1 holds on phase ${phase.n}`, () => {
    expect(r1Violations({ stage: phase.stage, mode: phase.mode, n: phase.n })).toEqual([]);
  });
}
test('meta: R1 can fail', () => {
  // Free play brings the Bulwark in w5 as a crowd at once: no taste first.
  const free = r1Violations({ stage: FREE_LANE_STAGE, mode: 'lane', n: 1 });
  expect(free.some((v) => v.includes('taste before mass')), free.join('; ')).toBe(true);
  // A stage whose only gun is a Sentinel has a counter for everything it spawns, but a hidden bug has none.
  const g = { gap: 1, delay: 0, hpScale: 1 };
  const hidden: LaneStage = { ...FREE_LANE_STAGE, arsenal: ['pulse'], waves: [[{ kind: 'skitter', count: 5, ...g }], [{ kind: 'stalker' as never, count: 5, ...g }]] };
  expect(r1Violations({ stage: hidden, mode: 'lane', n: 9 })).toContain('R1.1 stalker: no counter in the arsenal');
});

// --------------------------------------------------------------------------------------------- Rule 3

/**
 * Read on the phase as it is written (WRITTEN): the tides laid over it since 2026-12-22 (survival.ts) trade the empty breather for a break between tides and
 * a pressure that climbs, which tests/survival.spec.ts holds. The written sawtooth still decides what each wave is made of.
 *
 * `pattern`: one letter per wave. O opener, P pressure, B breather, F final pressure wave with the boss.
 */
function r3Violations(stage: LaneStage | SiegeStage, pattern: string): string[] {
  const out: string[] = [];
  const waves = stage.waves.length;
  if (pattern.length !== waves) return [`pattern "${pattern}" has ${pattern.length} letters for ${waves} waves`];
  // The shape of the sawtooth: the stage's own Commander hardening (its refit of k, ledger K1.7) is divided out.
  const pi = (w: number) => pressureShape(stage, w);
  const inc = (w: number) => income(stage, w);
  const at = (i: number) => i + 1;
  if (pattern[0] !== 'O') out.push('R3.1 wave 1 must be the opener');
  if (pi(1) < 0.4 || pi(1) > 0.65) out.push(`R3.1 opener PI ${pi(1).toFixed(2)} outside [0.40, 0.65]`);
  for (let i = 1; i < waves; i++) {
    const w = at(i);
    if (pattern[i] === 'P' || pattern[i] === 'F') {
      if (pi(w) < 0.95) out.push(`R3.2 w${w}: pressure PI ${pi(w).toFixed(2)} < 0.95`);
      if (pattern[i - 1] === 'P' && pi(w) < pi(w - 1)) out.push(`R3.2 w${w}: the second wave of a pair (${pi(w).toFixed(2)}) is easier than the first (${pi(w - 1).toFixed(2)})`);
      if (pattern[i - 1] === 'B' && pi(w) < 1.0) out.push(`R3.5 w${w}: the wave after a breather has PI ${pi(w).toFixed(2)} < 1.0`);
    }
    if (pattern[i] === 'B') {
      const before = i >= 2 ? (pi(w - 1) + pi(w - 2)) / 2 : pi(w - 1);
      if (pi(w) > 0.65 || pi(w) > 0.65 * before) out.push(`R3.3 w${w}: breather PI ${pi(w).toFixed(2)} (limit 0.65 and 0.65 x ${before.toFixed(2)})`);
      if (inc(w) < inc(w - 1)) out.push(`R3.4 w${w}: breather pays ${inc(w)} < the wave before ${inc(w - 1)}`);
      if (stage.arsenal.includes('extractor' as TowerKind)) {
        const slack = (1 - pi(w) / pi(w - 1)) * creditsAvailable(stage, 'commander', w);
        if (slack < 220) out.push(`R3.6 w${w}: extractor slack ${slack.toFixed(0)} < 220`);
      }
    }
  }
  if (pattern[waves - 1] !== 'F') out.push('R3.5 the last wave must be F');
  else if (pi(waves) < 1.0 || pi(waves) > 1.2) out.push(`R3.5 final wave PI ${pi(waves).toFixed(2)} outside [1.0, 1.2]`);
  return out;
}

for (const phase of PLAYABLE) {
  test(`R3 holds on phase ${phase.n}`, () => {
    const stage = WRITTEN[phase.n - 1], pattern = stage.pattern;
    expect(pattern, `phase ${phase.n} declares its sawtooth pattern`).toBeDefined();
    expect(r3Violations(stage, pattern!)).toEqual([]);
  });
}
test('meta: R3 can fail', () => {
  // Phase 3 (PI .48 1.03 .84 1.22 .89 1.01 .93) is shipped and has no true breather: calling wave 3 one must be reported (its PI is .84, over 0.65).
  const p3 = WRITTEN[2];
  const bad = r3Violations(p3, 'OPBPPPF');
  expect(bad.some((v) => v.startsWith('R3.3 w3')), bad.join('; ')).toBe(true);
  expect(r3Violations(p3, 'OPP')[0]).toContain('letters');
  // The final wave must be the boss wave in the band 1.0-1.2: phase 3's last wave (.93) is under it.
  expect(r3Violations(p3, 'OPPPPPF').some((v) => v.startsWith('R3.5 final wave')), 'P3 final PI .93 < 1.0').toBe(true);
  // A phase-1 style opener (PI .48) is inside the band; an opener twice as hard is not.
  expect(r3Violations(WRITTEN[0], 'OPPPPF').some((v) => v.startsWith('R3.1 opener'))).toBe(false);
  // The opener's own threat doubled (wave 1 twice as big, hp unchanged) leaves the band; a Commander hardening of the whole stage does not, it is the shape that is judged.
  const p1 = WRITTEN[0] as LaneStage;
  const bigOpener: LaneStage = { ...p1, waves: [p1.waves[0].map((x) => ({ ...x, hpScale: x.hpScale * 2.2 })), ...p1.waves.slice(1)] };
  expect(r3Violations(bigOpener, 'OPPPPF').some((v) => v.startsWith('R3.1 opener'))).toBe(true);
  const hardened: LaneStage = { ...p1, hp: { commander: 2.2 } };
  expect(r3Violations(hardened, 'OPPPPF').some((v) => v.startsWith('R3.1 opener')), 'a stage-wide Commander hardening keeps the shape').toBe(false);
});

test('meta: R3.6 asks for the extractor slack only where the extractor can be built, and can fail', () => {
  // Phase 3 has a breather-shaped wave 3 only on paper (PI .84 after 1.03): the slack it leaves is far under the 220 credits of Mk I + Mk II.
  // Phase 3 without the Extractor, as it was before the open arsenal (plan 2026-12-08-arsenal-aberto).
  const p3 = { ...WRITTEN[2], arsenal: WRITTEN[2].arsenal.filter((k) => k !== 'extractor') } as LaneStage;
  const withExtractor = { ...p3, arsenal: [...p3.arsenal, 'extractor' as TowerKind] } as typeof p3;
  const asked = r3Violations(withExtractor, 'OPBPPPF');
  expect(asked.some((v) => v.startsWith('R3.6 w3')), asked.join('; ')).toBe(true);
  expect(r3Violations(p3, 'OPBPPPF').some((v) => v.startsWith('R3.6')), 'no extractor in the arsenal, no slack rule').toBe(false);
});

// --------------------------------------------------------------------------------------------- Rule R2k (Field Orders)

/** Cards that can be drawn in a phase: its arsenal, the tower a Prototype may lend there, its mode (the wave conditions set aside). */
function drawable(phase: (typeof PHASES)[number]): CardId[] {
  const ctx: DrawContext = { mode: phase.mode, arsenal: phase.stage.arsenal, taken: [], offerIndex: 0, wavesLeftWithBonus: 99, prototypeCandidates: prototypeCandidates(phase.n) };
  return (Object.keys(CARDS) as CardId[]).filter((id) => CARDS[id].needs?.(ctx) ?? true);
}

/**
 * Spec 5.7: no pair of cards that can come out together in a phase lifts a tower's value per credit above 1.5x its value without cards; the
 * economy cards count as the credits they bring over the phase. The Strike counts as one more gun: the total firepower of the phase's arsenal
 * (each damage tower at level 2) plus the Strike, with a pair over without, stays under the same cap.
 * Two readings keep the rule on power and off the model's grain: a matchup is valued over the bug's health from 0.8 to 1.2 of the archetype
 * (health moves with the wave, the difficulty and the phase, so one exact hits-to-kill step is not a card's power), and only where the tower is
 * an answer, at least a third of its own best value at that level (a tower scratching armor gains a big ratio from a few points).
 */
const HP_BAND = [0.8, 0.9, 1, 1.1, 1.2];
const banded = (a: Archetype) => HP_BAND.map((f) => ({ ...a, hp: a.hp * f, shield: a.shield * f }));
const bandValue = (k: TowerKind, level: 0 | 1 | 2, a: Archetype, mode: Mode, cards: CardId[] = []) =>
  banded(a).reduce((sum, b) => sum + perCredit(k, level, b, mode, cards), 0);
function r2kViolations(phase: (typeof PHASES)[number]): string[] {
  const out: string[] = [];
  const { stage, mode, n } = phase;
  const cards = drawable(phase);
  const arch = ARCHETYPES[mode];
  const kinds = [...stage.arsenal, ...prototypeCandidates(n)].filter((k) => k !== 'extractor');
  const total = stage.waves.length;
  const firstOffer = stage.cards?.after[0] ?? Math.ceil(total / 3);
  const pot = creditsAvailable(stage, 'commander', total);
  const targets: ArchetypeId[] = [...MAIN, 'boss'];
  const fire = (a: ArchetypeId, pair: CardId[]) => banded(arch[a]).reduce((sum, b) => sum
    + kinds.reduce((s2, k) => s2 + effectiveDps(k, 1, b, mode, pair), 0) + (stage.strike ? strikeDps(b, mode, Math.ceil(total / 2), pair) : 0), 0);
  const best = new Map(kinds.flatMap((k) => LEVELS.map((level) => [`${k}${level}`, Math.max(...MAIN.map((a) => bandValue(k, level, arch[a], mode)))] as const)));
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const pair = [cards[i], cards[j]];
      const credit = 1 + cardCredits(stage, pair, firstOffer) / pot;
      for (const k of kinds) for (const level of LEVELS) for (const a of targets) {
        const before = bandValue(k, level, arch[a], mode);
        if (before <= 0 || before < best.get(`${k}${level}`)! / 3) continue;
        const ratio = (bandValue(k, level, arch[a], mode, pair) * credit) / before;
        if (ratio > 1.5 + 1e-9) out.push(`R2k phase ${n} ${k} L${level + 1} ${a} ${pair.join('+')}: x${ratio.toFixed(2)}`);
      }
      for (const a of targets) {
        const ratio = (fire(a, pair) * credit) / fire(a, []);
        if (ratio > 1.5 + 1e-9) out.push(`R2k phase ${n} firepower ${a} ${pair.join('+')}: x${ratio.toFixed(2)}`);
      }
    }
  }
  return out;
}

for (const phase of PLAYABLE) {
  test(`R2k: no pair of Field Orders lifts value per credit past 1.5x on phase ${phase.n} (towers and the Strike)`, () => {
    expect(r2kViolations(phase)).toEqual([]);
  });
}
test('meta: R2k can fail, on a tower and on the Strike', () => {
  const p4 = PLAYABLE.find((p) => p.n === 4)!;
  const feed = CARDS['rapid-feed'].tower!;
  const orbital = CARDS['orbital-priority'].base!;
  const saved = { rate: feed.rate, recharge: orbital.strikeRecharge };
  try {
    feed.rate = 1;
    expect(r2kViolations(p4).some((v) => v.includes('pulse') && v.includes('rapid-feed'))).toBe(true);
    feed.rate = saved.rate;
    orbital.strikeRecharge = 20;
    expect(r2kViolations(p4).some((v) => v.includes('firepower') && v.includes('orbital-priority'))).toBe(true);
  } finally {
    feed.rate = saved.rate;
    orbital.strikeRecharge = saved.recharge;
  }
  expect(r2kViolations(p4)).toEqual([]);
});
