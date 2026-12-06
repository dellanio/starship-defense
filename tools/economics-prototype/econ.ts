// Advisor economics model: effective DPS per archetype for the 20 catalog towers (+ legacy arc).
import { TOWERS, ENEMIES, WAVES, DIFFICULTY, waveHpScale, CLEAR_BONUS } from 'file:///D:/projetos-pessoal/game-starship-defense/src/sim/config.ts';

type Arch = { id: string; hp: number; shield: number; armor: number; sigma: number; pack: number; radius: number; camo?: boolean; burrow?: boolean; boss?: boolean; air?: boolean };
const S = 2.4; // lane mid-campaign hp scale (P3 w6 commander ~2.7, free play w6 2.35)
const LANE: Arch[] = [
  { id: 'swarm', hp: 22 * S, shield: 0, armor: 0, sigma: 0.32, pack: 30, radius: 0.16 },
  { id: 'line', hp: 105 * S, shield: 0, armor: 1, sigma: 0.95, pack: 12, radius: 0.32 },
  { id: 'armored', hp: 380 * S, shield: 0, armor: 8, sigma: 1.4, pack: 5, radius: 0.42 },
  { id: 'shielded', hp: 150 * S, shield: 160 * S, armor: 0, sigma: 1.35, pack: 8, radius: 0.34 },
  { id: 'boss', hp: 3000, shield: 0, armor: 6, sigma: 99, pack: 1, radius: 0.8, boss: true },
  { id: 'camo', hp: 70 * S, shield: 0, armor: 0, sigma: 0.75, pack: 10, radius: 0.26, camo: true },
  { id: 'burrow', hp: 120 * S, shield: 0, armor: 2, sigma: 1.2, pack: 8, radius: 0.3, burrow: true },
];
// Siege: per-bug hp is cut by SIEGE_ENEMIES.hp and swell^-0.65 (wave 6 commander: x1.6 x1.75 x0.51), crowds denser.
const SG = 1.6 * 1.75 * 0.51;
const SIEGE: Arch[] = [
  { id: 'swarm', hp: 22 * 0.7 * SG, shield: 0, armor: 0, sigma: 0.25, pack: 60, radius: 0.16 },
  { id: 'line', hp: 105 * 0.65 * SG, shield: 0, armor: 1, sigma: 0.6, pack: 30, radius: 0.32 },
  { id: 'armored', hp: 380 * 0.65 * SG, shield: 0, armor: 8, sigma: 1.0, pack: 10, radius: 0.42 },
  { id: 'shielded', hp: 150 * 0.55 * SG, shield: 160 * 0.55 * SG, armor: 0, sigma: 0.9, pack: 15, radius: 0.34 },
  { id: 'boss', hp: 3600 * 0.4 * 1.6 * 2.4, shield: 900, armor: 5, sigma: 99, pack: 1, radius: 0.75, boss: true },
  { id: 'camo', hp: 70 * 0.65 * SG, shield: 0, armor: 0, sigma: 0.5, pack: 20, radius: 0.26, camo: true },
  { id: 'burrow', hp: 120 * 0.65 * SG, shield: 0, armor: 2, sigma: 0.8, pack: 15, radius: 0.3, burrow: true },
];

const eff = (d: number, A: number, pierce = 0) => Math.max(0.2 * d, d - A * (1 - pierce));
/** Damage that actually counts per hit: overkill on the last hit is wasted. */
const useful = (dmgEff: number, hp: number) => (dmgEff >= hp ? hp : hp / Math.ceil(hp / dmgEff));

