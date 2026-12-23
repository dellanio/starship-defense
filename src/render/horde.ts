import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CombatSim, Side } from '../sim/combat.ts';
import type { EnemyKind } from '../sim/config.ts';
import { modelKind, type BugLevel, type BugModel, type BugSet, type SwarmKind } from './bugModels.ts';
import { LANE_BOARD, SIEGE_BOARD, type Board } from './board.ts';
import { groundHeight } from './terrain.ts';

/**
 * The part of the wave that has not come up yet, massed beyond the field and marching on its burrows. It is the real queue of the simulation: the bug
 * nearest a burrow is the next one to come out of it, and the mass thins as the wave spends itself. Nothing here can be shot, and nothing here is
 * simulated. One mesh per kind (body and legs in one piece), so a hundred of them cost a handful of draw calls.
 */

/** A kind drawn in the mass; the rest (the Queen, the Ram) arrive on their own. */
const MASSED: SwarmKind[] = ['mite', 'skitter', 'strider', 'bulwark'];
/** In the dark beyond the lights the newer kinds are massed as the nearest of those four shapes: a mesh each would cost a draw call for a few dim pixels. */
const MASSED_AS: Partial<Record<EnemyKind, SwarmKind>> = { burrower: 'mite', stalker: 'skitter', spitter: 'strider', bloater: 'bulwark', mender: 'mite', howler: 'skitter' };
const CAPACITY = { high: 150, low: 48 };
/** How fast the mass closes up when bugs leave its head, tiles per second. */
const MARCH = 1.6;

/** Where a queue starts, which way it trails off, and how wide it fans out. */
interface Mouth { x: number; z: number; dx: number; dz: number }
interface Slot { kind: SwarmKind; mouth: number; s: number; lateral: number; seed: number; size: number }

/** Body and legs at rest in one geometry. */
function whole(model: BugModel, level: BugLevel): THREE.BufferGeometry {
  const pieces = [level.body.hull!.clone()];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (const mount of model.mounts) {
    // Legs caught in mid-stride, each side against the other.
    e.set(0, mount.yaw + mount.side * Math.sin(mount.phase) * 0.3, mount.action === 'walk' ? Math.max(0, -Math.cos(mount.phase)) * 0.3 : 0.1, 'YXZ');
    pieces.push(level.limbs[mount.part].clone().applyMatrix4(m.compose(new THREE.Vector3(mount.x, mount.y, mount.z), q.setFromEuler(e), one)));
  }
  const merged = mergeGeometries(pieces, false)!;
  for (const p of pieces) p.dispose();
  return merged;
}

