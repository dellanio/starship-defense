import type { TowerMechanic } from './index.ts';

/**
 * The Ore extractor never fires: it has no step of its own, and it pays out when the sim announces a cleared wave, a flat `income` per
 * extractor standing (no interest, no bank). Two at most can stand (`TOWERS.extractor.limit`).
 */
export const extractor: TowerMechanic = {
  step() {},
  clear(sim, tower, stats) {
    sim.pay(tower, stats.income ?? 0);
  },
};