type Ctx = { a: Arch; shieldMult: number; detect: boolean; aoe: boolean; groundOnly?: boolean };
/** Shield first (no armor), then hull: effective multiplier on time. */
function shieldAdj(a: Arch, perHitHull: number, perHitShield: number) {
  if (!a.shield) return perHitHull;
  const t = a.shield / perHitShield + a.hp / perHitHull;
  return (a.shield + a.hp) / t;
}
function visibility(a: Arch, detect: boolean, aoe: boolean, mine = false) {
  if (a.camo) return detect || mine ? 1 : aoe ? 0.5 : 0;
  if (a.burrow) return detect || mine ? 1 : 0.4;
  return 1;
}
/** Expected useful damage of one hit of raw damage d on archetype a. */
function hit(a: Arch, d: number, pierce = 0, shieldMult = 1, crit = 0, critMult = 1) {
  const one = (x: number) => shieldAdj(a, useful(eff(x, a.armor, pierce), a.hp), Math.min(x * shieldMult, a.shield + a.hp));
  return crit ? (1 - crit) * one(d) + crit * one(d * critMult) : one(d);
}
const extra = (a: Arch, len: number) => Math.min(a.pack - 1, len / a.sigma);

type Lvl = Record<string, number>;
type Tower = { id: string; n: number; name: string; tier: 'low' | 'mid' | 'high'; global?: boolean; detect?: (l: number) => boolean; levels: Lvl[]; E: (L: Lvl, a: Arch, li: number) => number; note?: string };

const radiusFracFlak = (a: Arch, shards: number) => Math.max(1, (shards * a.radius) / Math.PI);
function plasmaAvg(base: number, maxM: number, rampTime: number, hp: number, retarget = 0.15) {
  // damage rate base*min(maxM, 1 + (maxM-1) t/rampTime); integrate until hp
  let t = 0, dealt = 0; const dt = 0.01;
  while (dealt < hp && t < 200) { dealt += base * Math.min(maxM, 1 + ((maxM - 1) * t) / rampTime) * dt; t += dt; }
  return hp / (t + retarget);
}

const T: Tower[] = [];
const fromCfg = (k: keyof typeof TOWERS) => TOWERS[k].levels.map((l: any) => ({ ...l, dmg: l.damage }));

// 1 Sentinel = pulse (unchanged)
T.push({ id: 'pulse', n: 1, name: 'Sentinel HMG', tier: 'low', levels: fromCfg('pulse'),
  E: (L, a) => L.rate * hit(a, L.dmg) * visibility(a, false, false) });
// 2 Flak 360
T.push({ id: 'flak', n: 2, name: 'Flak 360', tier: 'low',
  levels: [
    { cost: 80, dmg: 12, range: 1.6, rate: 1.2, shards: 8 },
    { cost: 80, dmg: 15, range: 1.7, rate: 1.3, shards: 12 },
    { cost: 140, dmg: 19, range: 1.8, rate: 1.4, shards: 16, burn: 5, burnTime: 2 },
  ],
  E: (L, a) => {
    const g = 0.45; // share of the 8..16 rays that cross the trench: 0.3 straight, 0.45 bend, 0.6 U-bend, 0.75 siege crowd
    const inDisc = Math.min(a.pack, 1 + (2 * L.range) / a.sigma);
    const hits = Math.min(L.shards * g, inDisc * radiusFracFlak(a, L.shards));
    const burn = L.burn ? Math.min(inDisc, hits) * L.burn : 0; // true damage, refreshed
    return (L.rate * hits * hit(a, L.dmg) + burn) * visibility(a, false, true);
  }, note: 'geometry g=0.45 (bend); x0.67 on a straight, x1.33 in a U-bend' });
// 3 Disc launcher
T.push({ id: 'disc', n: 3, name: 'Magnetic disc', tier: 'low',
  levels: [
    { cost: 100, dmg: 14, range: 3.0, rate: 0.7, leg: 1.2, cap: 3, pierce: 0 },
    { cost: 100, dmg: 24, range: 3.2, rate: 0.75, leg: 1.4, cap: 4, pierce: 0 },
    { cost: 170, dmg: 40, range: 3.4, rate: 0.8, leg: 1.6, cap: 6, pierce: 0.5 },
  ],
  E: (L, a) => L.rate * 2 * Math.min(L.cap, 1 + extra(a, L.leg)) * hit(a, L.dmg, L.pierce) * visibility(a, false, true) });
