export type TowerKind = 'pulse' | 'flak' | 'disc' | 'polymer' | 'cryo' | 'arc' | 'nova' | 'rail' | 'mortar' | 'vulcan' | 'drone' | 'incin' | 'plasma' | 'optical' | 'tesla' | 'overclock' | 'extractor' | 'radar' | 'mines' | 'engineer' | 'gunship';
export type EnemyKind = 'skitter' | 'strider' | 'mite' | 'bulwark' | 'warden' | 'leviathan' | 'ram' | 'burrower' | 'stalker' | 'spitter' | 'bloater' | 'mender' | 'howler';
export type TargetMode = 'first' | 'strong' | 'close';
export type Difficulty = 'cadet' | 'commander' | 'ace';

/** What a tower is for, in balance terms: the economics and the bots pick towers by role, never by name. */
export type Role = 'core' | 'aoe' | 'antiArmor' | 'control' | 'support' | 'economy' | 'detect' | 'global';
/** The catalog's four divisions: 1 light, 2 heavy, 3 special, 4 support. The build menu groups its cards by division. */
export type Division = 1 | 2 | 3 | 4;
/** What a tower burns, so a Field Orders card can feed one group of towers (src/sim/cards.ts). */
export type Kit = 'ballistic' | 'energy' | 'chemical';

export interface TowerLevel {
  cost: number;
  damage: number;
  range: number;
  rate: number;
  splash?: number;
  chain?: number;
  slow?: number;
  // Mechanic parameters of the catalog towers; the five legacy towers never set them (free play is pinned). Each is read by that tower's mechanic only.
  /** Shards (rays or pellets) per burst. */
  shards?: number;
  /** Damage per second of the damage-over-time effect the tower applies (true damage). */
  dot?: number;
  /** Seconds the damage-over-time effect lasts after the last application. */
  dotTime?: number;
  /** Width of a flame's cone in degrees (Incinerator), centred on the aim; its length is the range. */
  cone?: number;
  /** Armor removed from bugs the tower has coated (never below zero). */
  corrode?: number;
  /** Share (0 to 1) of armor the tower's shots ignore. */
  armorPierce?: number;
  /** Damage multiple reached after the ramp-up on one target. */
  ramp?: number;
  /** Credits paid per wave cleared. */
  income?: number;
  /** How many mines can be active at once. */
  mines?: number;
  /** How many mini-turrets can be alive at once. */
  minis?: number;
  /** Combat engineer: seconds between mini-turrets, and each mini's damage a shot, shots a second and reach. */
  miniEvery?: number;
  miniDamage?: number;
  miniRate?: number;
  miniRange?: number;
  /** Radius in tiles of the aura the tower gives to its neighbours. */
  aura?: number;
  /** Aura (Radar): range added to the towers in it, as a fraction (0.15 is +15%). */
  auraRange?: number;
  /** Aura (Radar): thermal vision, the towers in it target camouflaged and buried bugs in their own range as a detector does. */
  thermal?: boolean;
  /** Aura: rate added to the towers it lifts (a fraction), the share of armor their shots ignore, and damage added a projectile, shard or tick. */
  auraRate?: number;
  auraPierce?: number;
  auraDamage?: number;
  /** Aura: only towers of this card group take the rate and pierce part (the Radar's level 3: the ballistic towers). Absent: every fighting tower. */
  auraKit?: Kit;
  /** Aura: most towers it lifts, the strongest first (Overclock). Absent: every fighting tower in reach. */
  auraMax?: number;
  /** Seconds a bug is stunned. */
  stun?: number;
  /** The stun comes with every this-many-th discharge (missing: with none). */
  stunEvery?: number;
  /** Radius in tiles of the stun around the first bug struck. */
  stunRadius?: number;
  /** Length of the critical-hit cycle: `critHits` of every `crit` hits are critical (0 or missing: never), spread evenly through the cycle. */
  crit?: number;
  /** How many hits of each cycle are critical (missing: one, so `crit: 5` is every 5th hit). */
  critHits?: number;
  /** Damage multiple of a critical hit. */
  critMul?: number;
  /** Seconds a bug the tower hits stays visible to every tower (missing: the tower does not mark). */
  reveal?: number;
  /** Nearest distance in tiles at which the tower can shoot (missing: none). */
  minRange?: number;
  /** Aircraft (Drone): airspeed in tiles a second and the radius of the circle it flies round the strip or the reticle. */
  speed?: number;
  orbit?: number;
  /** Aircraft: damage of a bomb (its blast is `splash`) and the seconds between bombs while a bug it can see is under it. */
  bomb?: number;
  bombEvery?: number;
  /** Aircraft: homing missiles per volley (missing: none), their damage, the seconds between volleys, how far from the plane they look, the share of armor they ignore. */
  missiles?: number;
  missileDamage?: number;
  missileEvery?: number;
  missileReach?: number;
  missilePierce?: number;
  /** Seconds a lobbed round spends in the air. */
  flight?: number;
  /** Most bugs a piercing round may strike on one pass (one leg of the Disc's flight). */
  hits?: number;
}

