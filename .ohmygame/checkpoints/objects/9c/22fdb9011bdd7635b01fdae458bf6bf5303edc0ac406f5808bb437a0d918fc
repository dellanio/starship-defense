import type * as THREE from 'three';
import type { Board } from '../board.ts';
import type { Materials } from '../kit.ts';
import type { Look, LookId } from '../looks.ts';
import type { LaneMap } from '../../sim/laneMap.ts';
import type { SiegeMap } from '../../sim/siege/siegeMap.ts';
import { createAsh } from './ash.ts';
import { createCity } from './city.ts';
import { createGrove } from './grove.ts';
import { createMarsh } from './marsh.ts';
import { createPlateau } from './plateau.ts';
import { createMine } from './mine.ts';
import { createNest } from './nest.ts';

/** What a biome module gets to build its scenery: the field's groups, its look and map, and what it must keep off. */
export interface BiomeContext {
  group: THREE.Group;
  /** The scene baked once into the sky cube: horizon shapes go here. */
  backdrop: THREE.Scene;
  look: Look;
  layout: 'lane' | 'siege';
  map: LaneMap | SiegeMap;
  board: Board;
  rng: () => number;
  low: boolean;
  materials: Materials;
  /** True where the game is played (see scenery/scatter.ts playable). */
  blocked: (x: number, z: number) => boolean;
}

export interface BiomeHandle {
  update(time: number, danger: number, enemies: readonly { x: number; z: number }[], camera: THREE.Camera | null): void;
  dispose(): void;
  /** Counts for the diagnostics and the tests, merged into the field's info. */
  info: Record<string, number | string>;
}

/** The scenery of each campaign look, built by the field once; the first three looks draw their own way and have none. */
export const BIOMES: Partial<Record<LookId, (ctx: BiomeContext) => BiomeHandle>> = { ash: createAsh, city: createCity, grove: createGrove, marsh: createMarsh, mine: createMine, nest: createNest, plateau: createPlateau };