// 4 Polymer / acid (control first; DoT from L2; corrosion -3 armor at L3 credited to allies separately)
T.push({ id: 'polymer', n: 4, name: 'Polymer / acid', tier: 'low',
  levels: [
    { cost: 100, dmg: 0, range: 2.8, rate: 0.8, slow: 0.45, dur: 4, splash: 0, dot: 0 },
    { cost: 100, dmg: 0, range: 3.0, rate: 0.85, slow: 0.5, dur: 4, splash: 0.6, dot: 6 },
    { cost: 170, dmg: 0, range: 3.2, rate: 0.9, slow: 0.55, dur: 4, splash: 0.8, dot: 14, corrode: 3 },
  ],
  E: (L, a) => {
    const coated = Math.min(a.pack, L.rate * L.dur * (1 + extra(a, 2 * L.splash) * 0.775));
    return coated * L.dot * visibility(a, false, true); // DoT is true damage on coated bugs (steady state)
  }, note: 'damage column = acid DoT only; slow valued in the control column' });
// 5 Cryo (unchanged)
T.push({ id: 'cryo', n: 5, name: 'Cryo emitter', tier: 'mid', levels: fromCfg('cryo'),
  E: (L, a) => L.rate * Math.min(a.pack, 1 + (2 * L.range) / a.sigma) * hit(a, L.dmg) * visibility(a, false, true) });
// 6 Howitzer = nova (unchanged)
T.push({ id: 'nova', n: 6, name: 'Howitzer', tier: 'mid', levels: fromCfg('nova'),
  E: (L, a) => L.rate * (hit(a, L.dmg) + extra(a, 2 * L.splash) * hit(a, 0.775 * L.dmg)) * visibility(a, false, true) });
// 7 Sniper = rail (unchanged; ignores armor, pierces)
T.push({ id: 'rail', n: 7, name: 'Sniper railgun', tier: 'mid', levels: fromCfg('rail'),
  E: (L, a) => L.rate * (1 + extra(a, 1.0)) * hit(a, L.dmg, 1) * visibility(a, false, false) });
// 8 Mortar
T.push({ id: 'mortar', n: 8, name: 'Mortar battery', tier: 'mid', global: true,
  levels: [
    { cost: 170, dmg: 40, range: 7, rate: 0.33, splash: 1.6, acc: 0.8 },
    { cost: 160, dmg: 70, range: 7.5, rate: 0.36, splash: 1.8, acc: 0.8 },
    { cost: 280, dmg: 120, range: 8, rate: 0.4, splash: 2.0, acc: 0.8, napalm: 10, napalmTime: 3 },
  ],
  E: (L, a) => {
    const acc = a.boss || a.id === 'armored' ? 1 : L.acc;
    const n = 1 + extra(a, 2 * L.splash);
    const shell = L.rate * acc * (hit(a, L.dmg) + extra(a, 2 * L.splash) * hit(a, 0.775 * L.dmg));
    const pool = L.napalm ? Math.min(1, L.rate * L.napalmTime) * n * 0.5 * L.napalm : 0; // half the crowd walks through the pool
    return (shell + pool) * visibility(a, false, true);
  }, note: 'shell flight 1.6 s, acc 0.8 vs moving packs' });
// 9 Vulcan
T.push({ id: 'vulcan', n: 9, name: 'Vulcan gatling', tier: 'mid',
  levels: [
    { cost: 220, dmg: 8, range: 4.0, rate: 12, pierce: 0 },
    { cost: 200, dmg: 13, range: 4.4, rate: 14, pierce: 0 },
    { cost: 360, dmg: 24, range: 4.8, rate: 16, pierce: 0.6 },
  ],
  E: (L, a) => {
    const acc = a.pack > 1 ? 0.9 : 0.8; // spread: 0.8 on target, half of the misses hit the next bug in a pack
    const spin = a.boss ? 1 : 0.85; // 2 s spin-up, spins down after 1.5 s idle
    return L.rate * acc * spin * hit(a, L.dmg, L.pierce) * visibility(a, false, false);
  } });
