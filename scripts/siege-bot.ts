// A scripted siege player for tests and tuning, using only the public simulation API.
import { ENEMIES, TOWERS, type Difficulty, type TowerKind } from '../src/sim/config.ts';
import type { Side } from '../src/sim/combat.ts';
import { SOLDIER } from '../src/sim/siege/config.ts';
import { TERRAIN } from '../src/sim/dynamics.ts';
import { START, colAt, inYard, rowAt } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_SIEGE_STAGE, type Carry, type SiegeStage } from '../src/sim/stage.ts';
import { guns, pickKind, settleOffer } from './kit.ts';
import { leadSquad } from './hero.ts';
import type { CardId } from '../src/sim/cards.ts';

/** How well the `defence` plan is played, after the profiles of the lane bots. */
export const SIEGE_SKILLS = {
  /** Always the best spot, spends at once, artillery the moment it is ready. */
  expert: { spread: 0, think: 0.5, actions: 1, strike: true, scouts: true },
  /** Strong spots, a couple of seconds behind. */
  good: { spread: 0.15, think: 2, actions: 2, strike: true, scouts: true },
  /** Middling spots, slow to react, forgets the artillery. */
  casual: { spread: 0.35, think: 4, actions: 2, strike: false, scouts: false },
  /** The expert's purchases on tiles picked at random inside the wall: what the same guns are worth when the position is not chosen. */
  scatter: { spread: 1, think: 0.5, actions: 1, strike: true, scouts: true, anywhere: true },
} satisfies Record<string, { spread: number; think: number; actions: number; strike: boolean; scouts: boolean; anywhere?: boolean }>;
export type SiegeSkill = keyof typeof SIEGE_SKILLS;

/** `soldiers`: no towers, as many men as the credits allow, walls and artillery. `kit`: the `defence` plan with the towers picked by role (scripts/kit.ts) instead of cycling a list. */
export type SiegePlan = 'idle' | 'walls' | 'soldiers' | 'defence' | 'kit';

/** Tower positions inside the wall, taking turns between the four sides. */
const SPOTS: [number, number][] = [
  [12, 5], [16, 9], [12, 13], [8, 9], [9, 6], [15, 6], [15, 12], [9, 12], [10, 5], [16, 7], [14, 13], [8, 11],
  [14, 5], [16, 11], [10, 13], [8, 7], [11, 6], [13, 12], [10, 9], [14, 9],
];
const KINDS: TowerKind[] = ['pulse', 'pulse', 'pulse', 'pulse', 'nova', 'nova', 'cryo', 'arc', 'pulse', 'rail', 'arc', 'nova', 'pulse', 'cryo', 'arc', 'rail'];

const sideOf = ([col, row]: [number, number]): Side => (row <= 6 ? 'N' : row >= 12 ? 'S' : col < 12 ? 'W' : 'E');

/**
 * The `defence` plan's one concession to camouflage (K2.13): when camouflaged bugs are coming (read in the wave announced by the players who scout,
 * seen on the field by the casual one, who reacts late), the cheapest detector the
 * stage offers goes up beside the base, two of them, the one facing where the hidden bugs come from first: every hidden bug that gets through ends up
 * biting the base, and between them the two see all of it. (A detector on every side the hidden bugs come from starved the expert of guns.) Buried
 * bugs are left to the guns as before.
 */
const CORE: [number, number][] = [[12, 7], [12, 11]];
function detectorFor(sim: SiegeSim, scouts: boolean): { kind: TowerKind; spot: [number, number] } | null {
  const detectors = (Object.keys(TOWERS) as TowerKind[]).filter((k) => TOWERS[k].roles.includes('detect') && sim.canUse(k));
  if (!detectors.length) return null;
  const kind = detectors.sort((a, b) => TOWERS[a].levels[0].cost - TOWERS[b].levels[0].cost)[0];
  // Where the hidden bugs come from (as tiles): their burrows' sides in the wave announced, for a player who reads it; for one who does not, the
  // hidden bugs already on the field.
  let from: [number, number][];
  if (scouts) {
    const coming = sim.preview(Math.min(sim.canCallWave ? sim.wave : sim.wave - 1, sim.totalWaves - 1));
    const sides = new Set(coming.filter((p) => ENEMIES[p.kind].camo).map((p) => p.side as Side));
    from = [...sides].map((side) => SPOTS.slice(0, 4).find((s) => sideOf(s) === side)!);
  } else {
    from = sim.enemies.filter((e) => ENEMIES[e.kind].camo).map((e) => [colAt(e.x), rowAt(e.z)] as [number, number]);
  }
  if (!from.length) return null;
  // The one facing them first.
  const facing = (s: [number, number]) => Math.min(...from.map(([c, r]) => Math.hypot(s[0] - c, s[1] - r)));
  const core = CORE.filter(([c, r]) => !sim.towerAt(c, r) && (!sim.stage.ground || sim.canBuild(c, r))).sort((a, b) => facing(a) - facing(b))[0];
  if (core) return { kind, spot: core };
  return null;
}