const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export class Horde {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<SwarmKind, THREE.InstancedMesh>();
  private slots: Slot[] = [];
  private mouths: Mouth[] = [];
  private board: Board = LANE_BOARD;
  private last = 0;
  private key = '';
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  /** Two embers each: in the dark beyond the lights the mass is mostly eyes. */
  private readonly eyes: THREE.InstancedMesh;
  private readonly gaze = new Map<SwarmKind, THREE.Vector3>();

  constructor(bugs: BugSet, shell: THREE.Material, private readonly quality: 'high' | 'low') {
    this.group.visible = false;
    for (const kind of MASSED) {
      const model = bugs[kind];
      const mesh = new THREE.InstancedMesh(whole(model, model.swarm ?? model.far), shell, CAPACITY[quality]);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // The shell reads an instance colour (kit.ts): white leaves it as painted.
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY[quality] * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = `horde-${kind}`;
      this.group.add(mesh);
      this.meshes.set(kind, mesh);
      this.gaze.set(kind, model.eyes.clone());
    }
    const lens = new THREE.IcosahedronGeometry(0.035, 0);
    const pair = mergeGeometries([lens.clone().translate(-0.055, 0, 0), lens.clone().translate(0.055, 0, 0)])!;
    lens.dispose();
    this.eyes = new THREE.InstancedMesh(pair, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.75, 0.16), fog: false }), CAPACITY[quality]);
    this.eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.eyes.frustumCulled = false;
    this.eyes.count = 0;
    this.eyes.name = 'horde-eyes';
    this.group.add(this.eyes);
  }

  /** Shows the mass at these burrows, or hides it (null: free play keeps its empty desert). */
  setMouths(layout: 'lane' | 'siege', mouths: Mouth[] | null): void {
    this.board = layout === 'lane' ? LANE_BOARD : SIEGE_BOARD;
    this.mouths = mouths ?? [];
    this.slots = [];
    this.key = '';
    this.group.visible = !!mouths;
  }

  get size(): number { return this.group.visible ? this.slots.length : 0; }

  update(sim: CombatSim, time: number): void {
    if (!this.group.visible || !this.mouths.length) return;
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    const waiting = sim.over ? [] : sim.incoming(CAPACITY[this.quality]);
    this.assign(waiting);
    const counts = new Map<SwarmKind, number>();
    const rank = new Array<number>(this.mouths.length).fill(0);
    let seen = 0;
    for (const slot of this.slots) {
      const mouth = this.mouths[slot.mouth];
      const n = rank[slot.mouth]++;
      // Rows get wider away from the burrow, so the column is a wedge that ends in its mouth.
      const goal = 1.1 + Math.sqrt(n) * 1.05;
      slot.s = slot.s > goal ? Math.max(goal, slot.s - MARCH * dt) : goal;
      const width = Math.min(6.5, 0.5 + slot.s * 0.62);
      const side = (slot.lateral - 0.5) * 2 * width;
      const restless = Math.sin(time * 1.1 + slot.seed * 40) * 0.12;
      const x = mouth.x + mouth.dx * slot.s - mouth.dz * (side + restless), z = mouth.z + mouth.dz * slot.s + mouth.dx * (side + restless);
      const mesh = this.meshes.get(slot.kind)!, i = counts.get(slot.kind) ?? 0;
      if (i >= mesh.instanceMatrix.count) continue;
      counts.set(slot.kind, i + 1);
      const yaw = Math.atan2(mouth.x - x, mouth.z - z) + (slot.seed - 0.5) * 0.7 + Math.sin(time * 2.3 + slot.seed * 30) * 0.1;
      this.e.set(Math.sin(time * 9 + slot.seed * 50) * 0.04, yaw, Math.sin(time * 11 + slot.seed * 20) * 0.05);
      this.m.compose(this.p.set(x, groundHeight(x, z, this.board) + Math.abs(Math.sin(time * 8 + slot.seed * 60)) * 0.03, z), this.q.setFromEuler(this.e), this.s.setScalar(slot.size));
      mesh.setMatrixAt(i, this.m);
      const g = this.gaze.get(slot.kind)!;
      this.p.copy(g).applyMatrix4(this.m);
      this.eyes.setMatrixAt(seen++, this.m.compose(this.p, this.q, this.s.setScalar(slot.kind === 'mite' ? 0.8 : 1.25)));
    }
    this.eyes.count = seen;
    this.eyes.visible = seen > 0;
    if (seen) this.eyes.instanceMatrix.needsUpdate = true;
    for (const [kind, mesh] of this.meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.visible = mesh.count > 0;
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Follows the queue: bugs leave from its head, and a new wave walks in from behind. */
  private assign(waiting: readonly { kind: EnemyKind; side?: Side; route?: number }[]): void {
    const kinds = waiting.map((w) => ({ kind: MASSED_AS[w.kind] ?? modelKind(w.kind), mouth: this.mouthOf(w.side, w.route) }))
      .filter((w): w is { kind: SwarmKind; mouth: number } => !!w.kind && MASSED.includes(w.kind) && w.mouth >= 0);
    const key = kinds.map((k) => `${k.kind[0]}${k.kind[1]}${k.mouth}`).join('');
    if (key === this.key) return;
    // The new queue is the tail of the old one while a wave runs: keep those bugs where they stand.
    const tail = this.key.endsWith(key) ? this.slots.slice(this.slots.length - kinds.length) : null;
    const fresh = !this.key;
    this.key = key;
    if (tail) { this.slots = tail; return; }
    const rank = new Array<number>(this.mouths.length).fill(0);
    this.slots = kinds.map((k, i) => {
      const n = rank[k.mouth]++, seed = hash(i + 1);
      return { ...k, s: 1.1 + Math.sqrt(n) * 1.05 + (fresh ? 0 : 7), lateral: hash(i * 3.7 + 9), seed, size: 0.92 + hash(i + 77) * 0.3 };
    });
  }

  private mouthOf(side?: Side, route = 0): number {
    if (this.board === LANE_BOARD) return Math.min(route, this.mouths.length - 1);
    return side ? 'NESW'.indexOf(side) : 0;
  }

  dispose(): void {
    for (const mesh of [...this.meshes.values(), this.eyes]) { mesh.geometry.dispose(); mesh.dispose(); }
    (this.eyes.material as THREE.Material).dispose();
  }
}