export interface TowerSpec {
  name: string;
  role: string;
  color: number;
  /** Catalog division, for grouping in the build menu. */
  div: Division;
  /** Balance roles; the first one is the main job. */
  roles: readonly Role[];
  levels: [TowerLevel, TowerLevel, TowerLevel];
  /** Most towers of this kind a run may keep standing at once (selling one frees its slot). Absent: no limit. */
  limit?: number;
  /** Card groups (Field Orders, src/sim/cards.ts): which tower cards reach this tower. Absent: only the cards for every tower. */
  kit?: readonly Kit[];
}

export const TOWER_ORDER: TowerKind[] = ['pulse', 'cryo', 'arc', 'nova', 'rail'];

/**
 * The catalog's own order (docs/tower-catalog.md numbers): Sentinel #1, Cryo #5, Howitzer #6, Sniper #7. Ricochet is a free-play
 * classic and is not in the catalog. Each new tower is inserted at its catalog number.
 */
export const CATALOG_ORDER: TowerKind[] = ['pulse', 'flak', 'disc', 'polymer', 'cryo', 'nova', 'rail', 'mortar', 'vulcan', 'drone', 'gunship', 'incin', 'plasma', 'optical', 'tesla', 'overclock', 'extractor', 'radar', 'mines', 'engineer'];

/** Towers the player points with a reticle (`CombatSim.setAim`) instead of a target mode: the Mortar's shells, the Drone's circle. */
export const AIMED: readonly TowerKind[] = ['mortar', 'drone', 'gunship'];

/** Presentation scale: turrets are drawn larger than their model, so the muzzle numbers below are in world units, model size times this. */
export const TOWER_SCALE = 1.2;

/** Where each barrel ends: height of the muzzle above the pad and how far in front of the tower's centre. */
export const TOWER_ART: Record<TowerKind, { muzzleHeight: number; muzzleReach: number }> = {
  pulse: { muzzleHeight: 0.58, muzzleReach: 0.79 },
  // The processed model's own numbers (src/assets/towers/light/index.json: 0.536 and 0.476) times TOWER_SCALE; a tower that fires all round has no barrel, so the reach is its head.
  flak: { muzzleHeight: 0.643, muzzleReach: 0.571 },
  // index.json: 0.457 and 0.528 times TOWER_SCALE (the blade leaves the front of the launcher box).
  disc: { muzzleHeight: 0.548, muzzleReach: 0.634 },
  // index.json: 0.681 and 0.689 times TOWER_SCALE (the glob leaves the end of the recoiling muzzle tube).
  polymer: { muzzleHeight: 0.817, muzzleReach: 0.827 },
  cryo: { muzzleHeight: 0.69, muzzleReach: 0.89 },
  arc: { muzzleHeight: 0.52, muzzleReach: 0.85 },
  nova: { muzzleHeight: 0.71, muzzleReach: 0.8 },
  rail: { muzzleHeight: 0.71, muzzleReach: 0.79 },
  // heavy/index.json: 0.683 and 0.263 times TOWER_SCALE (the shell leaves the end of the tube).
  mortar: { muzzleHeight: 0.82, muzzleReach: 0.316 },
  // heavy/index.json: 0.738 and 0.725 times TOWER_SCALE (the rounds leave the end of the barrel cluster).
  vulcan: { muzzleHeight: 0.886, muzzleReach: 0.87 },
  // heavy/index.json: 0.067 and 0.52 times TOWER_SCALE (the end of the airstrip); the strip never fires, the plane does (sim/mech/drone.ts).
  drone: { muzzleHeight: 0.08, muzzleReach: 0.624 },
  // heavy/index.json: 0.079 and 0.594 times TOWER_SCALE (the edge of the heliport); the gunship fires, not the pad (sim/mech/gunship.ts).
  gunship: { muzzleHeight: 0.095, muzzleReach: 0.713 },
  // special/index.json: 0.648 and 0.687 times TOWER_SCALE (the jet leaves the nozzle).
  incin: { muzzleHeight: 0.778, muzzleReach: 0.824 },
  // special/index.json: 0.544 and 0.56 times TOWER_SCALE (no barrel: the slugs leave the widest slice of its head).
  plasma: { muzzleHeight: 0.653, muzzleReach: 0.672 },
  // special/index.json: 0.503 and 0.585 times TOWER_SCALE (the round leaves the long barrel).
  optical: { muzzleHeight: 0.604, muzzleReach: 0.702 },
  // special/index.json: 0.294 and 0.354 times TOWER_SCALE (no barrel: the arcs leave the widest slice of its coil head).
  tesla: { muzzleHeight: 0.353, muzzleReach: 0.425 },
  // special/index.json: 0.685 and 0.488 times TOWER_SCALE (it never fires; the widest slice of its head, where the boost sparks leave).
  overclock: { muzzleHeight: 0.822, muzzleReach: 0.586 },
  // support/index.json: 0.602 and 0.195 times TOWER_SCALE. It never fires; the numbers are the widest slice of its drill column, where the income sparks leave.
  extractor: { muzzleHeight: 0.722, muzzleReach: 0.234 },
  // support/index.json: 0.822 and 0.383 times TOWER_SCALE (it never fires; the widest slice of its dish, which turns as a sweep).
  radar: { muzzleHeight: 0.986, muzzleReach: 0.46 },
  // support/index.json: 0.31 and 0.683 times TOWER_SCALE (no barrel: the mines leave the widest slice of its hopper).
  mines: { muzzleHeight: 0.372, muzzleReach: 0.82 },
  // support/index.json: 0.506 and 0.381 times TOWER_SCALE (no barrel: the minis leave the widest slice of its head).
  engineer: { muzzleHeight: 0.607, muzzleReach: 0.457 },
};

