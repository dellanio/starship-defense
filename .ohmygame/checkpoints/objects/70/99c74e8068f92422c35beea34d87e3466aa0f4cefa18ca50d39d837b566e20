import * as THREE from 'three';
import type { Mine } from '../sim/combat.ts';

/**
 * The Mine seeder's mines: a squat olive casing with a pressure plate, half sunk in the road, and a small amber lamp that blinks slowly
 * (a level-3 mine blinks faster). Two instanced meshes, so a full field is two draw calls. The sim owns where they are (`CombatSim.mines`);
 * this only draws them, and a spent mine is gone the frame it goes off. A stand-in until the Kit 3 model pass.
 */
const CAPACITY = 96;

export class MineField {
  readonly group = new THREE.Group();
  private readonly casings: THREE.InstancedMesh;
  private readonly lamps: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private time = 0;

  constructor() {
    const body = new THREE.CylinderGeometry(0.15, 0.18, 0.07, 14);
    const casing = new THREE.MeshStandardMaterial({ color: 0x5c6236, metalness: 0.5, roughness: 0.6 });
    this.casings = new THREE.InstancedMesh(body, casing, CAPACITY);
    const lamp = new THREE.SphereGeometry(0.03, 8, 6);
    const glow = new THREE.MeshStandardMaterial({ color: 0x3a2a10, emissive: 0xd88a2a, emissiveIntensity: 0.9 });
    this.lamps = new THREE.InstancedMesh(lamp, glow, CAPACITY);
    for (const mesh of [this.casings, this.lamps]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = 'mines';
    }
    this.casings.receiveShadow = true;
    this.group.add(this.casings, this.lamps);
  }

  update(mines: readonly Mine[], dt: number): void {
    this.time += dt;
    const n = Math.min(CAPACITY, mines.length);
    for (let i = 0; i < n; i++) {
      const m = mines[i];
      this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (m.id % 7) * 0.9);
      this.matrix.compose(this.at.set(m.x, 0.03, m.z), this.turn, this.size.set(1, 1, 1));
      this.casings.setMatrixAt(i, this.matrix);
      // The lamp blinks: on for a fifth of its period, each mine out of step with the next.
      const period = m.level >= 2 ? 0.6 : 1.2;
      const on = ((this.time + m.id * 0.37) % period) < period * 0.2;
      this.matrix.compose(this.at.set(m.x + 0.07, 0.08, m.z), this.turn, this.size.setScalar(on ? 1 : 0.35));
      this.lamps.setMatrixAt(i, this.matrix);
    }
    for (const mesh of [this.casings, this.lamps]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