// 10 Drone
T.push({ id: 'drone', n: 10, name: 'Drone fighter-bomber', tier: 'mid', global: true,
  levels: [
    { cost: 240, dmg: 10, rate: 6, bomb: 45, bombEvery: 1.8, bombR: 1.0, over: 0.45, missile: 0 },
    { cost: 220, dmg: 15, rate: 7, bomb: 70, bombEvery: 1.6, bombR: 1.1, over: 0.5, missile: 0 },
    { cost: 380, dmg: 20, rate: 8, bomb: 100, bombEvery: 1.4, bombR: 1.2, over: 0.5, missile: 70, missileEvery: 2.5 },
  ],
  E: (L, a) => {
    const gun = L.rate * hit(a, L.dmg);
    const bombs = (hit(a, L.bomb) + extra(a, 2 * L.bombR) * hit(a, 0.775 * L.bomb)) / L.bombEvery;
    const missiles = L.missile ? (2 * hit(a, L.missile, 0.5)) / L.missileEvery * 0.9 : 0;
    return (L.over * (gun + bombs) + missiles) * visibility(a, false, true);
  }, note: 'over = share of the orbit spent above the trench' });
// 11 Gunship
T.push({ id: 'gunship', n: 11, name: 'Gunship', tier: 'high', global: true,
  levels: [
    { cost: 320, dmg: 14, rate: 6, pierce: 0, missile: 0 },
    { cost: 300, dmg: 20, rate: 7, pierce: 0, missile: 50, missileEvery: 3, mSplash: 0.6 },
    { cost: 520, dmg: 30, rate: 8, pierce: 0.4, missile: 90, missileEvery: 2.5, mSplash: 0.7 },
  ],
  E: (L, a) => {
    const up = 0.9;
    const guns = L.rate * hit(a, L.dmg, L.pierce);
    const m = L.missile ? (2 * (hit(a, L.missile) + extra(a, 2 * L.mSplash) * hit(a, 0.775 * L.missile))) / L.missileEvery : 0;
    return up * (guns + m) * visibility(a, false, false);
  } });
// 12 Incinerator
T.push({ id: 'incin', n: 12, name: 'Incinerator', tier: 'mid',
  levels: [
    { cost: 130, tick: 2.5, ticks: 5, len: 2.2, burn: 5, burnTime: 3 },
    { cost: 120, tick: 5, ticks: 5, len: 2.4, burn: 9, burnTime: 3 },
    { cost: 210, tick: 8, ticks: 5, len: 2.8, burn: 14, burnTime: 3, pool: 1 },
  ],
  E: (L, a) => {
    const n = 1 + extra(a, 0.7 * L.len);
    const flame = L.ticks * hit(a, L.tick, 0.5);
    return n * (flame + L.burn) * visibility(a, false, true); // burn true dmg; the 3 s tail after leaving the cone is the bonus not counted
  }, note: 'cone 50 deg; flame ticks pierce 50% armor; burn is true damage' });
// 13 Plasma lance
T.push({ id: 'plasma', n: 13, name: 'Plasma lance', tier: 'high',
  levels: [
    { cost: 380, dps: 36, maxM: 3, ramp: 4, range: 4.5, beams: 1 },
    { cost: 340, dps: 64, maxM: 3.5, ramp: 4, range: 5.0, beams: 1 },
    { cost: 560, dps: 140, maxM: 4.5, ramp: 4, range: 5.5, beams: 1 },
  ],
  E: (L, a) => {
    const hp = a.hp + a.shield;
    return plasmaAvg(L.dps, L.maxM, L.ramp, hp) * visibility(a, false, false);
  }, note: 'true damage; ramp resets on retarget (0.15 s)' });
// 14 Optical
T.push({ id: 'optical', n: 14, name: 'Optical turret', tier: 'mid', detect: () => true,
  levels: [
    { cost: 140, dmg: 8, range: 3.0, rate: 4.5, crit: 0.2, critM: 2.5 },
    { cost: 130, dmg: 12, range: 3.2, rate: 5, crit: 0.25, critM: 3 },
    { cost: 230, dmg: 18, range: 3.5, rate: 5.5, crit: 0.3, critM: 3 },
  ],
  E: (L, a) => L.rate * hit(a, L.dmg, 0, 1, L.crit, L.critM) * visibility(a, true, false) });
