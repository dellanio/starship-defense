import * as THREE from 'three';
import { BURROW, ELITE, ENEMIES, TOWER_SCALE, TOWERS, type EnemyKind, type TowerKind } from '../sim/config.ts';
import type { CombatSim, Tower } from '../sim/combat.ts';
import { TERRAIN } from '../sim/dynamics.ts';
import { jointed, limbPose, modelKind, pickDetail, STRIDE, WINGBEAT, type BugModel, type BugSet, type SwarmKind } from './bugModels.ts';
import { createGearMaterial, createShellMaterial, type Materials, type ModelPart } from './kit.ts';
import { towerModel, type TowerModel } from './models.ts';
import { RamModel } from './ramModel.ts';
import { allMaps, type TowerArt, type TowerMaps, type TowerSkin } from './towerModels.ts';

const ENEMY_KINDS: SwarmKind[] = ['skitter', 'strider', 'mite', 'bulwark', 'warden', 'leviathan', 'burrower', 'stalker', 'spitter', 'bloater', 'mender', 'howler'];
/** Bugs of one kind that can be drawn at once: the siege allows 200 alive. */
const BUG_CAPACITY = 224;
/** Size of the per-bug extras (bars, shields, frost, contact shadows). */
const POOL = 256;
/** Siege: how many of the bugs closest to the camera may use the detailed and the distant model. */
const CROWD_DETAIL = { high: { near: 12, far: 40 }, low: { near: 6, far: 14 } };
/** Beyond this distance a siege bug always uses the swarm model. */
const CROWD_REACH = 16;
/** What a polymer coat does to a bug's colour: less red and blue, more green. */
const COAT_TINT = new THREE.Color(0.78, 1.25, 0.55);
/** Brightness lift of the small kinds in the siege. */
const LIFT_IN_CROWD: Partial<Record<EnemyKind, number>> = { mite: 1.6, skitter: 1.3 };
/** Past this many bugs a lane counts as a crowd too. */
const LANE_CROWD = 24;
/** The kinds that carry a health bar in a swarm. */
const BIG: ReadonlySet<EnemyKind> = new Set(['bulwark', 'warden', 'leviathan', 'ram']);
// The Stalker is dull and dusty while it is hidden, so it melts into the ground without a glow, and shows its own colours while something has revealed
// it, so the player sees what the towers see. Per-instance colour can only darken, so "desaturated" is a grey-olive dimming.
const CAMO_TINT = new THREE.Color(0.42, 0.44, 0.38);
/** The campaign's nights keep the shells dark (campaignLooks.ts); this lifts the paint of the newer kinds so sac, bone and crest still read. Champions burn amber. */
const KIND_TINT: Partial<Record<EnemyKind, THREE.Color>> = {
  spitter: new THREE.Color(1.5, 1.7, 0.75), bloater: new THREE.Color(2.5, 2.15, 1.5), mender: new THREE.Color(3, 2.8, 2.2), howler: new THREE.Color(2.1, 1.25, 0.95),
  burrower: new THREE.Color(1.5, 1.35, 1.1), stalker: new THREE.Color(1.7, 1.8, 1.4),
};
const ELITE_TINT = new THREE.Color(2.1, 1.35, 0.7);
/** How far down it sinks (tiles) and how long the dive or the rise takes. */
const SINK = { depth: 0.5, time: 0.3 };
/** How long a dead bug lies on the field, and how much of that it spends sinking into it (seconds). */
const CORPSE = { life: 9, sink: 1.5 };
const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);

/** Hull + glow InstancedMesh pair filled from scratch every frame. */
class PartInstances {
  private meshes: THREE.InstancedMesh[] = [];
  private count = 0;
  private gait: THREE.InstancedBufferAttribute | null = null;

  constructor(parent: THREE.Object3D, part: ModelPart, hull: THREE.Material, glow: THREE.Material, capacity: number, shadows: boolean) {
    for (const [geometry, material] of [[part.hull, hull], [part.glow, glow]] as const) {
      if (!geometry) continue;
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = shadows && material !== glow;
      mesh.receiveShadow = material !== glow;
      mesh.count = 0;
      mesh.visible = false;
      parent.add(mesh);
      this.meshes.push(mesh);
    }
  }

  named(name: string): this { this.meshes[0].name = name; return this; }

