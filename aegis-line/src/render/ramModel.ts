import * as THREE from 'three';
import { RAM, type Enemy } from '../sim/combat.ts';
import { Builder, type Materials, type ModelPart } from './kit.ts';

/**
 * The Ram, the first boss: an armoured beetle with a skull like a battering ram. This is the code-built stand-in, a few
 * thousand triangles in five parts so the pose code can move them: body, head, two dorsal plates and six legs. The final
 * Meshy model replaces the geometry and keeps the same hooks (see docs/campaign-1b-ledger.md).
 *
 * The beetle faces +Z; limbs extend along their local +X like the swarm's.
 */

const PI = Math.PI;
const CHITIN = 0x241915, CHITIN_LIGHT = 0x3b2c27, PLATE = 0x4c4d55, PLATE_EDGE = 0xb98f43, BONE = 0xd2c4a0, EYE = 0xff6a2a;

/** Where the head pivots on the body and where the plates hinge on the back. */
export const RAM_HEAD_AT: [number, number, number] = [0, 0.66, 0.92];
export const RAM_PLATE_AT: [number, number, number] = [0.06, 1.1, -0.1];
/** Hip of each leg: x side, z along the body, and the leg's own phase in the gait. */
const HIPS: { x: number; z: number; side: number; phase: number }[] = [];
for (const [i, z] of [0.62, 0.02, -0.58].entries()) for (const side of [1, -1]) HIPS.push({ x: 0.56 * side, z, side, phase: (i % 2 === 0 ? 0 : PI) + (side > 0 ? 0 : PI) });

export interface RamParts { body: ModelPart; head: ModelPart; plate: ModelPart; leg: ModelPart }

export function ramParts(): RamParts {
  const body = new Builder();
  body.orb(0.78, CHITIN_LIGHT, [0, 0.72, -0.05], 0, 2, [1.0, 0.62, 1.5]);
  body.orb(0.64, CHITIN, [0, 0.62, -0.98], 0, 2, [1.0, 0.72, 1.15]);
  body.box([1.1, 0.16, 1.9], 0x1c110d, [0, 0.36, -0.3], [0, 0, 0], 0.04);
  body.torus(0.55, 0.07, PLATE_EDGE, [0, 0.7, 0.72], [0, 0, 0], 0, PI * 2, 14);
  for (const [x, z] of [[-0.3, -1.55], [0.3, -1.55], [0, -1.7]]) body.cone(0.1, 0.42, 6, BONE, [x, 0.78, z], [-PI / 2 - 0.3, 0, 0]);
  // Riveted collar plates around the neck.
  for (const side of [1, -1]) body.box([0.22, 0.4, 0.5], PLATE, [0.52 * side, 0.85, 0.5], [0, 0, 0.2 * side], 0.03);

  const head = new Builder();
  head.orb(0.46, CHITIN_LIGHT, [0, 0, 0.28], 0, 2, [1.0, 0.82, 1.1]);
  head.box([1.0, 0.2, 0.6], PLATE, [0, 0.3, 0.28], [0.1, 0, 0], 0.05);
  head.box([0.5, 0.14, 0.3], PLATE_EDGE, [0, 0.1, 0.78], [0.1, 0, 0], 0.04);
  // The battering horns: two thick spikes sweeping forward.
  for (const side of [1, -1]) {
    head.cone(0.17, 0.95, 7, BONE, [0.3 * side, 0.12, 0.78], [PI / 2 - 0.25, 0, -0.18 * side]);
    head.cone(0.09, 0.45, 6, BONE, [0.52 * side, 0.34, 0.5], [PI / 2 - 0.9, 0, -0.5 * side]);
    head.orb(0.075, EYE, [0.22 * side, 0.16, 0.66], 2.6, 1);
  }

  const plate = new Builder();
  plate.box([0.72, 0.13, 1.75], PLATE, [0.36, 0, 0], [0, 0, 0], 0.045);
  plate.box([0.1, 0.1, 1.7], PLATE_EDGE, [0.72, -0.01, 0], [0, 0, 0], 0.03);
  for (const z of [-0.6, 0, 0.6]) plate.box([0.62, 0.07, 0.09], PLATE_EDGE, [0.36, 0.09, z], [0, 0, 0], 0.02);

  // A leg: thigh up and out, shin down to the foot, along +X from the hip.
  const leg = new Builder();
  leg.cyl(0.07, 0.09, 0.62, 6, CHITIN_LIGHT, [0.275, 0.14, 0], [0, 0, 0.47 - PI / 2]);
  leg.orb(0.1, PLATE, [0.55, 0.28, 0], 0, 1);
  leg.cyl(0.04, 0.075, 0.97, 6, CHITIN, [0.8, -0.135, 0], [0, 0, -1.027 - PI / 2]);
  leg.cone(0.07, 0.2, 5, BONE, [1.07, -0.6, 0], [0, 0, PI]);
  return { body: body.build(), head: head.build(), plate: plate.build(), leg: leg.build() };
}

/** One Ram on the field, posed from its simulation state; hidden while none is alive. */
export class RamModel {
  readonly group = new THREE.Group();
  private readonly hull: THREE.MeshStandardMaterial;
  private readonly glow: THREE.Material;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly plates: THREE.Group[] = [];
  private readonly legs: THREE.Group[] = [];
  /** 0 plates closed, 1 lifted: eased towards the armor state so they pop and settle rather than snap. */
  private lift = 0;
  private last = 0;