export const TOWERS: Record<TowerKind, TowerSpec> = {
  pulse: {
    name: 'Sentinel', role: 'Twin machine guns against light targets', color: 0xffc457, div: 1, roles: ['core'], kit: ['ballistic'],
    levels: [
      { cost: 70, damage: 11, range: 2.6, rate: 2.8 },
      { cost: 80, damage: 18, range: 2.8, rate: 3.4 },
      { cost: 140, damage: 31, range: 3.1, rate: 4.2 },
    ],
  },
  flak: {
    name: 'Flak 360', role: 'A ring of shards: short range, hits whatever crowds around it', color: 0x8fd9a8, div: 1, roles: ['aoe'], kit: ['ballistic'],
    levels: [
      { cost: 80, damage: 12, range: 1.6, rate: 1.2, shards: 8 },
      { cost: 80, damage: 15, range: 1.7, rate: 1.3, shards: 12 },
      { cost: 140, damage: 19, range: 1.8, rate: 1.4, shards: 16, dot: 5, dotTime: 2 },
    ],
  },
  disc: {
    name: 'Disc', role: 'Throws a blade down the line and it comes back the same way', color: 0xc9d6e8, div: 1, roles: ['core'], kit: ['ballistic'],
    levels: [
      { cost: 100, damage: 14, range: 3.0, rate: 0.7, hits: 3 },
      { cost: 100, damage: 24, range: 3.2, rate: 0.75, hits: 4 },
      { cost: 170, damage: 40, range: 3.4, rate: 0.8, hits: 6, armorPierce: 0.5 },
    ],
  },
  polymer: {
    name: 'Polymer', role: 'Lobs foam that slows, then eats armor and spreads', color: 0x9be04a, div: 1, roles: ['control', 'antiArmor'], kit: ['chemical'],
    levels: [
      { cost: 100, damage: 0, range: 2.8, rate: 0.8, slow: 0.45, dotTime: 4 },
      { cost: 100, damage: 0, range: 3.0, rate: 0.85, slow: 0.5, splash: 0.6, dot: 6, dotTime: 4 },
      { cost: 170, damage: 0, range: 3.2, rate: 0.9, slow: 0.55, splash: 0.8, dot: 14, dotTime: 4, corrode: 3 },
    ],
  },
  cryo: {
    name: 'Cryo', role: 'Slows everything in its field', color: 0xa8e4ff, div: 1, roles: ['control'], kit: ['energy'],
    levels: [
      { cost: 90, damage: 5, range: 2.0, rate: 0.9, slow: 0.35 },
      { cost: 90, damage: 9, range: 2.25, rate: 1.0, slow: 0.45 },
      { cost: 150, damage: 16, range: 2.6, rate: 1.1, slow: 0.55 },
    ],
  },
  arc: {
    // Not in the catalog: division 2 only so it has a place if a menu ever groups it; free play shows five cards in one row.
    name: 'Ricochet', role: 'Bouncing slugs, double vs shields', color: 0xc9d65c, div: 2, roles: ['core'], kit: ['energy'],
    levels: [
      { cost: 120, damage: 24, range: 2.5, rate: 1.1, chain: 3 },
      { cost: 120, damage: 40, range: 2.7, rate: 1.2, chain: 4 },
      { cost: 210, damage: 66, range: 2.9, rate: 1.35, chain: 6 },
    ],
  },
  nova: {
    name: 'Artillery', role: 'Long-range shells with blast damage', color: 0xff8a3a, div: 2, roles: ['aoe', 'antiArmor'], kit: ['ballistic'],
    levels: [
      { cost: 150, damage: 46, range: 4.2, rate: 0.55, splash: 1.1 },
      { cost: 140, damage: 82, range: 4.6, rate: 0.6, splash: 1.25 },
      { cost: 250, damage: 145, range: 5.0, rate: 0.68, splash: 1.5 },
    ],
  },
  rail: {
    name: 'Piercer', role: 'Heavy slug through the line, ignores armor', color: 0xff5a4a, div: 2, roles: ['antiArmor'], kit: ['ballistic'],
    levels: [
      { cost: 200, damage: 150, range: 5.0, rate: 0.4 },
      { cost: 190, damage: 290, range: 5.6, rate: 0.45 },
      { cost: 320, damage: 560, range: 6.4, rate: 0.52 },
    ],
  },
  mortar: {
    // Catalog #8. A lob that lands 1.6 s later, aimed at the densest cluster in reach or at the player's reticle; napalm pools at level 3 (`dot` is their burn, `dotTime` how long a pool lasts).
    name: 'Mortar', role: 'Long-range lob that hits the thickest crowd, or wherever you aim it', color: 0xc77d4a, div: 2, roles: ['aoe', 'global'], kit: ['ballistic'],
    levels: [
      { cost: 170, damage: 40, range: 7, rate: 0.33, splash: 1.6, minRange: 1.5, flight: 1.6 },
      { cost: 160, damage: 70, range: 7.5, rate: 0.36, splash: 1.8, minRange: 1.5, flight: 1.6 },
      { cost: 280, damage: 120, range: 8, rate: 0.4, splash: 2.0, minRange: 1.5, flight: 1.6, dot: 10, dotTime: 3 },
    ],
  },
  vulcan: {
    // Catalog #9. A hitscan gatling: `rate` is the full-spin rate (it spins up from a quarter over 2 s and down again after 1.5 s idle, mech/vulcan.ts);
    // a round hits for certain up to 2 tiles and down to 60% at the end of the reach, on a fixed cycle, and every other miss runs into the bug beside the target.
    name: 'Vulcan', role: 'Gatling that spins up into a stream of rounds; deadly at close range', color: 0xd8b25a, div: 2, roles: ['core'], kit: ['ballistic'],
    levels: [
      { cost: 220, damage: 8, range: 4.0, rate: 12 },
      { cost: 200, damage: 13, range: 4.4, rate: 14 },
      { cost: 360, damage: 24, range: 4.8, rate: 16, armorPierce: 0.6 },
    ],
  },
  drone: {
    // Catalog #10. The tower is an airstrip; its plane circles the strip (or the reticle, anywhere on the field) `orbit` tiles out at `speed` (mech/drone.ts).
    // `damage`/`rate`/`range` are its gun, fired from the plane; bombs fall while a bug it can see is under it; level 3 adds homing missiles.
    name: 'Drone', role: 'Fighter-bomber that circles where you point it, strafing and bombing the crowd', color: 0x9aa86a, div: 2, roles: ['aoe', 'global'], kit: ['ballistic'],
    levels: [
      { cost: 240, damage: 10, range: 1.2, rate: 6, speed: 2.5, orbit: 2.5, bomb: 45, splash: 1.0, bombEvery: 1.8 },
      { cost: 220, damage: 15, range: 1.2, rate: 7, speed: 2.8, orbit: 2.5, bomb: 70, splash: 1.1, bombEvery: 1.6 },
      { cost: 380, damage: 20, range: 1.2, rate: 8, speed: 3.0, orbit: 2.5, bomb: 100, splash: 1.2, bombEvery: 1.4,
        missiles: 2, missileDamage: 70, missileEvery: 2.5, missileReach: 3, missilePierce: 0.5 },
    ],
  },
  gunship: {
    // Catalog #11 (aircraft B5). The tower is a heliport; its gunship (`Tower.craft`) flies at `speed` to the lead bug it can see and holds over it, or
    // holds over the reticle (mech/gunship.ts). Cannons `damage` `rate` times a second within `range` of the airframe; from level 2 `missiles` homing
    // missiles of `missileDamage` with a blast of `splash` every `missileEvery` seconds; level 3 cannon rounds ignore `armorPierce` of the armor.
    name: 'Gunship', role: 'Heavy gunship that hunts the lead bug, or holds where you point it, with rotary cannons and missiles', color: 0x8a9460, div: 2, roles: ['global'], kit: ['ballistic'],
    levels: [
      { cost: 320, damage: 14, range: 2.2, rate: 6, speed: 2.4 },
      { cost: 300, damage: 20, range: 2.2, rate: 7, speed: 2.6, missiles: 2, missileDamage: 50, missileEvery: 3, missileReach: 3, splash: 0.6 },
      { cost: 520, damage: 30, range: 2.2, rate: 8, speed: 2.8, missiles: 2, missileDamage: 90, missileEvery: 2.5, missileReach: 3, splash: 0.7, armorPierce: 0.4 },
    ],
  },
  plasma: {
    // Catalog #13. A continuous stream (mech/plasma.ts): `damage` is true damage a second (times `rate`, 1 at rest, so rate cards and auras lift it), multiplied by a
    // ramp that climbs from x1 to `ramp` over 4 s on the bug it holds and resets when it takes a new one, which costs 0.15 s. Aims at the strongest by default.
    name: 'Furnace', role: 'Stream of white-hot slugs that burns harder the longer it holds a bug', color: 0xf2e6d0, div: 3, roles: ['antiArmor'], kit: ['energy'],
    levels: [
      { cost: 380, damage: 36, range: 4.5, rate: 1, ramp: 3 },
      { cost: 340, damage: 64, range: 5.0, rate: 1, ramp: 3.5 },
      { cost: 560, damage: 140, range: 5.5, rate: 1, ramp: 4.5 },
    ],
  },
  incin: {
    // Catalog #12. A flame jet: a `cone`-degree cone `range` tiles long on the bug it aims at, ticking `rate` times a second on every bug inside
    // (`damage` a tick, half the armor ignored) and setting it burning (`dot` true damage a second for `dotTime` s, refreshed, never stacked).
    name: 'Incinerator', role: 'Flame jet that sets the whole crowd in front of it burning', color: 0xe8743a, div: 3, roles: ['aoe'], kit: ['chemical'],
    levels: [
      { cost: 130, damage: 2.5, range: 2.2, rate: 5, armorPierce: 0.5, dot: 5, dotTime: 3, cone: 50 },
      { cost: 120, damage: 5, range: 2.4, rate: 5, armorPierce: 0.5, dot: 9, dotTime: 3, cone: 50 },
      { cost: 210, damage: 8, range: 2.8, rate: 5, armorPierce: 0.5, dot: 14, dotTime: 3, cone: 50 },
    ],
  },
  optical: {
    // Catalog #14. Hitscan: the tracer is drawn, the damage is instant. A core gun that is also the first detector (camouflaged and buried bugs).
    name: 'Optical', role: 'Precision gun that crits on a cycle and sees hidden bugs', color: 0xeee3b0, div: 3, roles: ['core', 'detect'], kit: ['ballistic'],
    levels: [
      { cost: 140, damage: 8, range: 3.0, rate: 4.5, crit: 5, critMul: 2.5 },
      { cost: 130, damage: 12, range: 3.2, rate: 5, crit: 4, critMul: 3, reveal: 3 },
      { cost: 230, damage: 18, range: 3.5, rate: 5.5, crit: 10, critHits: 3, critMul: 3, reveal: 3 },
    ],
  },
  tesla: {
    // Catalog #15, Ricochet's successor in the campaign. An instant chain: the first strike and its hops (`chain` bugs in all, each hop 0.8 of the last, 1.5 times as hard on a shield),
    // and every `stunEvery`-th discharge is an EMP that stuns what stands within `stunRadius` of the first strike. Drawn as a dart, a wire and sparks.
    name: 'Tesla', role: 'Chain discharge that jumps through the pack and stuns it now and then', color: 0x6fd6b0, div: 3, roles: ['core'], kit: ['energy'],
    levels: [
      { cost: 190, damage: 30, range: 2.8, rate: 0.9, chain: 5, armorPierce: 0.5, stun: 0.5, stunEvery: 6, stunRadius: 1.5 },
      { cost: 180, damage: 46, range: 3.0, rate: 1.0, chain: 7, armorPierce: 0.5, stun: 0.7, stunEvery: 5, stunRadius: 1.5 },
      { cost: 320, damage: 70, range: 3.2, rate: 1.1, chain: 10, armorPierce: 0.5, stun: 1.0, stunEvery: 4, stunRadius: 1.5 },
    ],
  },
  overclock: {
    // Catalog #16. A support tower that fights: an acid flask lobbed `range` tiles (`splash` blast, `corrode` armor eaten for `dotTime` s) and an aura on up to
    // `auraMax` towers within `aura` tiles, the strongest first: `auraRate` more rate and `auraDamage` more damage (the Cryo and the Polymer the rate only).
    name: 'Overclock', role: 'Lifts the rate and damage of the three strongest towers beside it; throws acid that eats armor', color: 0xb6c84a, div: 3, roles: ['support'], kit: ['chemical'],
    levels: [
      { cost: 150, damage: 10, range: 3, rate: 0.5, splash: 0.8, corrode: 2, dotTime: 3, aura: 2, auraMax: 3, auraRate: 0.2, auraDamage: 1 },
      { cost: 130, damage: 16, range: 3, rate: 0.55, splash: 0.9, corrode: 3, dotTime: 3, aura: 2, auraMax: 3, auraRate: 0.25, auraDamage: 2 },
      { cost: 230, damage: 26, range: 3, rate: 0.6, splash: 1.0, corrode: 3, dotTime: 3, aura: 2, auraMax: 3, auraRate: 0.3, auraDamage: 3 },
    ],
  },
  extractor: {
    // Never fires, so damage, range and rate are zero: it pays `income` credits when a wave is cleared (a flat sum, no compounding), two at most.
    name: 'Extractor', role: 'Pays credits every time a wave is cleared', color: 0xd9953a, div: 4, roles: ['economy'], limit: 2,
    levels: [
      { cost: 120, damage: 0, range: 0, rate: 0, income: 30 },
      { cost: 100, damage: 0, range: 0, rate: 0, income: 55 },
      { cost: 160, damage: 0, range: 0, rate: 0, income: 85 },
    ],
  },
  radar: {
    // Catalog #19. Never fires (damage and rate are zero; `range` is its aura, for the range ring): every fighting tower within `aura` tiles gets `auraRange`
    // more range, from level 2 thermal vision, and at level 3 the ballistic towers `auraRate` more rate and `auraPierce` of the armor ignored (mech/radar.ts).
    name: 'Radar HQ', role: 'Gives the towers around it more range, and from Mk II lets them see hidden bugs', color: 0x7fb0a0, div: 4, roles: ['support'],
    levels: [
      { cost: 200, damage: 0, range: 3.0, rate: 0, aura: 3.0, auraRange: 0.15 },
      { cost: 180, damage: 0, range: 3.2, rate: 0, aura: 3.2, auraRange: 0.15, thermal: true },
      { cost: 300, damage: 0, range: 3.5, rate: 0, aura: 3.5, auraRange: 0.2, thermal: true, auraRate: 0.15, auraPierce: 0.25, auraKit: 'ballistic' },
    ],
  },
  mines: {
    // Catalog #18 (ground effects B4). Plants a mine on the road within `range` every 1 / `rate` seconds, `mines` alive at most (mech/mines.ts); a mine goes
    // off under a ground bug, hidden or buried ones too, never a flyer: `damage` in a blast of `splash` with the Howitzer's falloff. Level 1-2 mines are
    // cleared with the wave; level 3 mines stay and ignore armor (`armorPierce` 1).
    name: 'Minelayer', role: 'Plants mines on the road that go off under any ground bug, hidden or buried', color: 0xb59a5a, div: 4, roles: ['aoe'], kit: ['ballistic'],
    levels: [
      { cost: 130, damage: 60, range: 2.2, rate: 0.4, splash: 0.7, mines: 6 },
      { cost: 120, damage: 100, range: 2.2, rate: 0.5, splash: 0.8, mines: 8 },
      { cost: 210, damage: 170, range: 2.2, rate: 0.625, splash: 0.9, mines: 10, armorPierce: 1 },
    ],
  },
  engineer: {
    // Catalog #20. A carbine (`damage`, `range`, `rate`) and, while a bug is within 4 tiles, a mini-turret every `miniEvery` seconds on a free tile within
    // 2.5 that covers the road, `minis` alive at most, 20 s each; a mini shoots `miniDamage` `miniRate` times a second within `miniRange` (mech/engineer.ts).
    name: 'Engineer', role: 'A carbine, and mini-turrets it sets up beside the road while bugs come', color: 0x9c8f5a, div: 4, roles: ['core'], kit: ['ballistic'],
    levels: [
      { cost: 160, damage: 10, range: 2.8, rate: 1.5, minis: 2, miniEvery: 8, miniDamage: 8, miniRate: 2.5, miniRange: 2.2 },
      { cost: 150, damage: 14, range: 2.8, rate: 1.6, minis: 3, miniEvery: 7, miniDamage: 11, miniRate: 2.8, miniRange: 2.2 },
      { cost: 260, damage: 20, range: 2.8, rate: 1.8, minis: 4, miniEvery: 5, miniDamage: 15, miniRate: 3.0, miniRange: 2.2 },
    ],
  },
};