  /** Turns this into a set of jointed bugs (bugModels.ts): each instance carries its gait. */
  walk(capacity: number): this {
    this.gait = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.gait.setUsage(THREE.DynamicDrawUsage);
    this.meshes[0].geometry.setAttribute('aGait', this.gait);
    return this;
  }

  begin(): void { this.count = 0; }

  push(matrix: THREE.Matrix4, tint: THREE.Color = WHITE, stride = 0, beat = 0, curl = 0): void {
    if (this.gait && this.count < this.gait.count) this.gait.setXYZ(this.count, stride % (Math.PI * 4), beat % (Math.PI * 2), curl);
    for (const mesh of this.meshes) {
      if (this.count >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(this.count, matrix);
      mesh.setColorAt(this.count, tint);
    }
    this.count++;
  }

  end(): void {
    if (this.gait && this.count) this.gait.needsUpdate = true;
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.visible = this.count > 0;
      if (this.count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) { mesh.geometry.dispose(); mesh.dispose(); mesh.removeFromParent(); }
  }
}

interface TowerSet { model: TowerModel; base: PartInstances; head: PartInstances; barrel: PartInstances | null }
/** The generated geometry of a turret, shared by its three levels. */
interface SkinSet { skin: TowerSkin; base: PartInstances; head: PartInstances; barrel: PartInstances | null }
/** `limbs` is null where body and legs are one jointed mesh: everywhere but the models that cast a shadow. */
interface EnemyLevel { body: PartInstances; limbs: Map<string, PartInstances> | null }
interface EnemySet { model: BugModel; near: EnemyLevel; far: EnemyLevel; swarm: EnemyLevel }

const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export class Units {
  readonly group = new THREE.Group();
  private towers = new Map<string, TowerSet>();
  private skins = new Map<TowerKind, SkinSet>();
  /** The turret textures the materials really sample, uploaded while the loading screen is up (view.ts). */
  readonly uploads: THREE.Texture[] = [];
  /** One material per texture set: the shared one of the legacy turrets and one per catalog division. */
  private readonly gears: THREE.MeshStandardMaterial[] = [];
  private readonly gearMaps: THREE.Texture[] = [];
  private enemies = new Map<EnemyKind, EnemySet>();
  /** Siege: the bugs drawn with more than the swarm model this frame. */
  private readonly closest = new Map<number, 'near' | 'far'>();
  private readonly bars: THREE.InstancedMesh;
  private readonly barData: THREE.InstancedBufferAttribute;
  private readonly shields: THREE.InstancedMesh;
  private readonly shieldRings: THREE.InstancedMesh;
  private readonly slows: THREE.InstancedMesh;
  private readonly shadowBlobs: THREE.InstancedMesh;
  readonly shieldUniforms = { uTime: { value: 0 } };
  /** The boss of phase 3: one at a time, with a model of its own. */
  private readonly ram: RamModel;

  private readonly m = new THREE.Matrix4();
  private readonly root = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly quat2 = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private readonly pose = { yaw: 0, lift: 0 };
  private readonly shells: THREE.MeshStandardMaterial[] = [];
  private readonly walkers: THREE.MeshStandardMaterial[] = [];
  private readonly quality: 'high' | 'low';
  private corpses: { kind: SwarmKind; x: number; z: number; yaw: number; born: number; size: number }[] = [];

  constructor(materials: Materials, bugs: BugSet, turrets: TowerArt, dynamicShadows: boolean) {
    this.quality = dynamicShadows ? 'high' : 'low';
    for (const kind of Object.keys(TOWERS) as TowerKind[]) {
      for (let level = 0; level < 3; level++) {
        const model = towerModel(kind, level);
        // On a phone only the head of a turret throws a shadow: its base lies flat on the pad, and the shadow map is redrawn while the wave is on.
        const make = (part: ModelPart, shadows = dynamicShadows) => new PartInstances(this.group, part, materials.hull, materials.glow, 90, shadows);
        this.towers.set(`${kind}${level}`, {
          model, base: make(model.base), head: make(model.head, dynamicShadows || !turrets.skins[kind]), barrel: model.barrel ? make(model.barrel) : null,
        });
      }
    }
    const gearOf = new Map<TowerMaps, THREE.MeshStandardMaterial>();
    for (const maps of allMaps(turrets)) {
      // The low tier keeps the five legacy turrets whole and dresses the catalog divisions in their colour atlas only (kit.ts createGearMaterial).
      const colourOnly = !dynamicShadows && maps !== turrets.maps;
      const gear = createGearMaterial(maps, colourOnly);
      gearOf.set(maps, gear);
      this.gears.push(gear);
      this.gearMaps.push(...Object.values(maps));
      this.uploads.push(...(colourOnly ? [maps.color] : Object.values(maps)));
    }
    for (const [kind, skin] of Object.entries(turrets.skins) as [TowerKind, TowerSkin][]) {
      const gear = gearOf.get(skin.maps ?? turrets.maps)!;
      const make = (hull: THREE.BufferGeometry, shadows = dynamicShadows) => new PartInstances(this.group, { hull, glow: null }, gear, materials.glow, 90, shadows);
      this.skins.set(kind, { skin, base: make(skin.base), head: make(skin.head, true), barrel: skin.barrel ? make(skin.barrel) : null });
    }
    for (const kind of ENEMY_KINDS) {
      const model = bugs[kind];
      const capacity = kind === 'leviathan' ? 4 : BUG_CAPACITY;
      // The swarm shares one atlas; wings are thin sheets, seen from both sides.
      const wings = model.mounts.some((m) => m.action === 'wing');
      let shell = this.shells.find((s) => s.side === (wings ? THREE.DoubleSide : THREE.FrontSide));
      if (!shell) {
        shell = createShellMaterial(model.maps!, wings);
        this.shells.push(shell);
      }
      let walker = this.walkers.find((s) => s.side === shell.side);
      if (!walker) {
        walker = createShellMaterial(model.maps!, wings, true);
        this.walkers.push(walker);
      }
      const make = (part: ModelPart, cap: number, shadows: boolean) => new PartInstances(this.group, part, shell, materials.glow, cap, shadows);
      const level = (name: string, source: Pick<BugModel, 'body' | 'limbs'>, shadows = dynamicShadows): EnemyLevel => {
        if (!shadows) {
          const whole = { hull: jointed(source, model.mounts), glow: null };
          return { body: new PartInstances(this.group, whole, walker, materials.glow, capacity, false).walk(capacity).named(name), limbs: null };
        }
        const limbs = new Map<string, PartInstances>();
        for (const [name, geometry] of Object.entries(source.limbs)) {
          const uses = model.mounts.filter((m) => m.part === name).length;
          limbs.set(name, make({ hull: geometry, glow: null }, capacity * uses, false));
        }
        return { body: make(source.body, capacity, shadows).named(name), limbs };
      };
      const far = level(`bug-${kind}-far`, model.far);
      this.enemies.set(kind, { model, near: level(`bug-${kind}-near`, model), far, swarm: model.swarm ? level(`bug-${kind}-swarm`, model.swarm, false) : far });
    }

    // Billboarded health + shield bars, one draw call.
    const barGeometry = new THREE.PlaneGeometry(1, 1);
    this.barData = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
    this.barData.setUsage(THREE.DynamicDrawUsage);
    barGeometry.setAttribute('aBar', this.barData);
    const barMaterial = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aBar; varying vec3 vBar; varying vec2 vUv;
        void main() {
          vBar = aBar; vUv = uv;
          vec4 center = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          center.xy += position.xy * vec2(aBar.z, aBar.z > 1.0 ? 0.11 : 0.085);
          gl_Position = projectionMatrix * center;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vBar; varying vec2 vUv;
        void main() {
          vec3 color = vec3(0.012, 0.016, 0.006); float alpha = 0.85;
          bool inner = vUv.x > 0.025 && vUv.x < 0.975 && vUv.y > 0.16 && vUv.y < 0.84;
          if (inner) {
            float x = (vUv.x - 0.025) / 0.95;
            if (x < vBar.x) color = mix(vec3(0.85, 0.1, 0.03), vec3(0.86, 0.62, 0.2), smoothstep(0.15, 0.7, vBar.x));
            if (vBar.y > 0.0 && vUv.y > 0.5 && x < vBar.y) color = vec3(0.5, 0.42, 0.72);
          }
          gl_FragColor = vec4(color, alpha);
        }`,
    });
    this.bars = this.makeInstanced(barGeometry, barMaterial, POOL);
    this.bars.renderOrder = 30;

    // A shield must never hide the bug: the shell only flashes while it is struck (see below for the ring).
    const shieldMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.shieldUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vView; varying vec3 vLocal; varying vec2 vShield;
        void main() {
          vLocal = position; vShield = instanceColor.rg;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * mat3(instanceMatrix) * normal + vec3(1e-5)); vView = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vN; varying vec3 vView; varying vec3 vLocal; varying vec2 vShield;
        void main() {
          float rim = pow(max(0.0001, 1.0 - abs(dot(normalize(vN), normalize(vView + vec3(1e-5))))), 3.4);
          float hex = smoothstep(0.88, 1.0, abs(sin(vLocal.x * 16.0 + uTime * 3.0) * sin(vLocal.z * 16.0 + vLocal.y * 9.0)));
          // Strongest at the instant of the hit, gone a moment later; weaker as the shield wears down.
          float power = vShield.y * vShield.y * (0.45 + 0.55 * vShield.x);
          gl_FragColor = vec4(vec3(0.5, 0.4, 1.0) * rim * (1.0 + hex * 0.7) * power * 0.85, 1.0);
        }`,
    });
    this.shields = this.makeInstanced(new THREE.IcosahedronGeometry(1, 2), shieldMaterial, POOL);
    this.shields.name = 'shields';
    this.shields.setColorAt(0, WHITE);

    // How much shield is left: a segmented ring painted on the ground under the bug.
    const meter = new THREE.RingGeometry(0.85, 1, 56);
    meter.rotateX(-Math.PI / 2);
    this.shieldRings = this.makeInstanced(meter, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vFlat; varying float vLeft;
        void main() {
          vFlat = position.xz; vLeft = instanceColor.r;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vFlat; varying float vLeft;
        void main() {
          float turn = fract(atan(vFlat.x, vFlat.y + 1e-5) / 6.2831853);
          float lit = step(turn, vLeft) * step(0.16, fract(turn * 12.0));
          // Dark backing keeps the violet readable on the pale lane.
          gl_FragColor = vec4(mix(vec3(0.03, 0.02, 0.05), vec3(0.44, 0.32, 0.7), lit), mix(0.3, 0.6, lit));
        }`,
    }), POOL);
    this.shieldRings.name = 'shield-rings';
    this.shieldRings.setColorAt(0, WHITE);

    const frost = new THREE.RingGeometry(0.72, 1, 6);
    frost.rotateX(-Math.PI / 2);
    this.slows = this.makeInstanced(frost, new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.4, 0.55, 0.66), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending,
    }), POOL);

    const blob = new THREE.CircleGeometry(1, 20);
    blob.rotateX(-Math.PI / 2);
    this.shadowBlobs = this.makeInstanced(blob, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }), POOL);
    this.ram = new RamModel(materials);
    this.group.add(this.ram.group);
  }

  private makeInstanced(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }

  private compose(out: THREE.Matrix4, x: number, y: number, z: number, yaw: number, s = 1): THREE.Matrix4 {
    return out.compose(this.pos.set(x, y, z), this.quat.setFromAxisAngle(UP, yaw), this.scale.setScalar(s));
  }

  private pushTower(tower: Tower): void {
    const set = this.towers.get(`${tower.kind}${tower.level}`)!;
    const skin = this.skins.get(tower.kind);
    const t = Math.min(1, tower.age / 0.45);
    const grow = (t >= 1 ? 1 : Math.max(0.01, easeOutBack(t))) * TOWER_SCALE;
    const lift = tower.high ? TERRAIN.lift : 0;
    const rise = (1 - t) * 0.5;
    this.compose(this.m, tower.x, rise + lift, tower.z, 0, grow);
    set.base.push(this.m);
    skin?.base.push(this.m);
    // The coolant sprays all around, so its tank mount stays put.
    const yaw = tower.kind === 'cryo' ? 0 : tower.yaw;
    this.compose(this.root, tower.x, rise * 1.6 + lift, tower.z, yaw, grow);
    set.head.push(this.root);
    const kick = tower.recoil * tower.recoil * (tower.kind === 'rail' ? 0.16 : tower.kind === 'nova' ? 0.13 : 0.06);
    if (set.barrel) {
      this.local.makeTranslation(0, 0, -kick);
      set.barrel.push(this.m.multiplyMatrices(this.root, this.local));
    }
    if (!skin) return;
    // Upgraded turrets carry a visibly larger weapon.
    this.compose(this.root, tower.x, rise * 1.6 + lift, tower.z, yaw, grow * set.model.levelScale);
    skin.head.push(this.root);
    if (skin.barrel) {
      this.local.makeTranslation(0, 0, -kick);
      skin.barrel.push(this.m.multiplyMatrices(this.root, this.local));
    }
  }

  setBarsVisible(on: boolean): void { this.bars.visible = on; }

  /** The first shell material: what the massed horde wears too. */
  get shell(): THREE.Material { return this.shells.find((s) => s.side === THREE.FrontSide)!; }

  /** Leaves the dead bug on the ground for a while, on its back with its legs curled in; the oldest goes when the pool is full. */
  fell(kind: EnemyKind, x: number, z: number): void {
    const model = modelKind(kind);
    if (!model || model === 'leviathan') return;
    const cap = this.quality === 'high' ? 44 : 14;
    if (this.corpses.length >= cap) this.corpses.shift();
    this.corpses.push({ kind: model, x, z, yaw: (x * 7.3 + z * 11.9) % 6.283, born: this.shieldUniforms.uTime.value, size: 1 });
  }

  clearCorpses(): void { this.corpses.length = 0; }

  private drawCorpses(time: number): void {
    this.corpses = this.corpses.filter((c) => time - c.born < CORPSE.life);
    for (const c of this.corpses) {
      const set = this.enemies.get(c.kind)!, age = time - c.born;
      const drop = Math.min(1, age / 0.22), sink = Math.max(0, age - CORPSE.life + CORPSE.sink) / CORPSE.sink;
      const height = c.kind === 'warden' ? 0.16 : 0.24;
      this.euler.set(0, c.yaw, Math.PI * 0.86 * drop, 'YXZ');
      this.root.compose(this.pos.set(c.x, height * drop - sink * 0.5, c.z), this.quat.setFromEuler(this.euler), this.scale.setScalar(c.size * 0.92));
      this.tint.setRGB(0.55, 0.6, 0.45);
      set.swarm.body.push(this.root, this.tint, 0, 0, Math.max(0.001, drop));
      if (!set.swarm.limbs) continue;
      for (const mount of set.model.mounts) {
        this.euler.set(0, mount.yaw, mount.action === 'wing' ? 0.05 : -0.75 * drop, 'YXZ');
        this.local.compose(this.pos.set(mount.x, mount.y, mount.z), this.quat2.setFromEuler(this.euler), this.scale.setScalar(1));
        set.swarm.limbs.get(mount.part)!.push(this.m.multiplyMatrices(this.root, this.local), this.tint);
      }
    }
    this.euler.order = 'XYZ';
  }

  /**
   * In a swarm only the bugs nearest the camera get more than the swarm model, however close it comes: the
   * detailed one within its range, the distant one a little farther.
   */
  private rankByCamera(sim: CombatSim, eye: THREE.Vector3 | null): void {
    this.closest.clear();
    if (!eye) return;
    const near: { id: number; distance: number }[] = [];
    for (const e of sim.enemies) {
      const distance = eye.distanceTo(this.pos.set(e.x, ENEMIES[e.kind].hover, e.z));
      if (distance <= CROWD_REACH) near.push({ id: e.id, distance });
    }
    near.sort((a, b) => a.distance - b.distance);
    const limit = CROWD_DETAIL[this.quality];
    let detailed = 0, distant = 0;
    for (const { id, distance } of near) {
      if (detailed < limit.near && pickDetail(distance, this.quality, true) === 'near') { this.closest.set(id, 'near'); detailed++; }
      else if (distant < limit.far) { this.closest.set(id, 'far'); distant++; }
      else break;
    }
  }

  private levels(set: EnemySet): EnemyLevel[] { return set.swarm === set.far ? [set.near, set.far] : [set.near, set.far, set.swarm]; }

  /** eye is the camera position, which decides the detail level of each textured bug. */
  update(sim: CombatSim, time: number, extraTower: Tower | null = null, eye: THREE.Vector3 | null = null): void {
    this.shieldUniforms.uTime.value = time;
    const turrets = [...this.towers.values(), ...this.skins.values()];
    for (const set of turrets) { set.base.begin(); set.head.begin(); set.barrel?.begin(); }
    for (const tower of sim.towers) this.pushTower(tower);
    if (extraTower) this.pushTower(extraTower);
    for (const set of turrets) { set.base.end(); set.head.end(); set.barrel?.end(); }

    for (const set of this.enemies.values()) {
      for (const level of this.levels(set)) { level.body.begin(); for (const limb of level.limbs?.values() ?? []) limb.begin(); }
    }
    let bars = 0, shields = 0, rings = 0, slows = 0, blobs = 0;
    this.ram.begin();
    // A lane full of a tide is drawn like a siege: near models for the closest few, the light one for the rest.
    const crowd = sim.mode === 'siege' || sim.enemies.length > LANE_CROWD;
    if (crowd) this.rankByCamera(sim, eye);
    for (const e of sim.enemies) {
      const model = modelKind(e.kind);
      const set = model ? this.enemies.get(model) : undefined;
      const spec = ENEMIES[e.kind];
      const yaw = Math.atan2(e.dx, e.dz);
      const stride = set ? e.dist * STRIDE[model!] : 0;
      const flying = e.kind === 'warden';
      // A burrower sinks as it dives and rises as it comes up (the cycle runs on its age); it never sinks while it chews.
      const phase = e.age % (BURROW.surfaced + BURROW.underground);
      const sunk = !spec.burrow ? 0 : e.underground ? Math.min(1, (phase - BURROW.surfaced) / SINK.time) : phase < SINK.time && e.age >= SINK.time ? 1 - phase / SINK.time : 0;
      const bob = flying ? Math.sin(time * 3 + e.id) * 0.06 : Math.abs(Math.sin(stride)) * 0.022 - sunk * SINK.depth;
      const appear = Math.min(1, e.age * 3.5);
      const flash = e.hitFlash * 1.2;
      // Frost cools the shell without washing out which bug it is.
      this.tint.setRGB(1 + flash - e.slow * 0.35, 1 + flash * 0.8 + e.slow * 0.1, 1 + flash + e.slow * 0.8);
      // Seen from the siege camera, the small shells are lifted off the sand.
      if (crowd && LIFT_IN_CROWD[e.kind]) this.tint.multiplyScalar(LIFT_IN_CROWD[e.kind]!);
      // Foam on the shell: acid green over whatever the frost did, so a coated bug reads at a glance.
      if (e.coat) this.tint.multiply(COAT_TINT);
      if (spec.burrow) this.tint.multiplyScalar(1 - sunk * 0.35);
      if (e.elite && !e.boss) this.tint.multiply(ELITE_TINT);
      else if (KIND_TINT[e.kind]) this.tint.multiply(KIND_TINT[e.kind]!);
      if (e.camo && e.reveal <= 0) this.tint.multiply(CAMO_TINT);
      const grown = e.elite && !e.boss && e.kind !== 'leviathan' ? ELITE[e.elite.rank].size : 1;
      if (set) {
        this.euler.set(0, yaw, Math.sin(stride) * (flying ? 0 : 0.035));
        this.root.compose(this.pos.set(e.x, bob, e.z), this.quat.setFromEuler(this.euler), this.scale.setScalar(Math.max(0.05, appear) * grown));
        const detail = e.elite && this.quality === 'high' ? 'near' : crowd ? this.closest.get(e.id) ?? 'swarm'
          : eye === null ? 'far' : pickDetail(eye.distanceTo(this.pos.set(e.x, spec.hover, e.z)), this.quality);
        const level = set[detail];
        // Offsetting by id keeps a pack from marching in lockstep.
        const step = stride + e.id * 1.7, clock = time + e.id * 0.31;
        level.body.push(this.root, this.tint, step, clock * WINGBEAT);
        if (level.limbs) for (const mount of set.model.mounts) {
          const pose = limbPose(mount, step, clock, this.pose);
          this.euler.set(0, pose.yaw, pose.lift, 'YXZ');
          this.local.compose(this.pos.set(mount.x, mount.y, mount.z), this.quat2.setFromEuler(this.euler), this.scale.setScalar(1));
          level.limbs.get(mount.part)!.push(this.m.multiplyMatrices(this.root, this.local), this.tint);
        }
        this.euler.order = 'XYZ';
      } else if (e.boss) this.ram.pose(e, time, appear);
      if (blobs < POOL) this.shadowBlobs.setMatrixAt(blobs++, this.compose(this.m, e.x, 0.045, e.z, 0, spec.radius * 1.4 * grown));
      if (e.shield > 0) {
        const left = e.shield / e.maxShield;
        if (rings < POOL) {
          this.shieldRings.setMatrixAt(rings, this.compose(this.m, e.x, 0.085, e.z, 0, spec.radius * 1.38));
          this.shieldRings.setColorAt(rings++, this.tint.setRGB(left, left, left));
        }
        if (e.hitFlash > 0.05 && shields < POOL) {
          const size = spec.radius * (e.kind === 'leviathan' ? 1.25 : 1.38) * (1 + e.hitFlash * 0.07);
          this.shields.setMatrixAt(shields, this.compose(this.m, e.x, spec.hover + bob, e.z, time * 0.6, size));
          this.shields.setColorAt(shields++, this.tint.setRGB(left, e.hitFlash, 0));
        }
      }
      if (e.slow > 0 && slows < POOL) this.slows.setMatrixAt(slows++, this.compose(this.m, e.x, 0.055, e.z, time * 1.5 + e.id, spec.radius * 1.5));
      const damaged = e.hp < e.maxHp - 0.5 || e.shield < e.maxShield - 0.5 || e.kind === 'leviathan' || e.kind === 'ram' || !!e.elite;
      // In a swarm only the big ones carry a bar.
      if (damaged && bars < POOL && (!(crowd || sim.enemies.length > 24) || BIG.has(e.kind) || e.elite)) {
        const big = e.kind === 'leviathan' || e.kind === 'ram' || !!e.elite;
        const top = e.elite && !e.boss ? (spec.hover + spec.radius) * grown + 0.55 : big ? 1.9 : spec.hover + spec.radius + 0.5;
        this.bars.setMatrixAt(bars, this.m.makeTranslation(e.x, top, e.z));
        this.barData.setXYZ(bars++, Math.max(0, e.hp / e.maxHp), e.maxShield ? e.shield / e.maxShield : 0, big ? 1.7 : e.kind === 'mite' ? 0.32 : 0.55);
      }
    }
    this.drawCorpses(time);
    for (const set of this.enemies.values()) {
      for (const level of this.levels(set)) { level.body.end(); for (const limb of level.limbs?.values() ?? []) limb.end(); }
    }
    const finish = (mesh: THREE.InstancedMesh, count: number) => {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    finish(this.bars, bars);
    this.barData.needsUpdate = true;
    finish(this.shields, shields);
    finish(this.shieldRings, rings);
    finish(this.slows, slows);
    finish(this.shadowBlobs, blobs);
  }

  /** A standalone, non-instanced copy of a tower for the placement ghost. */
  buildGhost(kind: TowerKind, material: THREE.Material): THREE.Group {
    const model = this.towers.get(`${kind}0`)!.model;
    const skin = this.skins.get(kind)?.skin;
    const group = new THREE.Group();
    const geometries = [model.base.hull, model.head.hull, model.barrel?.hull, skin?.base, skin?.head, skin?.barrel];
    for (const geometry of geometries) if (geometry) group.add(new THREE.Mesh(geometry, material));
    return group;
  }

  dispose(): void {
    for (const set of [...this.towers.values(), ...this.skins.values()]) { set.base.dispose(); set.head.dispose(); set.barrel?.dispose(); }
    for (const gear of this.gears) gear.dispose();
    for (const map of this.gearMaps) map.dispose();
    for (const set of this.enemies.values()) {
      for (const level of this.levels(set)) { level.body.dispose(); for (const limb of level.limbs?.values() ?? []) limb.dispose(); }
      for (const map of Object.values(set.model.maps ?? {})) map.dispose();
    }
    this.ram.dispose();
    for (const shell of [...this.shells, ...this.walkers]) shell.dispose();
    for (const mesh of [this.bars, this.shields, this.shieldRings, this.slows, this.shadowBlobs]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
