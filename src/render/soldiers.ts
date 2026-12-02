import * as THREE from 'three';
import { SOLDIER } from '../sim/siege/config.ts';
import type { SiegeSim } from '../sim/siege/siege.ts';
import type { Soldier } from '../sim/siege/soldiers.ts';
import { HealthBars } from './healthBars.ts';
import { LIMBS, type Limb, type SoldierArt, type SoldierParts } from './soldierModel.ts';

/** The soldiers on the field: walking, climbing, firing and falling, all driven by the simulation. */

/** Seconds a fallen soldier stays in sight. */
const FALL = 0.45, LINGER = 2.2;
/** Radians of stride per tile walked. */
const STRIDE = 15;
const HIP = 0.248;
/** Drawn larger than life: at the tactical distance a man to scale is a speck. */
export const SIZE = 1.32;

export class SoldierView {
  readonly group = new THREE.Group();
  private readonly meshes: Record<'near' | 'far', Record<Limb, THREE.InstancedMesh>>;
  private readonly rings: THREE.InstancedMesh;
  private readonly bars = new HealthBars(SOLDIER.max, 0.42, 0.065);
  private readonly material: THREE.MeshStandardMaterial;
  private readonly body = new THREE.Matrix4();
  private readonly limb = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();
  private readonly shift = new THREE.Matrix4();
  /** The way each one is drawn facing, eased toward the way he looks. */
  private readonly yaws = new Map<number, number>();
  private lastTime = 0;
  private barsOn = true;

  constructor(private readonly parts: SoldierParts, maps: SoldierArt['maps'], shadows: boolean) {
    this.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(1.7, 1.72, 1.55), map: maps.color, normalMap: maps.normal,
      roughnessMap: maps.orm, metalnessMap: maps.orm, roughness: 0.92, metalness: 0.2,
      // Dark armour against dark sand: a little light of its own.
      emissiveMap: maps.color, emissive: new THREE.Color(0.62, 0.66, 0.5), emissiveIntensity: 0.55,
    });
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, name: string) => {
      const mesh = new THREE.InstancedMesh(geometry, material, SOLDIER.max);
      mesh.name = name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    const level = (name: 'near' | 'far') => Object.fromEntries(LIMBS.map((limb) => {
      const mesh = instanced(parts[name][limb], this.material, `soldier-${name}-${limb}`);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      return [limb, mesh];
    })) as Record<Limb, THREE.InstancedMesh>;
    this.meshes = { near: level('near'), far: level('far') };
    // An amber ring picks them out of the swarm.
    this.rings = instanced(new THREE.RingGeometry(0.23, 0.3, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc457, transparent: true, opacity: 0.85, depthWrite: false }), 'soldier-rings');
    this.rings.renderOrder = 6;
    this.bars.mesh.name = 'soldier-bars';
    this.group.add(this.bars.mesh);
  }

  update(sim: SiegeSim, time: number, camera: THREE.Vector3, detail = 9): void {
    const dt = Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    const counts = { near: 0, far: 0 };
    let rings = 0;
    this.bars.begin();
    for (const s of sim.squad.soldiers) {
      const down = s.stance === 'down';
      const since = SOLDIER.respawn - s.respawnIn;
      if (down && since > LINGER) continue;
      const level = Math.hypot(camera.x - s.x, camera.y - s.y, camera.z - s.z) < detail ? 'near' : 'far';
      this.pose(s, level, counts[level]++, this.face(s, dt), down ? since : null);
      if (down) continue;
      this.rings.setMatrixAt(rings++, this.shift.makeTranslation(s.x, s.y + 0.025, s.z));
      if (s.hp < s.maxHp - 0.5) this.bars.add(s.x, s.y + 0.55 * SIZE + 0.18, s.z, s.hp / s.maxHp);
    }
    for (const name of ['near', 'far'] as const) {
      for (const mesh of Object.values(this.meshes[name])) {
        mesh.count = counts[name];
        mesh.visible = counts[name] > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.rings.count = rings;
    this.rings.visible = rings > 0;
    this.rings.instanceMatrix.needsUpdate = true;
    this.bars.end(this.barsOn);
  }

  /** Turns toward where the rules say he looks, quickly but not instantly. */
  private face(s: Soldier, dt: number): number {
    const want = Math.atan2(s.dx, s.dz);
    const have = this.yaws.get(s.id) ?? want;
    const gap = Math.atan2(Math.sin(want - have), Math.cos(want - have));
    const yaw = have + gap * Math.min(1, dt * 14);
    this.yaws.set(s.id, yaw);
    return yaw;
  }

  private pose(s: Soldier, level: 'near' | 'far', slot: number, yaw: number, fallen: number | null): void {
    const climbing = s.stance === 'climbing';
    const swing = climbing ? Math.sin(s.climb * 19) * 0.7 : s.moving ? Math.sin(s.walked * STRIDE) * 0.6 : 0;
    const bob = s.moving ? Math.abs(Math.cos(s.walked * STRIDE)) * 0.014 : 0;
    this.body.makeTranslation(s.x, s.y, s.z).multiply(this.turn.makeRotationY(yaw)).multiply(this.shift.makeScale(SIZE, SIZE, SIZE));
    if (fallen !== null) {
      // Topples backwards, then sinks into the sand.
      const tip = Math.min(1, fallen / FALL);
      const sunk = Math.max(0, fallen - (LINGER - 0.6)) * 0.25;
      this.body.premultiply(this.shift.makeTranslation(0, 0.05 * tip - sunk, 0)).multiply(this.turn.makeRotationX(-tip * tip * Math.PI / 2));
    }
    const meshes = this.meshes[level];
    // The torso leans from the hips: into the climb, back with each shot.
    const lean = climbing ? 0.28 : -s.recoil * 0.09;
    this.limb.copy(this.body)
      .multiply(this.shift.makeTranslation(0, HIP + bob, -s.recoil * 0.018))
      .multiply(this.turn.makeRotationX(lean))
      .multiply(this.shift.makeTranslation(0, -HIP, 0));
    meshes.torso.setMatrixAt(slot, this.limb);
    for (const [name, direction] of [['legL', 1], ['legR', -1]] as const) {
      const pivot = this.parts.pivots[name];
      this.limb.copy(this.body)
        .multiply(this.shift.makeTranslation(pivot.x, pivot.y + bob, pivot.z))
        .multiply(this.turn.makeRotationX(swing * direction));
      meshes[name].setMatrixAt(slot, this.limb);
    }
  }

  setBarsVisible(on: boolean): void { this.barsOn = on; }

  reset(): void { this.yaws.clear(); }

  dispose(): void {
    for (const level of Object.values(this.meshes)) for (const mesh of Object.values(level)) { mesh.geometry.dispose(); mesh.dispose(); }
    this.rings.geometry.dispose();
    (this.rings.material as THREE.Material).dispose();
    this.rings.dispose();
    this.bars.dispose();
    this.material.dispose();
  }
}