export interface EnemySpec {
  name: string;
  trait: string;
  hp: number;
  shield: number;
  armor: number;
  speed: number;
  reward: number;
  leak: number;
  radius: number;
  hover: number;
  /** Invisible to towers until revealed or seen by a detector. */
  camo?: boolean;
  /** Spends part of its walk underground, where only detectors and mines reach it. */
  burrow?: boolean;
  /** Has a rule of its own that runs every step (TRAITS). */
  special?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  skitter: { name: 'Scout', trait: 'Fast', hp: 42, shield: 0, armor: 0, speed: 1.75, reward: 6, leak: 1, radius: 0.24, hover: 0.3 },
  strider: { name: 'Strider', trait: 'Line unit', hp: 105, shield: 0, armor: 1, speed: 1.05, reward: 10, leak: 1, radius: 0.32, hover: 0.36 },
  mite: { name: 'Hatchling', trait: 'Swarm', hp: 22, shield: 0, armor: 0, speed: 1.45, reward: 2, leak: 1, radius: 0.16, hover: 0.18 },
  bulwark: { name: 'Bulwark', trait: 'Armored', hp: 380, shield: 0, armor: 8, speed: 0.65, reward: 24, leak: 3, radius: 0.42, hover: 0.34 },
  warden: { name: 'Flyer', trait: 'Shielded', hp: 150, shield: 160, armor: 0, speed: 0.9, reward: 18, leak: 2, radius: 0.34, hover: 0.5 },
  leviathan: { name: 'Queen', trait: 'Titan', hp: 3600, shield: 900, armor: 5, speed: 0.46, reward: 220, leak: 10, radius: 0.75, hover: 0.7 },
  // The campaign's first boss. Its fight rules (warning, charge, stun) live in combat.ts under RAM; it never leaks, it stays at the base.
  ram: { name: 'Ram', trait: 'Boss', hp: 2600, shield: 0, armor: 6, speed: 0.5, reward: 300, leak: 12, radius: 0.8, hover: 0.55 },
  // Dives and resurfaces (BURROW below): speed is the surfaced one. Underground only a detector reaches it; the siege makes it surface to bite a wall.
  burrower: { name: 'Burrower', trait: 'Burrows', hp: 120, shield: 0, armor: 2, speed: 1.1, reward: 12, leak: 1, radius: 0.3, hover: 0.1, burrow: true },
  // Notes D1: camouflaged. Only a detector picks it, unless something revealed it for a few seconds; area weapons hit it anyway.
  stalker: { name: 'Stalker', trait: 'Camouflaged', hp: 70, shield: 0, armor: 0, speed: 1.5, reward: 9, leak: 2, radius: 0.26, hover: 0.3, camo: true },
  // The survival revision (docs/superpowers/specs/2026-12-22-revisao-sobrevivencia-design.md): one new threat for each phase that had none. Their rules are in TRAITS.
  spitter: { name: 'Spitter', trait: 'Spits acid', hp: 95, shield: 0, armor: 0, speed: 0.95, reward: 11, leak: 1, radius: 0.32, hover: 0.36, special: true },
  bloater: { name: 'Broodsac', trait: 'Bursts', hp: 210, shield: 0, armor: 0, speed: 0.7, reward: 14, leak: 2, radius: 0.4, hover: 0.34 },
  mender: { name: 'Mender', trait: 'Heals', hp: 170, shield: 60, armor: 0, speed: 0.95, reward: 18, leak: 1, radius: 0.32, hover: 0.36, special: true },
  howler: { name: 'Howler', trait: 'Drives', hp: 190, shield: 0, armor: 3, speed: 1.1, reward: 18, leak: 2, radius: 0.36, hover: 0.36, special: true },
};

