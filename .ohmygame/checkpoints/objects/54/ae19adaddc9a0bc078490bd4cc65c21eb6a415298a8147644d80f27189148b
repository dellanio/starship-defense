import * as THREE from 'three';
import type { Projectile } from '../sim/sim.ts';

/**
 * The solid things weapons throw: rounds in flight with a short tracer, brass, ice, debris and bombs.
 * Everything is a fixed instanced pool; nothing is allocated per frame. See docs/art-direction.md.
 */

type RoundKind = Projectile['kind'];

function instanced(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}

function show(mesh: THREE.InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.visible = count > 0;
  if (count) mesh.instanceMatrix.needsUpdate = true;
}

/** A pointed slug lying along +Z, centred on the origin. */
function slug(length: number, radius: number, sides = 6): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0, -length / 2), new THREE.Vector2(radius * 0.85, -length / 2), new THREE.Vector2(radius, -length * 0.3),
    new THREE.Vector2(radius, length * 0.12), new THREE.Vector2(radius * 0.55, length * 0.36), new THREE.Vector2(0, length / 2),
  ];
  return new THREE.LatheGeometry(profile, sides).rotateX(Math.PI / 2);
}

/** A flat saw blade lying in the XZ plane, centred on the origin: an eight-pointed star with a hub hole. */
function blade(outer: number, inner: number, thickness: number): THREE.BufferGeometry {
  const star = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = i % 2 === 0 ? outer : inner;
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();
  const hub = new THREE.Path();
  hub.absarc(0, 0, inner * 0.35, 0, Math.PI * 2, true);
  star.holes.push(hub);
  return new THREE.ExtrudeGeometry(star, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2).rotateX(-Math.PI / 2);
}

