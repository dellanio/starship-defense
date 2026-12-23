import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LaneMap } from '../../sim/laneMap.ts';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { flowMaterial } from '../scenery/flow.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery } from '../sceneryLight.ts';

/**
 * Phase 9, Ash Fields (plan 2026-12-08-cenarios-4-10, Task 11a): a dead plain of basalt under grey ash. Lava fissures run only through the
 * blocked tiles of the board (the ash a pad will not take), each in a dark lip of bare basalt where the heat keeps the ash off; pale regrowth
 * pushes through the ash away from the heat; basalt blocks lie beyond the board; ash falls; a ridge with a far smoking cone rings the horizon
 * under a pale orange sun. The lava is redder and darker than the amber of the swarm.
 */

const PI = Math.PI;
const LAVA = 0xb8401e;
const BASALT = 0x1a1918;

function paint(g: THREE.BufferGeometry, from: number, to = from, h0 = 0, h1 = 1): THREE.BufferGeometry {
  const a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, THREE.MathUtils.clamp((p.getY(i) - h0) / (h1 - h0 || 1), 0, 1)).toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** A tuft of pale regrowth: a few thin blades. */
function sproutGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * PI * 2;
    parts.push(paint(new THREE.ConeGeometry(0.025, 0.28 + (k % 2) * 0.1, 3).translate(0, 0.15, 0).rotateZ(Math.cos(a) * 0.35).rotateX(Math.sin(a) * 0.35).translate(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), 0x6f7564, 0xc9ccb4, 0, 0.35));
  }
  return mergeGeometries(parts)!;
}