/** What the newer bugs do. Distances in tiles, times in seconds; heals are a share of the healed bug's full health a second. */
export const TRAITS = {
  /** In a siege it stops `range` from a structure and spits over the swarm in front; in a lane its glob jams the nearest tower for `jam` seconds. */
  spitter: { range: 2.6, every: 3.2, jam: 1.4, flight: 0.7 },
  /** Hatchlings it bursts into, and their health against an ordinary one's. */
  bloater: { brood: 3, hp: 0.6 },
  mender: { radius: 1.6, heal: 0.05 },
  howler: { radius: 1.8, haste: 0.25 },
} as const;

/** A champion: one bug of any kind made a mini boss or a boss. Its health comes from the wave; these are what every champion shares. */
export const ELITE = {
  mini: { size: 1.55, armor: 2, leak: 4, pay: 40, bite: 3 },
  boss: { size: 2.1, armor: 3, leak: 8, pay: 90, bite: 6 },
} as const;
export type EliteRank = keyof typeof ELITE;
/** A champion in a wave group: its rank and the name on its health bar. */
export interface Champion { rank: EliteRank; name: string }

/** The Burrower's cycle: seconds on the surface, seconds underground, and its walking speed below ground (a slow does not touch it there). */
export const BURROW = { surfaced: 2.0, underground: 2.5, speed: 1.5 };

