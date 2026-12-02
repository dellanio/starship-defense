import { TOWERS, type TowerKind } from '../sim/config.ts';
import { Builder, type ModelPart } from './kit.ts';

/**
 * What the code builds around each Meshy turret: the identification ring and the upgrade kit on its pad.
 * Colours follow docs/art-direction.md.
 */

const PI = Math.PI;
const OLIVE = 0x6b6f4c;
const OLIVE_DARK = 0x45482f;
const GUNMETAL = 0x34383c;
const BRASS = 0xc29a4a;

export interface TowerModel {
  /** Static footing. */
  base: ModelPart;
  /** Rotates toward the target. */
  head: ModelPart;
  /** Child of head; slides back on recoil. */
  barrel: ModelPart | null;
  /** Upgraded weapons are drawn a little larger. */
  levelScale: number;
}

const LEVEL_SCALE = [1, 1.07, 1.15];

/** Rank bars on the front of the pad, in brass with a stripe in the tower's colour. */
function rank(base: Builder, kind: TowerKind, level: number): void {
  // A painted ring tells the emplacements apart from the tactical camera.
  base.torus(0.455, 0.022, TOWERS[kind].color, [0, 0.018, 0]);
  base.box([0.34, 0.025, 0.07], OLIVE_DARK, [0, 0.02, 0.43]);
  for (let i = 0; i <= level; i++) {
    base.box([0.065, 0.028, 0.05], BRASS, [(i - level / 2) * 0.095, 0.045, 0.43]);
    base.box([0.065, 0.01, 0.012], TOWERS[kind].color, [(i - level / 2) * 0.095, 0.064, 0.43]);
  }
  // Sandbag corners from the second level, ammunition crates at the third.
  if (level > 0) base.radial(4, 0.46, (x, z, a) => base.box([0.2, 0.08, 0.09], 0x8a7752, [x, 0.04, z], [0, a, 0], 0.035), PI / 4);
  if (level > 1) {
    for (const side of [-1, 1]) {
      base.box([0.13, 0.11, 0.19], OLIVE, [side * 0.43, 0.065, -0.05], [0, side * 0.2, 0], 0.012);
      base.box([0.135, 0.015, 0.195], BRASS, [side * 0.43, 0.085, -0.05], [0, side * 0.2, 0], 0);
    }
    // A radio aerial on the back corner of the pad.
    base.cyl(0.022, 0.03, 0.07, 6, GUNMETAL, [0.4, 0.035, -0.4]);
    base.cyl(0.006, 0.008, 0.5, 5, GUNMETAL, [0.4, 0.32, -0.4]);
    base.box([0.03, 0.03, 0.03], BRASS, [0.4, 0.58, -0.4]);
  }
}

export function towerModel(kind: TowerKind, level: number): TowerModel {
  const base = new Builder(), head = new Builder();
  rank(base, kind, level);
  return { base: base.build(), head: head.build(), barrel: null, levelScale: LEVEL_SCALE[level] };
}
