import * as THREE from 'three';
import type { Side } from '../sim/combat.ts';
import { BURROWS, COLS, ROWS, tileX, tileZ } from '../sim/siege/map.ts';
import type { SiegeSim, Structure } from '../sim/siege/siege.ts';
import type { BaseArt } from './baseModel.ts';
import { asBuilding, ContactShade } from './buildings.ts';
import { HealthBars } from './healthBars.ts';
import { Builder, type Materials, type ModelPart } from './kit.ts';

/**
 * Everything the player builds in the siege mode, drawn after the reference fort: dark concrete walls with a grated
 * walkway and guard rail, steel gates, corner watch posts, rusted plates where they are failing, and the command
 * building. Walls join their neighbours.
 */

const PI = Math.PI;
const CONCRETE = 0xb6ada0;
const CONCRETE_DARK = 0x7b746a;
const GRATE = 0x4b4e52;
const RAIL = 0x8a8e90;
const STEEL = 0x77604c;
const RUST = 0x8a4b2a;
const OLIVE = 0x62663f;
const LAMP = 0xffb54a;

export const CAPACITY = COLS * ROWS;

export type Link = 'E' | 'S' | 'W' | 'N';
const LINKS: [Link, number, number, number][] = [['E', 1, 0, 0], ['S', 0, 1, -PI / 2], ['W', -1, 0, PI], ['N', 0, -1, PI / 2]];

const isWall = (s: Structure | undefined) => !!s && s.kind !== 'tower';

/** The sides on which a wall piece joins another; a lone piece reaches east and west. */
export function wallLinks(at: (col: number, row: number) => Structure | undefined, col: number, row: number): Link[] {
  const found = LINKS.filter(([, dc, dr]) => isWall(at(col + dc, row + dr))).map(([name]) => name);
  return found.length ? found : ['E', 'W'];
}

/** One half-tile of wall running from the middle of a tile towards +X. */
function arm(): ModelPart {
  const b = new Builder();
  b.box([0.5, 0.13, 0.56], CONCRETE_DARK, [0.25, 0.065, 0], [0, 0, 0], 0);
  b.box([0.5, 0.36, 0.4], CONCRETE, [0.25, 0.31, 0], [0, 0, 0], 0);
  b.box([0.5, 0.04, 0.5], GRATE, [0.25, 0.51, 0], [0, 0, 0], 0);
  for (const z of [-0.23, 0.23]) {
    b.box([0.5, 0.018, 0.018], RAIL, [0.25, 0.66, z], [0, 0, 0], 0);
    for (const x of [0.12, 0.38]) b.box([0.018, 0.13, 0.018], RAIL, [x, 0.59, z], [0, 0, 0], 0);
  }
  // A buttress on each face.
  for (const z of [-0.23, 0.23]) b.box([0.09, 0.4, 0.07], CONCRETE_DARK, [0.46, 0.22, z], [0, 0, 0], 0);
  return b.build();
}

function hub(): ModelPart {
  const b = new Builder();
  b.box([0.5, 0.13, 0.58], CONCRETE_DARK, [0, 0.065, 0], [0, 0, 0], 0);
  b.box([0.46, 0.4, 0.46], CONCRETE, [0, 0.31, 0], [0, 0, 0], 0);
  b.box([0.52, 0.06, 0.52], CONCRETE_DARK, [0, 0.53, 0], [0, 0, 0], 0);
  return b.build();
}

/** A steel door leaf with cross braces, filling half a tile towards +X. */
function gateArm(): ModelPart {
  const b = new Builder();
  b.box([0.5, 0.4, 0.2], STEEL, [0.25, 0.22, 0], [0, 0, 0], 0);
  for (const z of [-0.108, 0.108]) {
    for (const tilt of [-0.68, 0.68]) b.box([0.58, 0.035, 0.012], GRATE, [0.25, 0.22, z], [0, 0, tilt], 0);
    b.box([0.5, 0.035, 0.014], GRATE, [0.25, 0.41, z], [0, 0, 0], 0);
  }
  b.box([0.5, 0.1, 0.42], CONCRETE_DARK, [0.25, 0.49, 0], [0, 0, 0], 0);
  for (const z of [-0.213, 0.213]) b.box([0.05, 0.03, 0.008], LAMP, [0.25, 0.49, z], [0, 0, 0], 0, 1.4);
  return b.build();
}