/** A unit-long streak trailing along -Z, bright at the head and black (invisible when additive) at the tail. */
function streak(): THREE.BufferGeometry {
  const geometry = new THREE.OctahedronGeometry(1, 0);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    const tail = z < -0.5;
    position.setXYZ(i, position.getX(i), position.getY(i), z > 0.5 ? 0 : tail ? -1 : -0.18);
    const heat = tail ? 0 : z > 0.5 ? 1 : 0.7;
    colors.set([heat, heat * heat, heat ** 3], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

interface RoundStyle { body: () => THREE.BufferGeometry; metal: number; ember: number; tracer: number; length: number; width: number; capacity: number }

const ROUNDS: Record<RoundKind, RoundStyle> = {
  pulse: { body: () => slug(0.17, 0.032), metal: 0xd9ad4e, ember: 0x6a3a08, tracer: 0xffab3d, length: 0.55, width: 0.042, capacity: 120 },
  arc: { body: () => new THREE.IcosahedronGeometry(0.078, 0), metal: 0xaeb58a, ember: 0x3c4a10, tracer: 0xd8e04a, length: 0.4, width: 0.05, capacity: 40 },
  rail: { body: () => slug(0.36, 0.055, 8), metal: 0xb9bdc4, ember: 0x5a1c10, tracer: 0xff6a30, length: 0.83, width: 0.075, capacity: 24 },
  nova: { body: () => slug(0.24, 0.058, 8), metal: 0x383d28, ember: 0x120c04, tracer: 0, length: 0, width: 0, capacity: 60 },
  // A thrown saw blade: bright steel with a hot edge, spinning flat, no tracer (it is a solid thing).
  disc: { body: () => blade(0.2, 0.125, 0.022), metal: 0xdde4ee, ember: 0x5a2a10, tracer: 0, length: 0, width: 0, capacity: 24 },
  // A glob of foam: a lumpy acid-green blob that wobbles in flight, no tracer.
  polymer: { body: () => new THREE.IcosahedronGeometry(0.1, 1), metal: 0x8fd23c, ember: 0x2f5a0c, tracer: 0, length: 0, width: 0, capacity: 30 },
  // A fat mortar bomb: heavier and blunter than the Howitzer shell, dull bronze with a hot nose, no tracer.
  mortar: { body: () => slug(0.3, 0.085, 8), metal: 0x6b5a3c, ember: 0x2a1406, tracer: 0, length: 0, width: 0, capacity: 30 },
  // The Drone's bombs and missiles: a slim olive body with a short exhaust streak (the missile's motor; on a falling bomb it reads as its fall).
  drone: { body: () => slug(0.2, 0.045, 8), metal: 0x5f6a3c, ember: 0x2a1406, tracer: 0xffb060, length: 0.45, width: 0.05, capacity: 40 },
  // The Gunship's missiles: longer and darker than the Drone's, with a longer motor streak.
  gunship: { body: () => slug(0.26, 0.05, 8), metal: 0x4c5532, ember: 0x2a1406, tracer: 0xffb060, length: 0.6, width: 0.055, capacity: 24 },
  // The Overclock's acid flask: a squat glass canister, sickly yellow-green, tumbling in a short lob, no tracer.
  overclock: { body: () => new THREE.CylinderGeometry(0.07, 0.07, 0.17, 10), metal: 0xb6c84a, ember: 0x3c4a10, tracer: 0, length: 0, width: 0, capacity: 24 },
};

/** How high a lobbed round arcs (the sim's own numbers), so the shell noses over along the same parabola. */
const LOB: Partial<Record<RoundKind, number>> = { nova: 2.2, mortar: 3.4, overclock: 1.2 };

export class Rounds {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<RoundKind, { body: THREE.InstancedMesh; tracer: THREE.InstancedMesh | null }>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly counts: Record<RoundKind, number> = { pulse: 0, arc: 0, rail: 0, nova: 0, polymer: 0, disc: 0, mortar: 0, drone: 0, overclock: 0, gunship: 0 };

  constructor() {
    for (const [kind, style] of Object.entries(ROUNDS) as [RoundKind, RoundStyle][]) {
      const body = instanced(`round-${kind}`, style.body(),
        new THREE.MeshStandardMaterial({ color: style.metal, emissive: style.ember, metalness: 0.65, roughness: 0.45 }), style.capacity);
      const tracer = style.tracer ? instanced(`tracer-${kind}`, streak(), new THREE.MeshBasicMaterial({
        color: new THREE.Color(style.tracer).multiplyScalar(2.6), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }), style.capacity) : null;
      this.group.add(body);
      if (tracer) this.group.add(tracer);
      this.meshes.set(kind, { body, tracer });
    }
  }

  update(projectiles: readonly Projectile[], time: number): void {
    this.counts.pulse = this.counts.arc = this.counts.rail = this.counts.nova = this.counts.polymer = this.counts.disc = this.counts.mortar = this.counts.drone = this.counts.overclock = 0;
    for (const p of projectiles) {
      const style = ROUNDS[p.kind];
      const index = this.counts[p.kind];
      if (index >= style.capacity) continue;
      this.counts[p.kind]++;
      const { body, tracer } = this.meshes.get(p.kind)!;
      this.dir.set(p.tx - p.sx, p.ty - p.sy, p.tz - p.sz);
      const travel = this.dir.length();
      // A shell noses over along its parabola.
      const lob = LOB[p.kind];
      if (lob) this.dir.y += Math.cos(Math.min(1, p.t) * Math.PI) * Math.PI * lob;
      this.dir.normalize();
      this.q.setFromUnitVectors(this.forward, this.dir);
      const size = 1 + p.level * 0.1;
      this.p.set(p.x, p.y, p.z);
      if (p.kind === 'arc') this.spin.setFromAxisAngle(this.dir, time * 22 + p.id).multiply(this.q);
      // The blade spins flat about the vertical, whichever way it is flying.
      else if (p.kind === 'disc') this.spin.setFromAxisAngle(this.up, time * 38 + p.id);
      body.setMatrixAt(index, this.m.compose(this.p, p.kind === 'arc' || p.kind === 'disc' ? this.spin : this.q, this.s.set(size, size, size)));
      if (tracer) {
        // The streak never reaches back past where the round came from.
        const length = Math.min(style.length * size, Math.max(0.05, travel * Math.min(1, p.t)));
        tracer.setMatrixAt(index, this.m.compose(this.p, this.q, this.s.set(style.width * size, style.width * size, length)));
      }
    }
    for (const [kind, { body, tracer }] of this.meshes) {
      show(body, this.counts[kind]);
      if (tracer) show(tracer, this.counts[kind]);
    }
  }

  dispose(): void {
    for (const { body, tracer } of this.meshes.values()) {
      for (const mesh of tracer ? [body, tracer] : [body]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    }
  }
}

interface Piece {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  spin: number; turn: number; size: number; age: number; life: number;
}

export interface PieceStyle {
  gravity: number;
  /** Velocity lost per second, as an exponential rate. */
  drag: number;
  /** Fraction of the fall speed kept after hitting the deck. */
  bounce: number;
  /** Long pieces point where they fly instead of tumbling. */
  aligned: boolean;
}

const FLOOR = 0.07;

/** Loose objects with simple ballistics. A piece with a negative age has not been thrown yet. */
export class Pieces {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Piece[];
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, 1);

  constructor(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, private readonly style: PieceStyle) {
    this.mesh = instanced(name, geometry, material, capacity);
    this.pool = Array.from({ length: capacity }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, turn: 0, size: 1, age: 1, life: 0 }));
  }

  /** The oldest slot is recycled when the pool is full. */
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, turn: number, delay = 0): void {
    const piece = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    piece.x = x; piece.y = y; piece.z = z; piece.vx = vx; piece.vy = vy; piece.vz = vz;
    piece.size = size; piece.life = life; piece.age = -delay; piece.turn = turn; piece.spin = turn;
  }

  update(dt: number): void {
    let count = 0;
    const keep = Math.exp(-this.style.drag * dt);
    for (const piece of this.pool) {
      if (piece.age >= piece.life) continue;
      piece.age += dt;
      if (piece.age >= piece.life) continue;
      if (piece.age < 0) continue;
      piece.vy -= this.style.gravity * dt;
      piece.vx *= keep; piece.vz *= keep;
      piece.x += piece.vx * dt; piece.y += piece.vy * dt; piece.z += piece.vz * dt;
      const moving = piece.y > FLOOR + 0.001 || Math.abs(piece.vy) > 0.25;
      if (piece.y < FLOOR) {
        piece.y = FLOOR;
        piece.vy = Math.abs(piece.vy) * this.style.bounce;
        piece.vx *= 0.55; piece.vz *= 0.55;
      }
      if (moving) piece.spin += dt * 14;
      if (this.style.aligned) {
        this.q.setFromUnitVectors(this.forward, this.axis.set(piece.vx, piece.vy, piece.vz).normalize());
      } else {
        this.q.setFromAxisAngle(this.axis.set(Math.sin(piece.turn), 0.6, Math.cos(piece.turn)).normalize(), piece.spin);
      }
      // Shrink away at the end instead of popping.
      const fade = Math.min(1, (piece.life - piece.age) / 0.25);
      this.mesh.setMatrixAt(count++, this.m.compose(this.p.set(piece.x, piece.y, piece.z), this.q, this.s.setScalar(piece.size * fade)));
    }
    show(this.mesh, count);
  }

  clear(): void {
    for (const piece of this.pool) piece.age = piece.life;
    this.next = 0;
    show(this.mesh, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export interface Ordnance { casings: Pieces; shards: Pieces; debris: Pieces; bombs: Pieces }

export function createOrdnance(lowQuality: boolean): Ordnance {
  const metal = (color: number, emissive: number, roughness: number) =>
    new THREE.MeshStandardMaterial({ color, emissive, metalness: 0.8, roughness });
  return {
    casings: new Pieces('casings', new THREE.CylinderGeometry(0.018, 0.018, 0.085, 6), metal(0xd8a845, 0x241503, 0.3), lowQuality ? 40 : 110,
      { gravity: 9, drag: 0.6, bounce: 0.35, aligned: false }),
    shards: new Pieces('shards', new THREE.OctahedronGeometry(0.06, 0).scale(0.55, 0.55, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xcfe6f2, emissive: 0x15333f, metalness: 0.1, roughness: 0.18 }), lowQuality ? 60 : 140,
      { gravity: 2.4, drag: 2.6, bounce: 0.1, aligned: true }),
    debris: new Pieces('debris', new THREE.TetrahedronGeometry(0.07, 0),
      new THREE.MeshStandardMaterial({ color: 0x5b4a3a, metalness: 0.15, roughness: 0.9, flatShading: true }), lowQuality ? 50 : 130,
      { gravity: 11, drag: 0.5, bounce: 0.3, aligned: false }),
    bombs: new Pieces('bombs', slug(0.5, 0.12, 8), metal(0x7a7f62, 0x2a1805, 0.45), 18,
      { gravity: 0, drag: 0, bounce: 0, aligned: true }),
  };
}
