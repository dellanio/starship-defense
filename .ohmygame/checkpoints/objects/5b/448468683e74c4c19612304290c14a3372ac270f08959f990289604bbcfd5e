import * as THREE from 'three';

/**
 * With the camera lower, a tower or wall hides the tile behind it. Picking by the body of a piece
 * (a box from the ground up) lets an empty-handed tap select what the player sees.
 */
export interface PieceBox {
  id: number;
  kind: 'tower' | 'structure';
  x: number;
  z: number;
  half: number;
  height: number;
}

/** Heights of what stands on a tile, read from the models in structures.ts and towerModels.ts. */
export const PIECE_HEIGHT = { wall: 0.65, gate: 0.8, post: 1, base: 0.8, turret: 1.5 } as const;
/** Half the footprint of a piece. */
export const PIECE_HALF = 0.45;

const box = new THREE.Box3();
const point = new THREE.Vector3();

/** The nearest piece the ray passes through, or null. */
export function pickPiece(ray: THREE.Ray, boxes: readonly PieceBox[]): PieceBox | null {
  let best: PieceBox | null = null;
  let bestDistance = Infinity;
  for (const b of boxes) {
    box.min.set(b.x - b.half, 0, b.z - b.half);
    box.max.set(b.x + b.half, b.height, b.z + b.half);
    if (!ray.intersectBox(box, point)) continue;
    const d = point.distanceToSquared(ray.origin);
    if (d < bestDistance) { bestDistance = d; best = b; }
  }
  return best;
}