function post(): ModelPart {
  const b = new Builder();
  b.box([0.66, 0.16, 0.66], CONCRETE_DARK, [0, 0.08, 0], [0, 0, 0], 0);
  b.box([0.54, 0.62, 0.54], CONCRETE, [0, 0.45, 0], [0, 0, 0], 0);
  b.box([0.78, 0.06, 0.78], GRATE, [0, 0.79, 0], [0, 0, 0], 0);
  for (const x of [-0.33, 0.33]) for (const z of [-0.33, 0.33]) b.box([0.035, 0.34, 0.035], RAIL, [x, 0.99, z], [0, 0, 0], 0);
  for (const s of [-0.34, 0.34]) {
    b.box([0.7, 0.02, 0.02], RAIL, [0, 0.93, s], [0, 0, 0], 0);
    b.box([0.02, 0.02, 0.7], RAIL, [s, 0.93, 0], [0, 0, 0], 0);
  }
  b.box([0.74, 0.07, 0.74], CONCRETE_DARK, [0, 1.19, 0], [0, 0, 0], 0);
  b.box([0.09, 0.09, 0.09], LAMP, [0, 1.1, 0], [0, 0, 0], 0, 2);
  return b.build();
}

/** Corrugated sheet propped against a failing wall. */
function plate(): ModelPart {
  const b = new Builder();
  for (let i = 0; i < 5; i++) b.box([0.06, 0.42, 0.025], i % 2 ? RUST : STEEL, [-0.13 + i * 0.065, 0.19, 0.012 * (i % 2)], [-0.38, 0, 0.12], 0);
  return b.build();
}

function rubble(): ModelPart {
  const b = new Builder();
  const lumps: [number, number, number, number, number, number][] = [
    [-0.2, 0.07, -0.1, 0.26, 0.4, 0.2], [0.16, 0.05, 0.14, 0.2, -0.7, -0.15], [0.05, 0.1, -0.18, 0.16, 1.2, 0.35],
    [-0.1, 0.04, 0.22, 0.14, 0.2, -0.3], [0.25, 0.04, -0.2, 0.12, 2, 0.1], [0, 0.13, 0.02, 0.18, -0.3, -0.5],
  ];
  for (const [x, y, z, size, yaw, tilt] of lumps) b.box([size, size * 0.55, size * 0.8], yaw > 0 ? CONCRETE_DARK : CONCRETE, [x, y, z], [tilt, yaw, tilt * 0.6], 0);
  b.box([0.34, 0.03, 0.16], RUST, [-0.04, 0.17, 0.08], [0.4, 0.8, 0.25], 0);
  return b.build();
}

/** The pad a tower stands on, so emplacements read apart from the sand. */
function footing(): ModelPart {
  const b = new Builder();
  b.box([0.9, 0.05, 0.9], 0x3f423a, [0, -0.004, 0], [0, 0, 0], 0);
  b.box([0.68, 0.012, 0.68], OLIVE, [0, 0.026, 0], [0, 0, 0], 0);
  return b.build();
}

class Pool {
  private readonly meshes: THREE.InstancedMesh[] = [];
  count = 0;
  constructor(parent: THREE.Object3D, part: ModelPart, materials: Materials, capacity: number, shadows: boolean, name = '') {
    for (const [geometry, material] of [[part.hull, materials.hull], [part.glow, materials.glow]] as const) {
      if (!geometry) continue;
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = shadows && material === materials.hull;
      mesh.receiveShadow = material === materials.hull;
      mesh.frustumCulled = false;
      mesh.count = 0;
      if (material === materials.hull) mesh.name = name;
      parent.add(mesh);
      this.meshes.push(mesh);
    }
  }

  add(matrix: THREE.Matrix4, tint: THREE.Color): void {
    for (const mesh of this.meshes) {
      if (this.count >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(this.count, matrix);
      mesh.setColorAt(this.count, tint);
    }
    this.count++;
  }

  end(): void {
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.visible = this.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) { mesh.geometry.dispose(); mesh.dispose(); }
  }
}

export class Structures {
  readonly group = new THREE.Group();
  private readonly pools: Record<'arm' | 'hub' | 'gate' | 'post' | 'plate' | 'rubble' | 'footing', Pool>;
  private readonly bars = new HealthBars(CAPACITY, 0.62, 0.085);
  /** How far each gate tile has dropped for a passing soldier, 0 to 1. */
  private readonly dropped = new Map<number, number>();
  private lastTime = 0;
  private readonly arrows: THREE.InstancedMesh;
  private readonly arrowMaterial: THREE.MeshBasicMaterial;
  private readonly baseMaterial: THREE.MeshStandardMaterial;
  private readonly beacon = new THREE.MeshBasicMaterial({ color: 0xff2a14 });
  /** Matte masonry: the walls must read against the sand at the tactical distance. */
  private readonly stone: THREE.MeshStandardMaterial;
  private readonly shade = new ContactShade(CAPACITY + 1);
  private readonly basePlot: { w: number; d: number };
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private barsOn = true;

