import * as THREE from 'three';
import type { EnemyKind } from '../sim/config.ts';
import { Builder, type ModelPart } from './kit.ts';

/**
 * What sets the newer bugs apart in a black swarm: each wears another bug's body (bugModels.ts STAND_IN) and grows something of its own on it, seen from
 * the game camera before anything else is. World units, on the ground, facing +Z. Few triangles: a wave can bring twenty of each.
 */
const CHITIN = 0x2b2320, FLESH = 0x6e5b2f, ACID = 0x9fd12a, BONE = 0xb9ab86, RED = 0x8a2f1c;

const GROWTHS: Partial<Record<EnemyKind, () => ModelPart>> = {
  // Two swollen bladders of acid on its back and a snout to spit it with.
  spitter: () => {
    const b = new Builder();
    for (const s of [-1, 1]) b.orb(0.13, ACID, [s * 0.1, 0.5, -0.1], 0.55, 1, [0.9, 1, 1.35]);
    b.box([0.05, 0.1, 0.36], CHITIN, [0, 0.55, -0.1], [0, 0, 0], 0.01);
    b.cyl(0.045, 0.08, 0.22, 6, FLESH, [0, 0.42, 0.34], [1.1, 0, 0]);
    b.orb(0.04, ACID, [0, 0.46, 0.44], 0.9, 0);
    return b.build();
  },
  // A sac bigger than the bug that carries it, with the brood showing through.
  bloater: () => {
    const b = new Builder();
    b.orb(0.38, FLESH, [0, 0.52, -0.16], 0, 2, [1, 0.86, 1.15]);
    for (const [x, y, z] of [[0.2, 0.74, -0.1], [-0.16, 0.8, -0.24], [0.05, 0.86, -0.02], [0.3, 0.56, -0.3], [-0.31, 0.6, -0.08], [-0.1, 0.78, 0.04], [0.14, 0.72, -0.42]]) b.orb(0.075, ACID, [x, y, z], 0.42, 0);
    b.torus(0.36, 0.025, CHITIN, [0, 0.52, 0.02], [0, 0, 0], 0, Math.PI, 10);
    b.torus(0.35, 0.025, CHITIN, [0, 0.52, -0.34], [0, 0, 0], 0, Math.PI, 10);
    return b.build();
  },
  // A pale crown of fronds round a lamp of its own.
  mender: () => {
    const b = new Builder();
    b.radial(7, 0.14, (x, z, a) => b.cone(0.045, 0.42, 4, BONE, [x * 1.5, 0.52, z * 1.5 - 0.05], [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62]));
    b.orb(0.11, 0xe8dcae, [0, 0.5, -0.05], 0.8, 1);
    return b.build();
  },
  // A tall red crest it drives the others with, and two horns.
  howler: () => {
    const b = new Builder();
    for (let i = 0; i < 4; i++) b.wedge([[-0.07, 0], [0.09, 0], [-0.12, 0.34 - i * 0.05]], 0.03, i % 2 ? CHITIN : RED, [-0.015, 0.36, 0.14 - i * 0.14], [0, 0, 0], 0);
    for (const s of [-1, 1]) b.cone(0.04, 0.34, 5, BONE, [s * 0.13, 0.48, 0.24], [0.7, 0, s * -0.5]);
    b.orb(0.045, 0xff5a24, [0, 0.42, 0.3], 1.2, 0);
    return b.build();
  },
};

export const GROWN = Object.keys(GROWTHS) as EnemyKind[];
export const growth = (kind: EnemyKind): ModelPart => GROWTHS[kind]!();
/** Most of one kind drawn with their growth at once. */
export const GROWTH_CAPACITY = 72;
/** A growth never outlines the bug more than this many triangles (tests/bugs.spec.ts). */
export const triangles = (part: ModelPart): number => [part.hull, part.glow].reduce((n, g) => n + (g ? (g as THREE.BufferGeometry).attributes.position.count / 3 : 0), 0);