/** The free spot on the side with the most bugs announced per tower already standing there, or one near the top. */
function choose(sim: SiegeSim, slip: number, scouts = true): [number, number] | undefined {
  const coming = sim.preview(Math.min(sim.canCallWave ? sim.wave : sim.wave - 1, sim.totalWaves - 1));
  let sideFor = sideOf;
  // A hole sends out one bug in three of every wave. The holes already dug are plain to see; the one marked for the next wave, to a player who scouts.
  const pits = [...sim.holes, ...(scouts && sim.holeNext ? [sim.holeNext] : [])];
  const facing = (h: { col: number; row: number }): Side => (Math.abs(h.col - 12) > Math.abs(h.row - 9) ? (h.col > 12 ? 'E' : 'W') : h.row < 9 ? 'N' : 'S');
  const all = coming.reduce((n, p) => n + p.count, 0);
  const need = (side: Side) => {
    const fromBurrow = coming.reduce((n, p) => n + (p.side === side ? p.count : 0), 0);
    const bugs = pits.length ? fromBurrow * (1 - 1 / TERRAIN.holeShare) + (pits.filter((h) => facing(h) === side).length / pits.length) * (all / TERRAIN.holeShare) : fromBurrow;
    // The detectors beside the base guard no side (they would all count as the east's).
    return (bugs + 2) / (1 + sim.towers.filter((t) => sideFor([t.col, t.row]) === side && !CORE.some(([c, r]) => t.col === c && t.row === r)).length);
  };
  // Ground that takes no gun (acid, rails, a hole) is passed over; a player who scouts also keeps off the hole marked for the next wave.
  const next = scouts ? sim.holeNext : null;
  // Where there is a second thing to defend, the bugs of the burrow nearest to it go for it: that side's guns stand round it, not behind the wall.
  const post = sim.outpost;
  let spots = SPOTS, side = sideOf;
  if (post) {
    const by = (c: number, r: number) => Math.max(Math.abs(c - post.col), Math.abs(r - post.row));
    const [mouth, from] = (Object.entries(sim.map.burrows) as [Side, { col: number; row: number }][])
      .sort((a, b) => Math.hypot(a[1].col - post.col, a[1].row - post.row) - Math.hypot(b[1].col - post.col, b[1].row - post.row))[0];
    const ring: [number, number][] = [];
    for (let r = post.row - 2; r <= post.row + 2; r++) for (let c = post.col - 2; c <= post.col + 2; c++) if (by(c, r) >= 1 && (sim.canBuild(c, r) || sim.towerAt(c, r))) ring.push([c, r]);
    ring.sort((a, b) => by(a[0], a[1]) - by(b[0], b[1]) || Math.hypot(a[0] - from.col, a[1] - from.row) - Math.hypot(b[0] - from.col, b[1] - from.row));
    // Once four guns stand behind the wall, two go beside it, whatever the next wave announces: at once for a player who scouts, and for one who
    // does not, once the first wave has been fought.
    const open = ring.filter(([c, r]) => sim.canBuild(c, r));
    if (sim.towers.length >= 4 && (scouts || post.hp < post.maxHp || sim.wave >= 1) && sim.towers.filter((t) => by(t.col, t.row) <= 2).length < 2 && open.length) return open[Math.floor(slip * Math.min(4, open.length))];
    spots = [...SPOTS.filter((s) => sideOf(s) !== mouth), ...ring.slice(0, 8)];
    side = (s) => (by(s[0], s[1]) <= 2 ? mouth : sideOf(s));
    sideFor = side;
  }
  // A spot the ground does not give (rails, acid, a hole) is traded for the free tile beside it, the one nearest the wall first.
  // Only the ground counts here: a tile a bug is standing by is tried as before and simply fails for now.
  const holed = (c: number, r: number) => [...sim.holes, ...(next ? [next] : [])].some((h) => Math.max(Math.abs(c - h.col), Math.abs(r - h.row)) <= 1);
  const free = (c: number, r: number) => !sim.towerAt(c, r) && sim.map.buildable(c, r) && !holed(c, r);
  const taken = new Set<string>();
  const stand = ([c, r]: [number, number]): [number, number] | null => {
    if (sim.towerAt(c, r)) return null;
    if (free(c, r)) return [c, r];
    const around: [number, number][] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dc || dr) around.push([c + dc, r + dr]);
    const pick = around.filter(([x, y]) => free(x, y) && !taken.has(`${x},${y}`) && inYard(x - 12, y - 9) && !SPOTS.some((s) => s[0] === x && s[1] === y))
      .sort((a, b) => Math.hypot(b[0] - 12, b[1] - 9) - Math.hypot(a[0] - 12, a[1] - 9))[0];
    if (pick) taken.add(`${pick[0]},${pick[1]}`);
    return pick ?? null;
  };
  const inRing = (s: [number, number]) => !!post && Math.max(Math.abs(s[0] - post.col), Math.abs(s[1] - post.row)) <= 2;
  const ranked = spots.map((s, i) => ({ s, i, at: inRing(s) ? (free(s[0], s[1]) ? s : null) : stand(s) }))
    .filter((x): x is { s: [number, number]; i: number; at: [number, number] } => !!x.at)
    .sort((a, b) => need(side(b.s)) - need(side(a.s)) || a.i - b.i).map((x) => x.at);
  return ranked[Math.floor(slip * ranked.length)];
}

