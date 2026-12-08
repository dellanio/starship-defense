import { CATALOG_ORDER, type WaveGroup } from './config.ts';
import { siegeGroup, type SiegeGroup } from './siege/config.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE, type LaneStage, type SiegeStage } from './stage.ts';

/**
 * The free-play "Catalog" arsenal (plan Task C1): the free lane and the free siege with every catalog tower (the twenty, no Ricochet) instead of the
 * classic five. The waves are the free waves with two changes, so the extra towers have something to do: the Stalker (hidden) and the Burrower (it
 * digs) are folded into the back half, and every third wave but the last is a breather. The classic stages are not touched (tests/lane-regression.spec.ts).
 */
/**
 * Health factor of each breather (every third wave but the last), keyed by wave index: each puts the wave's threat near 0.6 of the wave before. The
 * free waves grow fast, so the siege needs deep cuts (tests/catalog-difficulty.spec.ts checks the result).
 */
const LANE_BREATHER: Record<number, number> = { 2: 0.41, 5: 0.55, 8: 0.44, 11: 0.55 };
const SIEGE_BREATHER: Record<number, number> = { 2: 0.51, 5: 0.26, 8: 0.3 };

const laneG = (kind: WaveGroup['kind'], count: number, gap: number, delay: number, hpScale = 1): WaveGroup => ({ kind, count, gap, delay, hpScale });
/** Extra groups per lane wave (index = wave - 1), folded into waves 9-15. */
const LANE_EXTRA: Record<number, WaveGroup[]> = {
  8: [laneG('stalker', 6, 1, 6)],
  9: [laneG('burrower', 5, 1.3, 5)],
  10: [laneG('stalker', 8, 0.9, 6)],
  11: [laneG('burrower', 6, 1.2, 6)],
  12: [laneG('stalker', 8, 0.8, 4), laneG('burrower', 4, 1.4, 8)],
  13: [laneG('stalker', 10, 0.8, 10)],
  14: [laneG('stalker', 8, 0.9, 8), laneG('burrower', 6, 1.2, 12)],
};

export const catalogLaneWaves = (): WaveGroup[][] => FREE_LANE_STAGE.waves.map((wave, i) => {
  const groups = [...wave, ...(LANE_EXTRA[i] ?? [])];
  const cut = LANE_BREATHER[i];
  return cut ? groups.map((g) => ({ ...g, hpScale: g.hpScale * cut })) : groups;
});

/** Extra groups per siege wave, folded into waves 6-10 (the siege has ten). Counts are as met (the free swell is already in the free waves). */
const SIEGE_EXTRA: Record<number, SiegeGroup[]> = {
  5: [siegeGroup('E', 'burrower', 10, 0.6, 5)],
  6: [siegeGroup('S', 'stalker', 16, 0.45, 4)],
  7: [siegeGroup('W', 'burrower', 14, 0.5, 6), siegeGroup('N', 'stalker', 12, 0.5, 8)],
  8: [siegeGroup('E', 'stalker', 20, 0.4, 6), siegeGroup('S', 'burrower', 12, 0.5, 10)],
  9: [siegeGroup('W', 'stalker', 20, 0.4, 6), siegeGroup('E', 'burrower', 14, 0.5, 9)],
};

export const catalogSiegeWaves = (): SiegeGroup[][] => FREE_SIEGE_STAGE.waves.map((wave, i) => {
  const groups = [...wave, ...(SIEGE_EXTRA[i] ?? [])];
  const cut = SIEGE_BREATHER[i];
  return cut ? groups.map((g) => ({ ...g, hpScale: g.hpScale * cut })) : groups;
});

export const FREE_LANE_CATALOG: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'free-lane-catalog',
  arsenal: CATALOG_ORDER,
  waves: catalogLaneWaves(),
  // Measured with the kit players (tests/catalog-difficulty.spec.ts, ledger C1): twenty towers on the classic start credits beat the free waves easily.
  hp: { cadet: 0.5, commander: 0.42, ace: 0.49 },
};

export const FREE_SIEGE_CATALOG: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'free-siege-catalog',
  arsenal: CATALOG_ORDER,
  waves: catalogSiegeWaves(),
  // Measured with the siege bots (tests/catalog-difficulty.spec.ts, ledger C1).
  hp: { cadet: 1, commander: 1, ace: 0.85 },
};
