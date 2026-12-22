import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CombatSim } from '../sim/combat.ts';
import { CACHE, type CacheKind } from '../sim/dynamics.ts';

/** The supply crates the Commander walks to: a strapped box under a small lamp, and a ring on the ground that fills while he works on it. */

const MAX = 6;
const LAMP: Record<CacheKind, number> = { credits: 0xffc56b, charge: 0xff7a3c, repair: 0xa9d15c };

export class CrateView {
  readonly group = new THREE.Group();
  private readonly boxes: THREE.InstancedMesh;
  private readonly lamps: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    const box = (w: number, h: number, d: number, y: number) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
    const parts = [box(0.62, 0.34, 0.44, 0.17), box(0.1, 0.37, 0.47, 0.18).translate(-0.18, 0, 0), box(0.1, 0.37, 0.47, 0.18).translate(0.18, 0, 0), new THREE.CylinderGeometry(0.02, 0.02, 0.62, 5).translate(0.24, 0.5, -0.16)];
    this.boxes = this.make(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ color: 0x5b5a3a, roughness: 0.82, metalness: 0.25 }), 'crates');
    this.boxes.castShadow = true;
    for (const p of parts) p.dispose();
    this.lamps = this.make(new THREE.IcosahedronGeometry(0.06, 1).translate(0.24, 0.84, -0.16), new THREE.MeshBasicMaterial({ color: 0xffffff }), 'crate-lamps');
    this.rings = this.make(new THREE.RingGeometry(0.78, 0.85, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), 'crate-rings');
    this.rings.renderOrder = 5;
    this.group.visible = false;
  }

  private make(geometry: THREE.BufferGeometry, material: THREE.Material, name: string): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, MAX);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
    mesh.frustumCulled = false;
    mesh.name = name;
    this.group.add(mesh);
    return mesh;
  }

  update(sim: CombatSim, time: number): void {
    let n = 0;
    for (const crate of sim.crates) {
      if (crate.open || sim.wave < crate.wave || n >= MAX) continue;
      const turn = (crate.x * 1.7 + crate.z * 2.3) % 3;
      const put = (mesh: THREE.InstancedMesh, y: number, size: number, yaw: number) => mesh.setMatrixAt(n, this.m.compose(this.p.set(crate.x, y, crate.z), this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw), this.s.setScalar(size)));
      put(this.boxes, 0.02, 1, turn);
      put(this.lamps, 0.02, 1, turn);
      const done = Math.min(1, crate.held / CACHE.hold);
      put(this.rings, 0.05, 1 - done * 0.55 + (done ? 0 : Math.sin(time * 3) * 0.04), 0);
      this.c.setHex(LAMP[crate.kind]);
      this.rings.setColorAt(n, this.c);
      this.lamps.setColorAt(n, this.c.multiplyScalar(1.6 + Math.sin(time * 4) * 0.8));
      n++;
    }
    this.group.visible = n > 0;
    if (!n) return;
    for (const mesh of [this.boxes, this.lamps, this.rings]) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
  }

  dispose(): void { for (const mesh of [this.boxes, this.lamps, this.rings]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); } }
}