/** How much a gun already reaching a stretch takes off what another is worth there. */
const SHARE = 1.2;
/** What the base itself counts for when every bug coming burrows under the wall. */
const DEEP = 2;
/** Four guns stand behind the wall and fewer than two beside the outpost: the next one goes there (`choose` has that rule). */
const postNeeds = (sim: SiegeSim): boolean => !!sim.outpost && sim.towers.length >= 4
  && sim.towers.filter((t) => Math.max(Math.abs(t.col - sim.outpost!.col), Math.abs(t.row - sim.outpost!.row)) <= 2).length < 2;

/**
 * The expert's tile, by the ground a gun reaches (what rankFor does for the lanes): the road of each burrow counts by the health coming down it in this
 * wave and the next, most at the wall, where the bugs stop to bite, and less where other guns already reach. The walls and the base itself count too.
 */
function reach(sim: SiegeSim, kind: TowerKind): [number, number] | undefined {
  const load: Partial<Record<Side, number>> = {};
  for (let i = Math.max(0, sim.wave - 1); i <= Math.min(sim.totalWaves - 1, sim.wave); i++) for (const p of sim.preview(i)) load[p.side as Side] = (load[p.side as Side] ?? 0) + p.count * ENEMIES[p.kind].hp;
  const all = Object.values(load).reduce((n, v) => n + v, 0) || 1;
  // What comes up inside the wall (Burrowers) is met at the base, not at the gates.
  let under = 0;
  for (let i = Math.max(0, sim.wave - 1); i <= Math.min(sim.totalWaves - 1, sim.wave); i++) for (const p of sim.preview(i)) if (ENEMIES[p.kind].burrow) under += p.count * ENEMIES[p.kind].hp;
  const points: { x: number; z: number; w: number }[] = [{ x: 0, z: 0, w: 0.5 + (DEEP * under) / all }];
  for (const [side, burrow] of Object.entries(sim.map.burrows) as [Side, { col: number; row: number }][]) {
    if (!load[side]) continue;
    const bx = burrow.col - 12, bz = burrow.row - 9, far = Math.hypot(bx, bz) || 1;
    for (let d = 2; d <= Math.min(8, far); d++) points.push({ x: (bx / far) * d, z: (bz / far) * d, w: (load[side]! / all) * (d >= 4 && d <= 6 ? 1 : 0.5) });
  }
  for (const h of [...sim.holes, ...(sim.holeNext ? [sim.holeNext] : [])]) points.push({ x: h.col - 12, z: h.row - 9, w: 0.5 });
  if (sim.outpost) points.push({ x: sim.outpost.col - 12, z: sim.outpost.row - 9, w: 0.5 });
  const covered = (x: number, z: number, c: number, r: number, range: number) => Math.hypot(x - (c - 12), z - (r - 9)) <= range;
  const worth = points.map((p) => p.w / (1 + sim.towers.reduce((n, t) => n + (covered(p.x, p.z, t.col, t.row, TOWERS[t.kind].levels[t.level].range) ? SHARE * (t.level + 1) : 0), 0)));
  const next = sim.holeNext;
  let best: [number, number] | undefined, most = -1;
  for (let r = 5; r <= 13; r++) for (let c = 8; c <= 16; c++) {
    if (!sim.canBuild(c, r) || CORE.some(([x, y]) => x === c && y === r) || (next && Math.max(Math.abs(c - next.col), Math.abs(r - next.row)) <= 1)) continue;
    const score = points.reduce((n, p, i) => n + (covered(p.x, p.z, c, r, TOWERS[kind].levels[0].range) ? worth[i] : 0), 0) - Math.hypot(c - 12, r - 9) * 0.002;
    if (score > most) { most = score; best = [c, r]; }
  }
  return best;
}