// 15 Tesla
T.push({ id: 'tesla', n: 15, name: 'Tesla / EMP', tier: 'mid',
  levels: [
    { cost: 190, dmg: 30, range: 2.8, rate: 0.9, chain: 5, fall: 0.8, pierce: 0.5, sh: 1.5 },
    { cost: 180, dmg: 46, range: 3.0, rate: 1.0, chain: 7, fall: 0.8, pierce: 0.5, sh: 1.5 },
    { cost: 320, dmg: 70, range: 3.2, rate: 1.1, chain: 10, fall: 0.8, pierce: 0.5, sh: 1.5 },
  ],
  E: (L, a) => {
    const k = a.sigma <= 1.7 ? Math.min(L.chain, a.pack) : 1;
    let sum = 0; for (let i = 0; i < k; i++) sum += hit(a, L.dmg * L.fall ** i, L.pierce, L.sh);
    return L.rate * sum * visibility(a, false, true);
  } });
// 16 Overclock (own acid flask only; buff in the support column)
T.push({ id: 'overclock', n: 16, name: 'Overclock / chem', tier: 'mid',
  levels: [
    { cost: 150, dmg: 10, rate: 0.5, splash: 0.8, buffRate: 0.2, buffDmg: 1, corrode: 2, max: 3 },
    { cost: 130, dmg: 16, rate: 0.55, splash: 0.9, buffRate: 0.25, buffDmg: 2, corrode: 3, max: 3 },
    { cost: 230, dmg: 24, rate: 0.6, splash: 1.0, buffRate: 0.3, buffDmg: 3, corrode: 3, max: 3 },
  ],
  E: (L, a) => L.rate * (hit(a, L.dmg) + extra(a, 2 * L.splash) * hit(a, 0.775 * L.dmg)) * visibility(a, false, true) });
// 17 Extractor (no DPS)
T.push({ id: 'extractor', n: 17, name: 'Ore extractor', tier: 'mid', levels: [
  { cost: 120, income: 30 }, { cost: 100, income: 55 }, { cost: 160, income: 85 }], E: () => 0 });
// 18 Mine seeder
T.push({ id: 'mines', n: 18, name: 'Mine seeder', tier: 'mid', detect: () => false,
  levels: [
    { cost: 130, dmg: 60, every: 2.5, max: 6, splash: 0.7, pierce: 0 },
    { cost: 120, dmg: 100, every: 2.0, max: 8, splash: 0.8, pierce: 0 },
    { cost: 210, dmg: 170, every: 1.6, max: 10, splash: 0.9, pierce: 1 },
  ],
  E: (L, a) => ((hit(a, L.dmg, L.pierce) + extra(a, 2 * L.splash) * hit(a, 0.775 * L.dmg, L.pierce)) / L.every) * visibility(a, false, true, true) });
// 19 Radar (no DPS)
T.push({ id: 'radar', n: 19, name: 'Radar HQ', tier: 'mid', levels: [
  { cost: 200, rangeUp: 0.15, rateUp: 0 }, { cost: 180, rangeUp: 0.15, rateUp: 0, vision: 1 }, { cost: 300, rangeUp: 0.2, rateUp: 0.15, vision: 1 }], E: () => 0 });
// 20 Engineer
T.push({ id: 'engineer', n: 20, name: 'Combat engineer', tier: 'mid',
  levels: [
    { cost: 160, dmg: 10, rate: 1.5, mDmg: 8, mRate: 2.5, every: 8, life: 20, max: 2 },
    { cost: 150, dmg: 14, rate: 1.6, mDmg: 11, mRate: 2.8, every: 7, life: 20, max: 3 },
    { cost: 260, dmg: 20, rate: 1.8, mDmg: 15, mRate: 3.0, every: 5, life: 20, max: 4 },
  ],
  E: (L, a) => {
    const alive = Math.min(L.max, L.life / L.every);
    return (L.rate * hit(a, L.dmg) + alive * L.mRate * hit(a, L.mDmg)) * visibility(a, false, false);
  } });
