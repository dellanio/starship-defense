import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BURROWS, tileX as siegeX, tileZ as siegeZ } from '../../sim/siege/map.ts';
import type { SiegeMap } from '../../sim/siege/siegeMap.ts';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery } from '../sceneryLight.ts';

/**
 * Phase 4, Mine Seven (plan 2026-12-08-cenarios-4-10, Task 7): dusk over a worked-out mine. Rail lines with ore carts run out from the shafts
 * the swarm uses, winch frames stand over them, tailings heaps and floodlight masts with amber lamps (points of light above 2 m only) dot
 * the ground beyond the wall, and the old headframe stands over an abandoned shaft. Spoil heaps ring the horizon. Vertex colour only.
 */

const PI = Math.PI;
const RUST = 0x5a3c2a;
const STEEL = 0x3b3d3f;
const TIMBER = 0x4a3a2c;
const AMBER = 0xffb050;

/** Paints a geometry one flat colour (as a vertex colour) so pieces merge into one draw. */
function paint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex), colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** One metre of track: two rails on four sleepers, running along x. */
function trackPiece(): THREE.BufferGeometry {
  const parts = [paint(new THREE.BoxGeometry(1, 0.05, 0.06).translate(0, 0.07, -0.32), STEEL), paint(new THREE.BoxGeometry(1, 0.05, 0.06).translate(0, 0.07, 0.32), STEEL)];
  for (let k = 0; k < 4; k++) parts.push(paint(new THREE.BoxGeometry(0.14, 0.05, 0.9).translate(-0.375 + k * 0.25, 0.025, 0), TIMBER));
  return mergeGeometries(parts)!;
}

/** An ore cart: a tapered rusted bin on four wheels, heaped with grey rock. */
function cartGeometry(): THREE.BufferGeometry {
  const bin = new THREE.CylinderGeometry(0.5, 0.38, 0.45, 4, 1).rotateY(PI / 4).scale(1.3, 1, 0.8).translate(0, 0.42, 0);
  const parts = [paint(bin, RUST), paint(new THREE.IcosahedronGeometry(0.34, 0).scale(1.4, 0.45, 0.9).translate(0, 0.66, 0), 0x6b6862)];
  for (const x of [-0.32, 0.32]) for (const z of [-0.3, 0.3]) parts.push(paint(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8).rotateX(PI / 2).translate(x, 0.12, z), STEEL));
  return mergeGeometries(parts)!;
}

/** A winch frame over a shaft: two timber legs, a cross beam and a sheave wheel. */
function winchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.BoxGeometry(0.16, 2.6, 0.16).translate(0, 1.3, 0).rotateZ(s * 0.22).translate(s * 0.75, 0, 0), TIMBER));
    parts.push(paint(new THREE.BoxGeometry(0.12, 2.2, 0.12).translate(0, 1.1, 0).rotateX(0.45).translate(s * 0.5, 0, -0.6), TIMBER));
  }
  parts.push(paint(new THREE.BoxGeometry(1.4, 0.16, 0.2).translate(0, 2.5, 0), TIMBER));
  parts.push(paint(new THREE.TorusGeometry(0.32, 0.05, 6, 16).translate(0, 2.75, 0), STEEL));
  return mergeGeometries(parts)!;
}

/** A floodlight mast: a lattice-like pole with a lamp box on top. */
function mastGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 6).translate(0, 1.6, 0), STEEL),
    paint(new THREE.BoxGeometry(0.5, 0.06, 0.06).translate(0, 3.1, 0), STEEL),
    paint(new THREE.BoxGeometry(0.22, 0.18, 0.16).translate(-0.2, 3.22, 0), 0x2c2d2e),
    paint(new THREE.BoxGeometry(0.22, 0.18, 0.16).translate(0.2, 3.22, 0), 0x2c2d2e),
  ])!;
}