export interface WaveGroup {
  kind: EnemyKind;
  count: number;
  gap: number;
  delay: number;
  hpScale: number;
  /** Lane stages with more than one trail: which one the group walks (0 or absent: the main trail; n: the stage's `paths[n - 1]`). */
  path?: number;
  /** The group is one champion (a mini boss or a boss). */
  elite?: Champion;
}

const g = (kind: EnemyKind, count: number, gap: number, delay = 0, hpScale = 1): WaveGroup => ({ kind, count, gap, delay, hpScale });

export const WAVES: WaveGroup[][] = [
  [g('skitter', 8, 0.9)],
  [g('skitter', 8, 0.7), g('strider', 4, 1.4, 4)],
  [g('mite', 24, 0.28), g('strider', 4, 1.3, 3)],
  [g('strider', 12, 0.9), g('skitter', 10, 0.5, 5)],
  [g('bulwark', 3, 2.6), g('skitter', 12, 0.55, 2)],
  [g('mite', 36, 0.22), g('strider', 10, 0.8, 4)],
  [g('warden', 7, 1.5), g('skitter', 14, 0.45, 4)],
  [g('leviathan', 1, 1, 3, 0.55), g('strider', 8, 1.2)],
  [g('bulwark', 6, 1.8), g('mite', 30, 0.22, 3)],
  [g('warden', 10, 1.1), g('strider', 14, 0.65, 3)],
  [g('skitter', 36, 0.28), g('bulwark', 5, 1.6, 4)],
  [g('mite', 60, 0.16), g('warden', 8, 1.2, 5)],
  [g('bulwark', 10, 1.2), g('warden', 8, 1.2, 2)],
  [g('strider', 24, 0.4), g('skitter', 24, 0.35, 3), g('bulwark', 8, 1.1, 7), g('warden', 8, 1.0, 9)],
  [g('warden', 8, 1.2), g('leviathan', 1, 1, 6, 0.5), g('bulwark', 6, 2.0, 12), g('mite', 40, 0.25, 16)],
];