// legacy Ricochet (arc)
T.push({ id: 'arc', n: 21, name: 'Ricochet (legacy)', tier: 'mid', levels: fromCfg('arc'),
  E: (L, a) => {
    const k = a.sigma <= 1.7 ? Math.min(L.chain, a.pack) : 1;
    let sum = 0; for (let i = 0; i < k; i++) sum += hit(a, L.dmg * 0.78 ** i, 0, 2);
    return L.rate * sum * visibility(a, false, false);
  } });

const fmt = (x: number, d = 2) => x.toFixed(d).padStart(6);
function table(arches: Arch[], label: string) {
  console.log(`\n### ${label}: effective DPS per credit (cum cost) | E/slot (eff DPS) for swarm line armored shielded boss camo burrow`);
  console.log('tower L cum | ' + arches.map((a) => a.id.padStart(6)).join(' ') + ' || ' + arches.map((a) => a.id.slice(0, 5).padStart(6)).join(' '));
  for (const t of T) {
    if (t.id === 'extractor' || t.id === 'radar') continue;
    let cum = 0;
    t.levels.forEach((L, li) => {
      cum += L.cost;
      const e = arches.map((a) => t.E(L, a, li));
      console.log(`${t.id.padEnd(9)} ${li + 1} ${String(cum).padStart(4)} | ${e.map((x) => fmt(x / cum)).join(' ')} || ${e.map((x) => fmt(x, 0)).join(' ')}`);
    });
  }
}
table(LANE, 'LANE (S=2.4)');
table(SIEGE, 'SIEGE (wave 6 commander)');

// Control and support valuation
console.log('\n### Control/support equivalent DPS (D_zone = allied DPS sharing the zone)');
const Dz = 120;
for (const [name, L, s, cost, frac] of [
  ['cryo L1', 0, 0.35, 90, 1], ['cryo L2', 1, 0.45, 180, 1], ['cryo L3', 2, 0.55, 330, 1],
  ['polymer L1', 0, 0.45, 100, 0.6], ['polymer L2', 1, 0.5, 200, 0.75], ['polymer L3', 2, 0.55, 370, 0.85],
] as [string, number, number, number, number][]) {
  const overlap = 0.6;
  const v = Dz * (1 / (1 - s) - 1) * overlap * frac;
  console.log(`${name.padEnd(11)} slow ${s} coverage ${frac} -> eq ${v.toFixed(0)} dps, ${(v / cost).toFixed(2)}/cr`);
}
// corrosion: -3 armor on bulwark for a pulse L3 neighbour and pulse L1
for (const [d, r, lab] of [[11, 2.8, 'pulse L1'], [31, 4.2, 'pulse L3'], [7, 12, 'vulcan L1'], [10, 0.9 * 8 * 0.45, 'flak L1 (hits/s)']] as [number, number, string][]) {
  const before = r * eff(d, 8), after = r * eff(d, 5);
  console.log(`corrode -3 on armored, ${lab}: ${before.toFixed(1)} -> ${after.toFixed(1)} dps (x${(after / before).toFixed(2)})`);
}
// overclock value: 3 buffed towers
const oc = (rate: number, dmg: number, br: number, bd: number) => (1 + br) * ((dmg + bd) / dmg) - 1;
for (const [lab, dmg, rate] of [['pulse L2', 18, 3.4], ['flak L2 shard', 13, 1], ['vulcan L2', 12, 14], ['nova L2', 82, 0.6], ['rail L2', 290, 0.45]] as [string, number, number][]) {
  console.log(`overclock on ${lab}: L1 +${(oc(rate, dmg, 0.2, 1) * 100).toFixed(0)}%  L2 +${(oc(rate, dmg, 0.25, 2) * 100).toFixed(0)}%  L3 +${(oc(rate, dmg, 0.3, 3) * 100).toFixed(0)}%`);
}
// break-even buffed DPS for an aura of cost C and gain g at reference 0.40 dps/cr
for (const [lab, cost, g] of [['overclock L1', 150, 0.25], ['overclock L2', 280, 0.38], ['overclock L3', 510, 0.5], ['radar L1 (range .15 -> ~.10 dps)', 200, 0.1], ['radar L3 (.2 range + .15 rate)', 680, 0.28]] as [string, number, number][]) {
  console.log(`${lab}: break-even buffed DPS = ${(0.4 * cost / g).toFixed(0)}`);
}
// extractor payback
console.log('\n### Extractor');
let cum = 0;
for (const [i, L] of [{ cost: 120, income: 30 }, { cost: 100, income: 55 }, { cost: 160, income: 85 }].entries()) {
  cum += L.cost; console.log(`L${i + 1} cum ${cum} income ${L.income}/wave payback ${(cum / L.income).toFixed(1)} waves; bought at w1 of an 8-wave phase (7 paid clears): net ${7 * L.income - cum}`);
}
// mines burst stock
console.log('\n### Mines stock (burst at wave start, armored)');
const mL = T.find((t) => t.id === 'mines')!.levels;
mL.forEach((L, i) => console.log(`L${i + 1}: ${L.max} x ${L.dmg} = ${L.max * L.dmg} raw; vs armor 8 ${L.max * eff(L.dmg, 8, L.pierce)}`));