export function createMine(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const taken = (x: number, z: number) => ctx.blocked(x, z) || (!!place && Math.hypot(x - place.x, z - place.z) < 3);
  const area = { x0: -30, x1: 30, z0: -24, z1: 24 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  const matte = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.15 }), 'rock', { low, facet: 0, dust: 0.35, strata: 0, bump: 0.4, base: 0 });
  owned.push({ geometry: new THREE.BufferGeometry(), material: matte });
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    owned.push({ geometry, material: matte });
    group.add(mesh);
    return mesh;
  };

  // The open shafts: where the swarm climbs out, and where the rails start.
  const shafts: { x: number; z: number; out: [number, number] }[] = [];
  if (ctx.layout === 'siege') for (const side of Object.keys((ctx.map as SiegeMap).burrows) as (keyof typeof BURROWS)[]) {
    const t = BURROWS[side];
    const out = ({ N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] } as const)[side];
    shafts.push({ x: siegeX(t.col) + out[0] * 1.5, z: siegeZ(t.row) + out[1] * 1.5, out: [out[0], out[1]] });
  }

  // Rail lines: from beside each shaft, out and away along the ground, a metre of track at a time, stopping at anything in the way.
  const pieces: { x: number; z: number; yaw: number }[] = [];
  const lines: { x: number; z: number; dx: number; dz: number }[] = [];
  for (const sh of shafts) for (const k of [-1, 1]) {
    const side: [number, number] = [-sh.out[1] * k, sh.out[0] * k];
    lines.push({ x: sh.x + side[0] * 3.6 + sh.out[0] * 0.5, z: sh.z + side[1] * 3.6 + sh.out[1] * 0.5, dx: sh.out[0] * 0.8 + side[0] * 0.6, dz: sh.out[1] * 0.8 + side[1] * 0.6 });
  }
  if (place) lines.push({ x: place.x + 2.2, z: place.z + 0.5, dx: 0.9, dz: 0.45 });
  for (const line of lines) {
    const len = Math.hypot(line.dx, line.dz), dx = line.dx / len, dz = line.dz / len;
    for (let i = 0; i < (low ? 9 : 14); i++) {
      const x = line.x + dx * i, z = line.z + dz * i;
      if (ctx.blocked(x, z)) break;
      pieces.push({ x, z, yaw: -Math.atan2(dz, dx) });
    }
  }
  const track = instanced(trackPiece(), matte, pieces.length);
  pieces.forEach((t, i) => track.setMatrixAt(i, m.compose(p.set(t.x, ground(t.x, t.z), t.z), q.setFromEuler(e.set(0, t.yaw, 0)), s.set(1, 1, 1))));

  // Ore carts left standing on the rails.
  const cartAt = pieces.filter((_, i) => i % 5 === 3);
  const carts = instanced(cartGeometry(), matte, cartAt.length, true);
  cartAt.forEach((t, i) => carts.setMatrixAt(i, m.compose(p.set(t.x, ground(t.x, t.z), t.z), q.setFromEuler(e.set(0, t.yaw, 0)), s.set(1, 1, 1))));

  // Winch frames over the open shafts.
  const winches = instanced(winchGeometry(), matte, shafts.length, true);
  shafts.forEach((sh, i) => {
    const x = sh.x + sh.out[0] * 2.6, z = sh.z + sh.out[1] * 2.6;
    winches.setMatrixAt(i, m.compose(p.set(x, ground(x, z), z), q.setFromEuler(e.set(0, Math.atan2(sh.out[0], sh.out[1]), 0)), s.set(1, 1, 1)));
  });

  // The abandoned shaft under the headframe: a dark mouth in a timber collar.
  if (place) {
    const collar = new THREE.Mesh(paint(new THREE.CylinderGeometry(1.25, 1.35, 0.25, 4, 1).rotateY(PI / 4), TIMBER), matte);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.95, 4).rotateX(-PI / 2).rotateY(PI / 4), new THREE.MeshBasicMaterial({ color: 0x050403 }));
    const y = ground(place.x, place.z);
    collar.position.set(place.x, y + 0.08, place.z);
    hole.position.set(place.x, y + 0.22, place.z);
    owned.push({ geometry: collar.geometry, material: matte }, { geometry: hole.geometry, material: hole.material as THREE.Material });
    group.add(collar, hole);
  }

  // Tailings heaps: low cones of grey-brown spoil.
  const heaps = scatter({ rng, count: low ? 8 : 14, area, blocked: (x, z) => taken(x, z) || taken(x + 2, z) || taken(x - 2, z) || taken(x, z + 2) || taken(x, z - 2), minGap: 4 });
  const heapGeometry = new THREE.ConeGeometry(1, 1, 9, 2);
  const hp = heapGeometry.attributes.position;
  for (let i = 0; i < hp.count; i++) { const k = 1 + (noise2(hp.getX(i) * 3 + 1, hp.getZ(i) * 3) - 0.5) * 0.35; hp.setXYZ(i, hp.getX(i) * k, hp.getY(i), hp.getZ(i) * k); }
  heapGeometry.translate(0, 0.5, 0).computeVertexNormals();
  const heapMesh = instanced(heapGeometry, asScenery(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), 'rock', { low, facet: 0.35, dust: 0.4, base: 0.05 }), heaps.length);
  owned.push({ geometry: new THREE.BufferGeometry(), material: heapMesh.material as THREE.Material });
  heaps.forEach((h, i) => {
    const r = 1.2 + h.scale * 1.1;
    heapMesh.setMatrixAt(i, m.compose(p.set(h.x, ground(h.x, h.z) - 0.1, h.z), q.setFromEuler(e.set(0, h.yaw, 0)), s.set(r, 0.5 + h.scale * 0.6, r * 0.85)));
    heapMesh.setColorAt(i, color.set(0x5d574d).lerp(new THREE.Color(0x7a6a55), noise2(h.x * 0.3, h.z * 0.3)));
  });

  // Floodlight masts, each with two amber lamps: the only warm points, all high up.
  const mastSpots = scatter({ rng, count: low ? 4 : 7, area, blocked: taken, minGap: 7 });
  const masts = instanced(mastGeometry(), matte, mastSpots.length, true);
  const lamps = instanced(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(AMBER).multiplyScalar(2.2) }), mastSpots.length * 2);
  owned.push({ geometry: new THREE.BufferGeometry(), material: lamps.material as THREE.Material });
  mastSpots.forEach((ms, i) => {
    const y = ground(ms.x, ms.z);
    q.setFromEuler(e.set(0, ms.yaw, 0));
    masts.setMatrixAt(i, m.compose(p.set(ms.x, y, ms.z), q, s.set(1, 1, 1)));
    for (const k of [0, 1]) {
      const off = new THREE.Vector3(k ? 0.2 : -0.2, 3.22, 0.1).applyQuaternion(q);
      lamps.setMatrixAt(i * 2 + k, m.compose(p.set(ms.x + off.x, y + off.y, ms.z + off.z), q, s.set(1, 1, 1)));
    }
  });

  // The horizon: spoil heaps and the stumps of old workings against the dusk.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 300, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    const heap = Math.max(0, Math.sin(a * 9 + 0.7)) ** 2 * 5 + Math.max(0, Math.sin(a * 23 + 2.1)) ** 3 * 2.5;
    const stump = Math.abs(Math.sin(a * 61)) > 0.985 ? 3 : 0;
    rp.setY(i, top ? 1 + heap + stump : -10);
    (top ? far : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);

  const info: Record<string, number | string> = { rails: pieces.length, carts: cartAt.length, heaps: heaps.length, masts: mastSpots.length };
  return {
    info,
    update() { /* Nothing moves at Mine Seven but the dust (the look's weather) and the swarm. */ },
    dispose() {
      backdrop.remove(horizon);
      ring.dispose();
      (horizon.material as THREE.Material).dispose();
      for (const { geometry, material } of owned) { geometry.dispose(); material.dispose(); }
    },
  };
}