  constructor(materials: Materials) {
    // Own copy of the hull material: the flash and the frost tint it, and the swarm must not see that.
    this.hull = materials.hull.clone();
    this.glow = materials.glow;
    const parts = ramParts();
    const meshes = (part: ModelPart, parent: THREE.Object3D, shadows = true) => {
      const g = new THREE.Group();
      for (const [geometry, material] of [[part.hull, this.hull], [part.glow, this.glow]] as const) {
        if (!geometry) continue;
        this.geometries.push(geometry);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = shadows && material === this.hull;
        mesh.receiveShadow = material === this.hull;
        mesh.frustumCulled = false;
        g.add(mesh);
      }
      parent.add(g);
      return g;
    };
    meshes(parts.body, this.torso);
    const head = meshes(parts.head, this.head);
    head.position.set(0, 0, 0);
    this.head.position.set(...RAM_HEAD_AT);
    this.torso.add(this.head);
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(RAM_PLATE_AT[0] * side, RAM_PLATE_AT[1], RAM_PLATE_AT[2]);
      // The second plate is the first one mirrored (three.js flips the winding of a negative scale by itself).
      const g = meshes(parts.plate, pivot);
      if (side < 0) g.scale.x = -1;
      this.torso.add(pivot);
      this.plates.push(pivot);
    }
    for (const hip of HIPS) {
      const joint = new THREE.Group();
      joint.position.set(hip.x, 0.62, hip.z);
      joint.rotation.order = 'YXZ';
      meshes(parts.leg, joint, false);
      this.torso.add(joint);
      this.legs.push(joint);
    }
    this.group.add(this.torso);
    this.group.visible = false;
  }

  /** Called once per frame before any pose: hides the Ram until it is posed again. */
  begin(): void { this.group.visible = false; }

  pose(e: Enemy, time: number, appear = 1): void {
    const b = e.boss!;
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    this.group.visible = true;
    this.group.position.set(e.x, 0, e.z);
    this.group.rotation.set(0, Math.atan2(e.dx, e.dz), 0);
    this.group.scale.setScalar(Math.max(0.05, appear) * 1.3);

    let crouch = 0, shake = 0, lean = 0, roll = 0, headPitch = 0, headYaw = 0, stride = e.dist * 3.4, swing = 1, lift = 0;
    switch (b.phase) {
      case 'walk':
        headPitch = Math.sin(time * 2 + e.id) * 0.05;
        break;
      case 'warn': {
        // Digs in and lowers its horns at the stretch it is about to run; the shaking grows towards the charge.
        const k = 1 - Math.max(0, b.timer) / RAM.warn;
        crouch = 0.1 * Math.min(1, k * 4);
        shake = (0.012 + 0.03 * k) * Math.sin(time * 55);
        headPitch = 0.6 * Math.min(1, k * 3);
        swing = 0.25;
        stride = 0;
        break;
      }
      case 'charge':
        lean = 0.1;
        headPitch = -0.12;
        swing = 1.6;
        stride = e.dist * 7;
        break;
      case 'stun':
        roll = Math.sin(time * 7) * 0.08;
        headPitch = 0.4 + Math.sin(time * 9) * 0.12;
        headYaw = Math.sin(time * 5.5) * 0.35;
        swing = 0.1;
        stride = 0;
        crouch = 0.06;
        lift = 1;
        break;
      case 'base': {
        // Pounding the bunker door: the head comes down on the beat.
        const hit = Math.max(0, Math.sin(time * 5));
        headPitch = 0.1 + hit * hit * 0.7;
        lean = 0.04 * hit;
        swing = 0.2;
        stride = 0;
        break;
      }
    }
    this.lift += ((b.armorOff ? 1 : lift) - this.lift) * Math.min(1, dt * 10);
    const bob = b.phase === 'walk' || b.phase === 'charge' ? Math.abs(Math.sin(stride)) * 0.03 : 0;
    this.torso.position.set(shake, bob - crouch, 0);
    this.torso.rotation.set(lean, 0, roll + shake * 0.5);
    this.head.rotation.set(headPitch, headYaw, 0);
    // The plates hinge outwards when the armor is off.
    this.plates.forEach((plate, i) => {
      const side = i === 0 ? 1 : -1;
      plate.rotation.set(0, 0, -side * this.lift * 0.55);
      plate.position.y = RAM_PLATE_AT[1] + this.lift * 0.16;
    });
    this.legs.forEach((leg, i) => {
      const hip = HIPS[i];
      const s = stride + hip.phase;
      const splay = b.phase === 'stun' ? 0.18 : b.phase === 'warn' ? 0.12 : 0;
      // Right legs reach along +X; left legs are turned half a circle and swing the other way.
      leg.rotation.set(0, (hip.side > 0 ? 0 : PI) + hip.side * (Math.sin(s) * 0.34 * swing + splay), Math.max(0, -Math.cos(s)) * 0.4 * Math.min(1, swing));
    });
    // Hit flash, frost and rage tint the whole hull.
    const flash = e.hitFlash * 0.5;
    const rage = b.enraged ? 0.14 + 0.08 * Math.sin(time * 6) : 0;
    this.hull.emissive.setRGB(flash + rage + e.slow * 0.05, flash * 0.55 + e.slow * 0.2, flash * 0.35 + e.slow * 0.45);
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.hull.dispose();
    this.group.removeFromParent();
  }
}