export function createAsh(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const map = ctx.map as LaneMap;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

  // The crack network: short walks from tile to neighbouring blocked tile, so every fissure stays inside the blocked ground.
  const key = (c: number, r: number) => `${c},${r}`;
  const blockedTiles = new Set(map.blocked.map(([c, r]) => key(c, r)));
  const isBlockedTile = (x: number, z: number) => blockedTiles.has(key(Math.round(x + (map.cols - 1) / 2), Math.round(z + (map.rows - 1) / 2)));
  const walks: { x: number; z: number }[][] = [];
  const tiles = [...map.blocked];
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let w = 0; w < (low ? 7 : 11) && tiles.length; w++) {
    let [c, r] = tiles[Math.floor(rng() * tiles.length)];
    let dir = Math.floor(rng() * 4);
    const walk = [{ x: map.tileX(c) + (rng() - 0.5) * 0.5, z: map.tileZ(r) + (rng() - 0.5) * 0.5 }];
    for (let k = 0; k < 6; k++) {
      // Mostly straight on, sometimes a turn; stop where no blocked tile goes on.
      const order = [dir, (dir + 1) % 4, (dir + 3) % 4];
      if (rng() < 0.3) order.reverse();
      const next = order.find((d) => blockedTiles.has(key(c + steps[d][0], r + steps[d][1])));
      if (next === undefined) break;
      dir = next;
      c += steps[dir][0];
      r += steps[dir][1];
      walk.push({ x: map.tileX(c) + (rng() - 0.5) * 0.6, z: map.tileZ(r) + (rng() - 0.5) * 0.6 });
    }
    if (walk.length > 1) walks.push(walk);
  }
  // Each stretch is cut into jagged pieces; the lava runs narrow inside a wider lip of bare basalt.
  const lavaPos: number[] = [], lipPos: number[] = [];
  const crackPoints: { x: number; z: number }[] = [];
  let fissures = 0;
  const strip = (out: number[], a: { x: number; z: number }, b: { x: number; z: number }, wa: number, wb: number, y: number) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
    const ya = ground(a.x, a.z) + y, yb = ground(b.x, b.z) + y;
    const A = [a.x + nx * wa, ya, a.z + nz * wa], B = [a.x - nx * wa, ya, a.z - nz * wa], C = [b.x + nx * wb, yb, b.z + nz * wb], D = [b.x - nx * wb, yb, b.z - nz * wb];
    // Wound counter-clockwise seen from above, so the faces point up.
    out.push(...A, ...C, ...B, ...B, ...C, ...D);
  };
  for (const walk of walks) {
    for (let i = 1; i < walk.length; i++) {
      const a = walk[i - 1], b = walk[i];
      fissures += 1;
      const pieces = 5;
      let prev = a, prevW = 0.02;
      for (let k = 1; k <= pieces; k++) {
        const t = k / pieces;
        const jitter = k === pieces ? 0 : (rng() - 0.5) * 0.1;
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
        const pt = { x: a.x + dx * t - dz / len * jitter, z: a.z + dz * t + dx / len * jitter };
        const w = k === pieces && i === walk.length - 1 ? 0.02 : 0.05 + rng() * 0.05;
        strip(lipPos, prev, pt, 0.26, 0.26, 0.012);
        strip(lavaPos, prev, pt, prevW, w, 0.03);
        crackPoints.push(pt);
        prev = pt;
        prevW = w;
      }
    }
  }
  const lipGeometry = new THREE.BufferGeometry();
  lipGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lipPos, 3));
  lipGeometry.computeVertexNormals();
  const lipMaterial = asScenery(new THREE.MeshStandardMaterial({ color: BASALT, roughness: 0.95, metalness: 0 }), 'ground', { low });
  const lip = new THREE.Mesh(lipGeometry, lipMaterial);
  lip.receiveShadow = true;
  const lavaGeometry = new THREE.BufferGeometry();
  lavaGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lavaPos, 3));
  const lava = new THREE.Mesh(lavaGeometry, flowMaterial({ dark: 0x2a0c06, hot: new THREE.Color(LAVA).multiplyScalar(0.8).getHex(), speed: 0.1, pulse: 0.5 }));
  owned.push({ geometry: lipGeometry, material: lipMaterial }, { geometry: lavaGeometry, material: lava.material as THREE.Material });
  group.add(lip, lava);

  const nearCrack = (x: number, z: number, r: number) => crackPoints.some((c) => Math.abs(c.x - x) < r && Math.abs(c.z - z) < r);
  const nearLandmark = (x: number, z: number) => !!place && Math.hypot(x - place.x, z - place.z) < 3.6;
  // Off the field, or on blocked ground away from the heat.
  const taken = (x: number, z: number) => nearLandmark(x, z) || (ctx.blocked(x, z) && !isBlockedTile(x, z)) || nearCrack(x, z, 0.45);
  const area = { x0: -30, x1: 30, z0: -22, z1: 18 };
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    owned.push({ geometry, material });
    group.add(mesh);
    return mesh;
  };

  // Pale regrowth pushing through the ash.
  const sprouts = scatter({ rng, count: low ? 60 : 110, area: { x0: -16, x1: 16, z0: -12, z1: 10 }, blocked: taken, minGap: 0.5 });
  const sproutMesh = instanced(sproutGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), sprouts.length);
  sprouts.forEach((f, i) => sproutMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z), f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.setScalar(0.6 + (f.scale - 0.75) * 1.4))));

  // Basalt blocks beyond the board, columnar and cracked.
  const blocks = scatter({ rng, count: low ? 18 : 32, area, blocked: (x, z) => ctx.blocked(x, z) || nearLandmark(x, z), minGap: 1.6 });
  const blockMesh = instanced(paint(new THREE.CylinderGeometry(0.5, 0.56, 1, 6, 1).translate(0, 0.5, 0), 0x141312, 0x3a3734, 0, 1), asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), 'rock', { low, facet: 0.9, dust: 0.6, base: 0 }), blocks.length, true);
  blocks.forEach((f, i) => {
    const h = 0.3 + (f.scale - 0.75) * 2.4;
    blockMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.05, f.z), q.setFromEuler(e.set((noise2(f.x, f.z) - 0.5) * 0.3, f.yaw, (noise2(f.z, f.x) - 0.5) * 0.3)), s.set(0.35 + f.scale * 0.45, h, 0.35 + f.scale * 0.45)));
  });

  const weather = new WeatherVolume('ash', low, Math.floor(rng() * 1e6));
  group.add(weather.object);

  // The horizon: a dark ridge with a far cone trailing smoke.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 320, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon), dark = new THREE.Color(0x2a2724);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    // The cone stands to the north-west; the rest is a low broken ridge.
    const cone = Math.max(0, 1 - Math.abs(a + 1.9) / 0.22);
    const ridge = noise2(Math.cos(a) * 4 + 3, Math.sin(a) * 4 + 8) * 3.5;
    rp.setY(i, top ? 1.5 + ridge + cone * 16 : -10);
    (top ? far.clone().lerp(dark, 0.35 + cone * 0.3) : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);
  // Its smoke: a dark plume leaning downwind.
  const plumeGeometry = new THREE.PlaneGeometry(14, 40, 1, 8).translate(0, 20, 0);
  const pp = plumeGeometry.attributes.position, pc = new Float32Array(pp.count * 4);
  for (let i = 0; i < pp.count; i++) {
    const v = pp.getY(i) / 40;
    pp.setX(i, pp.getX(i) * (0.3 + v * 1.2) + v * v * 18);
    pc.set([0.22, 0.2, 0.19, (1 - v) * 0.7], i * 4);
  }
  plumeGeometry.setAttribute('color', new THREE.BufferAttribute(pc, 4));
  const plume = new THREE.Mesh(plumeGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  plume.position.set(Math.cos(-1.9) * 100, 15, Math.sin(-1.9) * 100);
  plume.lookAt(0, 15, 0);
  backdrop.add(plume);

  const info: Record<string, number | string> = { fissures, sprouts: sprouts.length, blocks: blocks.length };
  return {
    info,
    update(time, _danger, _enemies, camera) {
      (lava.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
      if (camera) weather.update(time, camera);
    },
    dispose() {
      group.remove(weather.object);
      weather.dispose();
      backdrop.remove(horizon, plume);
      ring.dispose();
      plumeGeometry.dispose();
      (horizon.material as THREE.Material).dispose();
      (plume.material as THREE.Material).dispose();
      for (const { geometry, material } of owned) { geometry.dispose(); material.dispose(); }
    },
  };
}