/** Any tile inside the wall that takes a gun, picked by `slip` alone. */
function yardTile(sim: SiegeSim, slip: number): [number, number] | undefined {
  const tiles: [number, number][] = [];
  for (let r = 5; r <= 13; r++) for (let c = 8; c <= 16; c++) if (sim.canBuild(c, r)) tiles.push([c, r]);
  return tiles[Math.floor(slip * tiles.length)];
}

export interface SiegeRun {
  won: boolean; wave: number; lives: number; maxLives: number; towers: number; walls: number; kills: number; minutes: number; peak: number;
  soldiers: number; soldiersLost: number;
  /** The `kit` plan only: towers built per kind. */
  built?: Record<string, number>;
  /** The `kit` plan only: bugs killed by the towers still standing at the end, per kind (a tower lost on the way takes its count with it). */
  killsBy?: Record<string, number>;
  /** With `shares`: useful damage dealt by the towers still standing at the end, per kind (rule R2j). */
  dealtBy?: Record<string, number>;
  /** With `track`: the wave count when each kind was first built (0 = before the first wave; rule 1, A1.4). */
  firstWave?: Record<string, number>;
}

export function playSiege(
  difficulty: Difficulty, plan: SiegePlan, seed: number,
  { hire = true, free = true, skill = 'expert' as SiegeSkill, stage = FREE_SIEGE_STAGE as SiegeStage, cards = undefined as readonly CardId[] | undefined, carry = undefined as Carry | undefined, shares = false, track = false, watch = undefined as ((sim: SiegeSim, tick: number) => void) | undefined } = {},
): SiegeRun {
  const how = SIEGE_SKILLS[skill];
  const anywhere = 'anywhere' in how;
  const every = Math.round(how.think * 60);
  let state = seed * 7919 + 13;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const sim = new SiegeSim(difficulty, seed, stage, carry);
  // A stage may lock towers away: the bot builds only from what it owns, keeping its order.
  let kinds = KINDS.filter((k) => sim.canUse(k));
  if (!free) sim.squad.soldiers.length = 0;
  let built = 0, peak = 0, lost = 0, stalled = 0, killsThen = 0;
  const built_: Record<string, number> = {};
  const firstWave: Record<string, number> = {};
  const defence = plan === 'defence' || plan === 'kit';
  for (let tick = 1; !sim.over && tick < 60 * 60 * 60; tick++) {
    if (plan !== 'idle' && tick % every === 1) {
      if (sim.canRepair) sim.repairAll();
      // A player who scouts sells what stands on the hole marked for the next wave before it is lost.
      const hole = how.scouts ? sim.holeNext : null;
      if (hole) for (const t of [...sim.towers]) if (Math.max(Math.abs(t.col - hole.col), Math.abs(t.row - hole.row)) <= 1) sim.sell(t.id);
      if (plan === 'soldiers' && hire) sim.hireSoldier();
      if (defence) {
        let saving = false;
        // On the redesigned ground a first gun may not get its usual spot. When bugs bite the base where no gun reaches them, anyone puts the
        // cheapest gun beside them instead of saving for the next one on the list.
        if (stage.ground && !anywhere) {
          const biter = sim.enemies.find((e) => e.alive && e.attacking && sim.atBase(e) && !sim.towers.some((t) => Math.hypot(t.x - e.x, t.z - e.z) <= TOWERS[t.kind].levels[t.level].range));
          const cheap = biter ? [...kinds].sort((a, b) => TOWERS[a].levels[0].cost - TOWERS[b].levels[0].cost)[0] : undefined;
          // With no credits for it, the gun farthest from them is sold first.
          if (biter && cheap && sim.credits < TOWERS[cheap].levels[0].cost && sim.towers.length) {
            const far = [...sim.towers].sort((a, b) => Math.hypot(b.x - biter.x, b.z - biter.z) - Math.hypot(a.x - biter.x, a.z - biter.z))[0];
            sim.sell(far.id);
          }
          if (biter && cheap && sim.credits >= TOWERS[cheap].levels[0].cost) {
            const tiles: [number, number][] = [];
            for (let r = 5; r <= 13; r++) for (let c = 8; c <= 16; c++) if (sim.canBuild(c, r)) tiles.push([c, r]);
            const at = tiles.sort((a, b) => Math.hypot(a[0] - 12 - biter.x, a[1] - 9 - biter.z) - Math.hypot(b[0] - 12 - biter.x, b[1] - 9 - biter.z))[0];
            if (at && sim.place(cheap, at[0], at[1])) { built_[cheap] = (built_[cheap] ?? 0) + 1; firstWave[cheap] ??= sim.wave; }
          }
        }
        // The same when the base is bitten and nothing has died for eight seconds while the credits wait for a dearer gun (a detector the
        // hidden bugs call for, say): no one watches that; the gun farthest from the bite is sold to pay for it.
        if (stage.ground && !anywhere) {
          const biting = sim.enemies.find((e) => e.alive && e.attacking && sim.atBase(e));
          stalled = biting && sim.kills === killsThen ? stalled + every : 0;
          killsThen = sim.kills;
          if (biting && stalled >= 8 * 60) {
            // Hidden bugs want a detector beside them; anything else, the cheapest gun.
            const hidden = (biting.camo && biting.reveal <= 0) || biting.underground;
            const pool = (hidden ? (Object.keys(TOWERS) as TowerKind[]).filter((k) => TOWERS[k].roles.includes('detect') && sim.canUse(k)) : [...kinds]);
            const want = pool.sort((a, b) => TOWERS[a].levels[0].cost - TOWERS[b].levels[0].cost)[0];
            if (want && sim.credits < TOWERS[want].levels[0].cost && sim.towers.length > 1) {
              const far = sim.towers.filter((t) => !TOWERS[t.kind].roles.includes('detect'))
                .sort((a, b) => Math.hypot(b.x - biting.x, b.z - biting.z) - Math.hypot(a.x - biting.x, a.z - biting.z))[0];
              if (far) sim.sell(far.id);
            }
            if (want && sim.credits >= TOWERS[want].levels[0].cost) {
              const tiles: [number, number][] = [];
              for (let r = 5; r <= 13; r++) for (let c = 8; c <= 16; c++) if (sim.canBuild(c, r)) tiles.push([c, r]);
              const at = tiles.sort((a, b) => Math.hypot(a[0] - 12 - biting.x, a[1] - 9 - biting.z) - Math.hypot(b[0] - 12 - biting.x, b[1] - 9 - biting.z))[0];
              if (at && sim.place(want, at[0], at[1])) { built_[want] = (built_[want] ?? 0) + 1; firstWave[want] ??= sim.wave; stalled = 0; }
            }
          }
        }
        for (let n = 0; n < how.actions; n++) {
          const watch = plan === 'defence' && !anywhere ? detectorFor(sim, how.scouts) : null;
          if (watch) {
            if (sim.place(watch.kind, watch.spot[0], watch.spot[1])) { built_[watch.kind] = (built_[watch.kind] ?? 0) + 1; firstWave[watch.kind] ??= sim.wave; continue; }
            if (sim.credits < TOWERS[watch.kind].levels[0].cost) { saving = true; break; }
          }
          // The kit plan builds what its roles ask for, and a detector it needs is built past the tower cap of the wave.
          const choice = plan === 'kit' ? pickKind(sim) : null;
          const kind = plan === 'kit' ? choice?.kind : kinds[built % kinds.length];
          const spot = anywhere ? yardTile(sim, random()) : skill === 'expert' && kind && sim.stage.ground && !postNeeds(sim) ? reach(sim, kind) : choose(sim, how.spread ? random() * how.spread : 0, how.scouts);
          const line = plan === 'kit' ? guns(sim) : sim.towers;
          const open = !!spot && (line.length < Math.min(SPOTS.length, 5 + sim.wave * 2) || !!choice?.urgent);
          if (open) {
            if (kind && sim.place(kind, spot[0], spot[1])) { built++; built_[kind] = (built_[kind] ?? 0) + 1; firstWave[kind] ??= sim.wave; }
          } else {
            const next = line.filter((t) => sim.upgradeCost(t) !== null).sort((a, b) => a.level - b.level || (a.vet ?? 0) - (b.vet ?? 0) || b.kills - a.kills)[0];
            if (next) sim.upgrade(next.id);
          }
        }
        // Men come out of what is left once a first line of towers stands.
        if (hire && !saving && sim.towers.length >= 6 && sim.credits >= SOLDIER.cost) sim.hireSoldier();
      }
      // Reinforce the weak pieces, gates first, with whatever is left over.
      if (sim.canRepair && (!defence || sim.credits > 120)) {
        const weak = START.filter((s) => sim.structureAt(s.col, s.row)?.starting).sort((a, b) => (a.kind === 'gate' ? 0 : 1) - (b.kind === 'gate' ? 0 : 1))[0];
        if (weak) sim.placeWall(weak.col, weak.row);
      }
    }
    const aims = sim.strikeEnabled && (plan === 'soldiers' || (defence && how.strike));
    if (aims && tick % Math.max(30, every) === 0 && sim.strikeCooldown === 0 && sim.enemies.length) {
      // The artillery goes on whatever is biting the base; otherwise on the front of a big pack.
      const near = [...sim.enemies].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
      // A boss winding up comes first: a strike breaks its blow.
      const target = near.find((e) => e.blow?.phase === 'warn') ?? (near[0].attacking && Math.hypot(near[0].x, near[0].z) < 2.6 ? near[0] : near.length >= 10 ? near[4] : null);
      if (target) sim.strike(target.x, target.z);
    }
    if (defence && how.strike && tick % 30 === 0) leadSquad(sim, !anywhere);
    // Ten seconds to prepare before the first wave; later ones start on their own.
    if (sim.phase === 'ready' && tick > 600) sim.callWave();
    // A Field Orders offer is settled at once; a lent tower joins the build cycle where it stands in it.
    if (settleOffer(sim, cards)) kinds = KINDS.filter((k) => sim.canUse(k));
    sim.step(1 / 60);
    watch?.(sim, tick);
    peak = Math.max(peak, sim.enemies.length);
    for (const e of sim.events) if (e.type === 'soldier' && e.op === 'down') lost++;
    sim.events.length = 0;
  }
  return {
    won: sim.phase === 'won', wave: sim.wave, lives: sim.lives, maxLives: sim.maxLives, towers: sim.towers.length,
    walls: sim.structures.filter((s) => s.kind !== 'tower').length, kills: sim.kills, minutes: sim.time / 60, peak,
    soldiers: sim.squad.soldiers.length, soldiersLost: lost,
    ...(track ? { firstWave } : {}),
    ...(shares ? { dealtBy: sim.towers.reduce<Record<string, number>>((by, t) => { by[t.kind] = (by[t.kind] ?? 0) + (t.dealt ?? 0); return by; }, {}) } : {}),
    ...(plan === 'kit' ? { built: built_, killsBy: sim.towers.reduce<Record<string, number>>((by, t) => { by[t.kind] = (by[t.kind] ?? 0) + t.kills; return by; }, {}) } : {}),
  };
}
