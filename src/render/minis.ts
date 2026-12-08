import * as THREE from 'three';
import type { Mini } from '../sim/combat.ts';

/**
 * The Combat engineer's mini-turrets: a tripod of three dark legs, an olive box and a short barrel that turns to its target. Three instanced
 * meshes, so a full squad is three draw calls. The sim owns where they stand and where they aim (`CombatSim.minis`); this only draws them.
 * In its last two seconds a mini sinks a little, so its end can be read. A stand-in until the Kit 3 model pass.
 */
const CAPACITY = 48;

export class MiniTurrets {
  readonly group = new THREE.Group();
  private readonly legs: THREE.InstancedMesh;
  private readonly boxes: THREE.InstancedMesh;
  private readonly barrels: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c3120, metalness: 0.4, roughness: 0.6 });
    const olive = new THREE.MeshStandardMaterial({ color: 0x6f7a46, metalness: 0.45, roughness: 0.55 });
    const leg = new THREE.ConeGeometry(0.17, 0.22, 3, 1, true).translate(0, 0.11, 0);
    const box = new THREE.BoxGeometry(0.2, 0.12, 0.24).translate(0, 0.28, 0);
    const barrel = new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0.3, 0.2);
    this.legs = new THREE.InstancedMesh(leg, dark, CAPACITY);
    this.boxes = new THREE.InstancedMesh(box, olive, CAPACITY);
    this.barrels = new THREE.InstancedMesh(barrel, dark, CAPACITY);
    for (const mesh of [this.legs, this.boxes, this.barrels]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = 'minis';
      this.group.add(mesh);
    }
  }

  update(minis: readonly Mini[]): void {
    const n = Math.min(CAPACITY, minis.length);
    for (let i = 0; i < n; i++) {
      const m = minis[i];
      const sink = m.life < 2 ? (2 - m.life) * 0.06 : 0;
      this.turn.setFromAxisAngle(this.up, 0);
      this.matrix.compose(this.at.set(m.x, -sink, m.z), this.turn, this.size);
      this.legs.setMatrixAt(i, this.matrix);
      this.turn.setFromAxisAngle(this.up, m.yaw);
      this.matrix.compose(this.at, this.turn, this.size);
      this.boxes.setMatrixAt(i, this.matrix);
      this.barrels.setMatrixAt(i, this.matrix);
    }
    for (const mesh of [this.legs, this.boxes, this.barrels]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