/** `hp` scales every bug; `ramp` is how sharply health climbs towards the last waves. */
export const DIFFICULTY: Record<Difficulty, { label: string; hp: number; ramp: number; credits: number; lives: number }> = {
  cadet: { label: 'Cadet', hp: 1.1, ramp: 0.026, credits: 320, lives: 25 },
  commander: { label: 'Commander', hp: 1.2, ramp: 0.034, credits: 260, lives: 20 },
  ace: { label: 'Ace', hp: 1.2, ramp: 0.043, credits: 260, lives: 15 },
};

/** Per-wave hit point growth, tuned against the targets in tests/difficulty.spec.ts. */
export const WAVE_GROWTH = { linear: 0.1 };
export const waveHpScale = (wave: number, difficulty: Difficulty): number =>
  1 + WAVE_GROWTH.linear * (wave - 1) + DIFFICULTY[difficulty].ramp * (wave - 1) ** 2;
/** Credits paid for clearing a wave. */
export const CLEAR_BONUS = { base: 30, perWave: 5 };

export const STRIKE = { cooldown: 40, delay: 0.85, radius: 1.7, damage: 200, damagePerWave: 40, reveal: 3 };
export const SELL_REFUND = 0.7;
export const WAVE_BREAK = 16;
export const AMP_BONUS = 1.3;