  constructor(materials: Materials, base: BaseArt, low = false) {
    this.stone = asBuilding(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.08 }), 'concrete', { low });
    const masonry: Materials = { ...materials, hull: this.stone };
    const pool = (part: ModelPart, capacity: number, shadows = true, name = '') => new Pool(this.group, part, masonry, capacity, shadows, name);
    this.pools = {
      arm: pool(arm(), CAPACITY * 4), hub: pool(hub(), CAPACITY), gate: pool(gateArm(), CAPACITY * 2, true, 'gate-leaves'), post: pool(post(), CAPACITY),
      plate: pool(plate(), CAPACITY * 2, false), rubble: pool(rubble(), CAPACITY, false), footing: pool(footing(), CAPACITY, false),
    };

    this.baseMaterial = asBuilding(new THREE.MeshStandardMaterial({
      color: new THREE.Color(1.35, 1.32, 1.25), map: base.maps.color, normalMap: base.maps.normal,
      roughnessMap: base.maps.orm, metalnessMap: base.maps.orm, roughness: 0.9, metalness: 0.3,
      emissiveMap: base.maps.glow, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 2.4,
    }), 'textured', { low });
    const building = new THREE.Mesh(base.geometry, this.baseMaterial);
    building.name = 'siege-base';
    building.castShadow = true;
    building.receiveShadow = true;
    const box = base.geometry.boundingBox!;
    this.basePlot = { w: (box.max.x - box.min.x) * 0.8, d: (box.max.z - box.min.z) * 0.8 };
    this.group.add(building, this.shade.mesh);
    const alarm = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.beacon);
    alarm.position.set(0, base.geometry.boundingBox!.max.y + 0.05, 0);
    this.group.add(alarm);

    // Health of damaged structures.
    this.group.add(this.bars.mesh);

    // Ground arrows from the burrows the next wave will use.
    const shape = new THREE.Shape();
    shape.moveTo(0.34, 0); shape.lineTo(-0.16, 0.5); shape.lineTo(-0.34, 0.34); shape.lineTo(-0.02, 0); shape.lineTo(-0.34, -0.34); shape.lineTo(-0.16, -0.5);
    const chevron = new THREE.ShapeGeometry(shape);
    chevron.rotateX(-PI / 2);
    this.arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xffa224, transparent: true, depthWrite: false, depthTest: false });
    this.arrows = new THREE.InstancedMesh(chevron, this.arrowMaterial, 12);
    this.arrows.name = 'wave-arrows';
    this.arrows.renderOrder = 7;
    this.arrows.frustumCulled = false;
    this.group.add(this.arrows);
  }

  private compose(x: number, y: number, z: number, yaw: number, height = 1, tilt = 0): THREE.Matrix4 {
    this.q.setFromEuler(this.e.set(tilt, yaw, 0, 'YXZ'));
    return this.m.compose(this.p.set(x, y, z), this.q, this.s.set(1, height, 1));
  }

  /** The sides the coming wave (or the one under way) uses. */
  private sides(sim: SiegeSim): Side[] {
    const index = Math.min(sim.canCallWave ? sim.wave : sim.wave - 1, sim.totalWaves - 1);
    return sim.over ? [] : [...new Set(sim.preview(index).map((p) => p.side!))];
  }

  update(sim: SiegeSim, time: number, danger: number): void {
    for (const pool of Object.values(this.pools)) pool.count = 0;
    const at = (col: number, row: number) => sim.structureAt(col, row);
    const dt = Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    this.bars.begin();
    this.shade.begin();
    this.shade.add({ x: 0, z: 0, ...this.basePlot, soft: 0.7 });
    for (const s of sim.structures) {
      const left = Math.max(0, s.hp / s.maxHp);
      if (left < 0.999) this.bars.add(s.x, s.kind === 'post' ? 1.6 : s.kind === 'tower' ? 1.3 : 0.95, s.z, left);
      // The starting perimeter is old and rust-stained; failing pieces darken.
      const worn = left < 0.33 ? 0.55 : left < 0.66 ? 0.76 : 1;
      if (s.starting) this.tint.setRGB(0.86 * worn, 0.72 * worn, 0.58 * worn);
      else this.tint.setRGB(worn, worn, worn);
      if (s.kind === 'tower') { this.pools.footing.add(this.compose(s.x, 0, s.z, 0), this.tint.setRGB(worn, worn, worn)); continue; }
      const slump = left < 0.33 ? 0.82 : 1;
      const links = wallLinks(at, s.col, s.row);
      const post = s.kind === 'post', across = links.includes('N') || links.includes('S'), along = links.includes('E') || links.includes('W');
      // A straight run of wall shades its two faces; a corner or a post shades all round.
      if (post || (across && along)) this.shade.add({ x: s.x, z: s.z, w: 0.62, d: 0.62, soft: 0.36 });
      else this.shade.add({ x: s.x, z: s.z, w: 1, d: 0.54, yaw: across ? PI / 2 : 0, soft: 0.34 }, true);
      const gate = s.kind === 'gate';
      let height = slump;
      if (gate) {
        const was = this.dropped.get(s.id) ?? 0;
        const now = Math.max(0, Math.min(1, was + (sim.squad.gateOpen(s.col, s.row) ? dt : -dt) * 5));
        this.dropped.set(s.id, now);
        height = slump * (1 - now * 0.78);
      }
      for (const [name, , , yaw] of LINKS) {
        if (!links.includes(name)) continue;
        (gate ? this.pools.gate : this.pools.arm).add(this.compose(s.x, 0, s.z, yaw, height), this.tint);
      }
      if (s.kind === 'wall') this.pools.hub.add(this.compose(s.x, 0, s.z, 0, slump), this.tint);
      if (s.kind === 'post') this.pools.post.add(this.compose(s.x, 0, s.z, 0, slump), this.tint);
      if (left < 0.66) {
        // Sheets lean on the face turned away from the base, along whichever axis the wall runs.
        const sideways = !links.includes('E') && !links.includes('W');
        const out = sideways ? (s.x < 0 ? -1 : 1) : s.z < 0 ? -1 : 1;
        const yaw = sideways ? out * PI / 2 : out < 0 ? PI : 0;
        for (let i = 0; i < (left < 0.33 ? 2 : 1); i++) {
          const along = (i ? 0.28 : -0.1) * ((s.id % 2) ? 1 : -1);
          this.pools.plate.add(this.compose(s.x + (sideways ? out * 0.34 : along), 0, s.z + (sideways ? along : out * 0.34), yaw), this.tint.setRGB(1, 1, 1));
        }
      }
    }
    this.tint.setRGB(1, 1, 1);
    for (const r of sim.rubble) this.pools.rubble.add(this.compose(tileX(r.col), 0, tileZ(r.row), (r.col * 7 + r.row * 13) % 6), this.tint);
    for (const pool of Object.values(this.pools)) pool.end();
    this.bars.end(this.barsOn);
    this.shade.end();

    let arrows = 0;
    const preparing = sim.canCallWave;
    for (const side of this.sides(sim)) {
      const burrow = BURROWS[side];
      const x = tileX(burrow.col), z = tileZ(burrow.row), length = Math.hypot(x, z);
      const yaw = Math.atan2(z, -x);
      for (let i = 0; i < 3; i++) {
        // A pulse runs from the burrow towards the base.
        const wave = Math.max(0, Math.sin(time * 5 - i * 1.1));
        const reach = 1.1 + i * 0.75;
        this.q.setFromEuler(this.e.set(0, yaw, 0));
        this.arrows.setMatrixAt(arrows++, this.m.compose(this.p.set(x - (x / length) * reach, 0.07, z - (z / length) * reach), this.q, this.s.setScalar(0.72 + wave * 0.3)));
      }
    }
    this.arrows.count = arrows;
    this.arrows.visible = arrows > 0;
    this.arrows.instanceMatrix.needsUpdate = true;
    this.arrowMaterial.color.setHex(preparing ? 0xffa224 : 0xff3a1c);
    this.arrowMaterial.opacity = preparing ? 0.9 : 0.5;

    const blink = 0.5 + 0.5 * Math.sin(time * (danger > 0.05 ? 18 : 2.4));
    this.beacon.color.setRGB(1, 0.05, 0.02).multiplyScalar(0.25 + blink * (0.45 + danger * 3));
    this.baseMaterial.emissive.setRGB(1, 1 - danger * 0.8, 1 - danger * 0.85);
  }

  /** Free look takes the health bars out of the picture. */
  setBarsVisible(on: boolean): void { this.barsOn = on; }

  dispose(): void {
    for (const pool of Object.values(this.pools)) pool.dispose();
    this.group.remove(this.bars.mesh);
    this.bars.dispose();
    this.arrows.geometry.dispose();
    this.arrowMaterial.dispose();
    this.baseMaterial.dispose();
    this.stone.dispose();
    this.shade.mesh.material.dispose();
    this.beacon.dispose();
    this.group.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.geometry.dispose(); });
  }
}
