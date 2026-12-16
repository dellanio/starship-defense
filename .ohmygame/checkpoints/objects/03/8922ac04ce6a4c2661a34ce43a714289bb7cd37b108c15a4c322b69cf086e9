import * as THREE from 'three';
import { tileX, tileZ } from '../sim/siege/map.ts';
import type { SiegeSim } from '../sim/siege/siege.ts';
import { HealthBars } from './healthBars.ts';
import { Builder, type Materials } from './kit.ts';

/**
 * What the redesigned sieges put on the field while a run is played: the holes the swarm digs and the mark of the next one, the survivors'
 * transport and the street it will take, and the health of the transport and of the pump.
 */
export class SiegeFx {
  readonly group = new THREE.Group();
  private readonly pits: THREE.InstancedMesh;
  private readonly rims: THREE.InstancedMesh;
  private readonly warn: THREE.Mesh;
  private readonly trail: THREE.InstancedMesh;
  private readonly truck: THREE.Group;
  private readonly bars = new HealthBars(2, 0.9, 0.1);
  private readonly m = new THREE.Matrix4();
  private barsOn = true;
  private dug = -1;
  private trailKey = '';
  /** Read by the diagnostics. */
  readonly info = { holes: 0, warning: false, convoy: false, trail: 0 };

  constructor(materials: Materials) {
    const dark = new THREE.MeshBasicMaterial({ color: 0x060504 });
    this.pits = new THREE.InstancedMesh(new THREE.CircleGeometry(1.25, 20).rotateX(-Math.PI / 2), dark, 4);
    const rim = new Builder();
    rim.radial(11, 1.3, (x, z, a) => rim.box([0.5, 0.2, 0.3], 0x3a2f26, [x, 0.08, z], [0.2, -a, 0.25], 0.03));
    const rimPart = rim.build();
    this.rims = new THREE.InstancedMesh(rimPart.hull!, materials.hull, 4);
    this.pits.count = this.rims.count = 0;
    this.pits.renderOrder = 2;
    this.warn = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.5, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xd98a1c, transparent: true, opacity: 0.6, depthWrite: false }));
    this.warn.renderOrder = 8;
    this.warn.visible = false;
    this.trail = new THREE.InstancedMesh(new THREE.CircleGeometry(0.09, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe6dcc0, transparent: true, opacity: 0.6, depthWrite: false }), 96);
    this.trail.count = 0;
    this.trail.renderOrder = 8;
    // The transport: an olive truck with a canvas back, drawn nose towards +x.
    const b = new Builder();
    b.box([0.62, 0.1, 0.34], 0x2c2e26, [0, 0.16, 0], [0, 0, 0], 0.01);
    b.box([0.2, 0.2, 0.32], 0x4d5a34, [0.2, 0.31, 0], [0, 0, 0], 0.03);
    b.box([0.07, 0.09, 0.28], 0x1a1d18, [0.285, 0.34, 0], [0, 0, 0], 0);
    b.box([0.38, 0.24, 0.34], 0x6b6a4c, [-0.11, 0.33, 0], [0, 0, 0], 0.05);
    for (const x of [-0.2, 0.2]) for (const z of [-0.17, 0.17]) b.cyl(0.09, 0.09, 0.07, 10, 0x121210, [x, 0.09, z], [Math.PI / 2, 0, 0]);
    const part = b.build();
    this.truck = new THREE.Group();
    const body = new THREE.Mesh(part.hull!, materials.hull);
    body.castShadow = true;
    this.truck.add(body);
    this.truck.visible = false;
    this.group.add(this.pits, this.rims, this.warn, this.trail, this.truck, this.bars.mesh);
  }

  setBarsVisible(on: boolean): void { this.barsOn = on; }

  update(sim: SiegeSim, time: number): void {
    if (sim.holes.length !== this.dug) {
      this.dug = sim.holes.length;
      sim.holes.forEach((h, i) => {
        this.pits.setMatrixAt(i, this.m.makeTranslation(tileX(h.col), 0.06, tileZ(h.row)));
        this.rims.setMatrixAt(i, this.m.makeRotationY(i * 1.7).setPosition(tileX(h.col), 0, tileZ(h.row)));
      });
      this.pits.count = this.rims.count = this.dug;
      this.pits.instanceMatrix.needsUpdate = this.rims.instanceMatrix.needsUpdate = true;
    }
    const next = sim.holeNext;
    this.warn.visible = !!next;
    if (next) {
      this.warn.position.set(tileX(next.col), 0.1, tileZ(next.row));
      (this.warn.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
    }
    // The street of the transport that sets out with the next wave, or of the one driving now.
    // The same dots show the way the Queen will take, the wave before she comes.
    const queen = sim.convoy || sim.escortNext ? null : sim.queenPath;
    const route = sim.convoy ? sim.convoy.route.slice(Math.max(0, sim.convoy.leg - 1)) : sim.escortNext ?? queen;
    const key = route ? `${route.length}:${route[0].col},${route[0].row}:${sim.convoy ? sim.convoy.leg : queen ? `queen${sim.revision}:${queen.map((t) => t.col + t.row * 32).join('.')}` : 'next'}` : '';
    if (key !== this.trailKey) {
      this.trailKey = key;
      let n = 0;
      if (route) for (let i = 0; i < route.length - 1; i++) {
        const a = route[i], b = route[i + 1], steps = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row)) * 2;
        for (let s = 0; s < steps && n < 96; s++) this.trail.setMatrixAt(n++, this.m.makeTranslation(tileX(a.col + ((b.col - a.col) * s) / steps), 0.1, tileZ(a.row + ((b.row - a.row) * s) / steps)));
      }
      this.trail.count = n;
      this.trail.instanceMatrix.needsUpdate = true;
    }
    (this.trail.material as THREE.MeshBasicMaterial).color.setHex(queen ? 0xd9541c : 0xe6dcc0);
    (this.trail.material as THREE.MeshBasicMaterial).opacity = sim.convoy ? 0.3 : 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
    const c = sim.convoy;
    this.truck.visible = !!c;
    if (c) {
      this.truck.position.set(c.x, 0, c.z);
      this.truck.rotation.y = Math.atan2(-c.dz, c.dx);
    }
    this.bars.begin();
    if (sim.outpost && sim.outpost.hp < sim.outpost.maxHp - 0.01) this.bars.add(sim.outpost.x, 1.15, sim.outpost.z, sim.outpost.hp / sim.outpost.maxHp);
    if (c) this.bars.add(c.x, 0.9, c.z, c.hp / c.maxHp);
    this.bars.end(this.barsOn);
    this.info.holes = this.dug; this.info.warning = !!next; this.info.convoy = !!c; this.info.trail = this.trail.count;
  }

  dispose(): void {
    this.group.traverse((o) => { if (o instanceof THREE.Mesh && o !== this.bars.mesh) { o.geometry.dispose(); if (o.material !== undefined && !Array.isArray(o.material) && (o.material as THREE.Material).type === 'MeshBasicMaterial') (o.material as THREE.Material).dispose(); } });
    this.bars.dispose();
  }
}