// Free-play economy check
console.log('\n### Free-play Commander cumulative credits and HP pool');
let c = DIFFICULTY.commander.credits; const out: string[] = [];
WAVES.forEach((w: any[], i: number) => {
  const wave = i + 1;
  const pool = w.reduce((s, g) => s + (ENEMIES[g.kind].hp + ENEMIES[g.kind].shield) * g.count * g.hpScale * DIFFICULTY.commander.hp * waveHpScale(wave, 'commander'), 0);
  c += w.reduce((s, g) => s + ENEMIES[g.kind].reward * g.count, 0) + CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;
  out.push(`w${wave} cum ${c} pool ${pool.toFixed(0)}`);
});
console.log(out.join(' | '));

console.log('\n### Rule checks (lane)');
const EXIST = ['pulse', 'cryo', 'nova', 'rail'];
const best: Record<string, number> = {};
for (const a of LANE) best[a.id] = Math.max(...T.filter((t) => EXIST.includes(t.id)).flatMap((t) => { let c = 0; return t.levels.map((L, i) => { c += L.cost; return t.E(L, a, i) / c; }); }));
console.log('best existing per credit:', JSON.stringify(Object.fromEntries(Object.entries(best).map(([k, v]) => [k, +v.toFixed(2)]))));
for (const t of T) {
  if (['extractor', 'radar', 'polymer', 'overclock'].includes(t.id) || EXIST.includes(t.id) || t.id === 'arc') continue;
  let c = 0; const flags: string[] = []; const tax = t.global ? 0.65 : 1;
  t.levels.forEach((L, i) => { c += L.cost; for (const a of LANE) { const v = t.E(L, a, i) / c; if (v * (1 / tax) > 1.25 * Math.max(best[a.id], 0.2)) flags.push(`L${i + 1} ${a.id} ${(v).toFixed(2)}${t.global ? '(global)' : ''}`); } });
  const top = LANE.map((a) => { let cc = 0; return Math.max(...t.levels.map((L, i) => { cc += L.cost; return t.E(L, a, i) / cc / (t.global ? 0.65 : 1); })) / Math.max(best[a.id], 0.05); });
  const niche = LANE.filter((a, i) => top[i] >= 0.9).map((a) => a.id);
  const l1 = t.levels[0]; const ratio = t.E(l1, LANE[2], 0) / Math.max(1e-9, t.E(l1, LANE[1], 0));
  console.log(`${t.id.padEnd(9)} over-cap: ${flags.join(', ') || 'none'} | niche (>=0.9x best existing): ${niche.join(',') || '-'} | L1 armored/line ${ratio.toFixed(2)}`);
}
