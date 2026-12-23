import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { flowMaterial } from '../scenery/flow.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery } from '../sceneryLight.ts';

/**
 * Phase 5, Fungus Grove (plan 2026-12-08-cenarios-4-10, Task 8): a damp half-light under giant fungi. Tall stalks in bone and grey ochre with
 * a restrained cream glow breathing under the caps stand only at the far edge and the sides of the trail (the lane camera looks at 38°, so
 * nothing tall stands between it and the road), puffball clusters and shelf fungi on fallen logs fill the ground, spores drift, and a forest of
 * caps rings the horizon. Nothing purple. Vertex colour only.
 */

const PI = Math.PI;
const BONE = 0xa89e84;
const OCHRE = 0x8c8470;

function paint(g: THREE.BufferGeometry, from: number, to = from, h0 = 0, h1 = 1): THREE.BufferGeometry {
  const a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, THREE.MathUtils.clamp((p.getY(i) - h0) / (h1 - h0 || 1), 0, 1)).toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** A giant fungus one unit tall: a slightly bent stalk, a broad flat cap with a rim. */
function fungusGeometry(): THREE.BufferGeometry {
  const stalk = new THREE.CylinderGeometry(0.07, 0.11, 0.86, 8, 4, true).translate(0, 0.43, 0);
  const sp = stalk.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setX(i, sp.getX(i) + Math.sin(sp.getY(i) * 2.4) * 0.05);
  const cap = new THREE.SphereGeometry(0.42, 14, 6, 0, PI * 2, 0, PI / 2).scale(1, 0.38, 1).translate(0.04, 0.84, 0);
  const rim = new THREE.CylinderGeometry(0.42, 0.4, 0.04, 14, 1, true).translate(0.04, 0.84, 0);
  return mergeGeometries([paint(stalk, 0x5e584a, BONE, 0, 0.86), paint(cap, 0x5a5444, OCHRE, 0.84, 1.0), paint(rim, 0x4a4538)])!;
}

/** The gills under a cap: a disc and a short frill below the rim, which the oblique camera sees; they carry the glow. */
function gillGeometry(): THREE.BufferGeometry {
  const disc = new THREE.CircleGeometry(0.39, 14).rotateX(PI / 2).translate(0.04, 0.835, 0);
  const frill = new THREE.CylinderGeometry(0.37, 0.3, 0.07, 14, 1, true).translate(0.04, 0.8, 0);
  return mergeGeometries([disc.toNonIndexed(), frill.toNonIndexed()])!;
}

/** A cluster of puffballs, half a unit across. */
function puffGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z, r] of [[0, 0, 0.16], [0.18, 0.06, 0.11], [-0.12, 0.14, 0.09], [0.05, -0.17, 0.08]]) parts.push(paint(new THREE.SphereGeometry(r, 9, 6).scale(1, 0.8, 1).translate(x, r * 0.7, z), 0x6f6858, 0xa39a80, 0, r * 1.5));
  return mergeGeometries(parts)!;
}

/** A fallen log with shelf fungi along it. */
function logGeometry(): THREE.BufferGeometry {
  const parts = [paint(new THREE.CylinderGeometry(0.22, 0.26, 3, 8, 1).rotateZ(PI / 2).translate(0, 0.2, 0), 0x2e2a22, 0x3d372c, 0, 0.45)];
  for (let k = 0; k < 6; k++) parts.push(paint(new THREE.SphereGeometry(0.2, 8, 4, 0, PI * 2, 0, PI / 2).scale(1, 0.25, 0.8).translate(-1.2 + k * 0.48, 0.32 + (k % 2) * 0.1, (k % 2 ? 1 : -1) * 0.2), 0xb8ad90));
  return mergeGeometries(parts)!;
}

export function createGrove(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const nearLandmark = (x: number, z: number) => !!place && Math.hypot(x - place.x, z - place.z) < 4;
  const taken = (x: number, z: number) => ctx.blocked(x, z) || nearLandmark(x, z);
  // Tall things only beyond the far edge and the sides: in front of the board they would stand between the camera and the road.
  // Tall fungi only beyond the far edge and the sides: in front of the board they would stand between the camera and the road. Below the near
  // edge only short ones grow (a fungus h tall covers 1.3 h of ground up the screen at 38 degrees).
  const tallTaken = (x: number, z: number) => taken(x, z) || (Math.abs(x) < 10.4 && z > -6.6 && z < 7.8);
  const area = { x0: -30, x1: 30, z0: -22, z1: 18 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const matte = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), 'rock', { low, facet: 0, dust: 0.15, strata: 0.4, bump: 0.35, base: 0 });
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = shadow && !low;
    mesh.receiveShadow = true;
    owned.push({ geometry, material });
    group.add(mesh);
    return mesh;
  };

  // Giant fungi, 1.6 to 4.4 units tall, each with its glowing gills: most of them framing the board (the lane camera sees little beyond it),
  // the rest further out for the wide and portrait screens.
  const frame = { x0: -15, x1: 15, z0: -13, z1: 10 };
  const tall = [...scatter({ rng, count: low ? 18 : 30, area: frame, blocked: tallTaken, minGap: 1.3 }), ...scatter({ rng, count: low ? 8 : 14, area, blocked: (x, z) => tallTaken(x, z) || (Math.abs(x) < 15 && z > -13 && z < 10), minGap: 2 })];
  const fungi = instanced(fungusGeometry(), matte, tall.length, true);
  const glow = flowMaterial({ dark: 0x3a3527, hot: 0xb8ab84, speed: 0.12, pulse: 0.6 });
  glow.side = THREE.DoubleSide;
  const gills = instanced(gillGeometry(), glow, tall.length);
  tall.forEach((f, i) => {
    const h = (f.z >= 7.8 && Math.abs(f.x) < 10.4 ? 0.4 : 1) * (1.6 + (f.scale - 0.75) * 5.6), w = h * (0.75 + noise2(f.x, f.z) * 0.5);
    m.compose(p.set(f.x, ground(f.x, f.z) - 0.05, f.z), q.setFromEuler(e.set(0, f.yaw, (noise2(f.z, f.x) - 0.5) * 0.12)), s.set(w, h, w));
    fungi.setMatrixAt(i, m);
    gills.setMatrixAt(i, m);
  });

  // Puffball clusters close to the ground, also in front of the board (they are low).
  const puffs = scatter({ rng, count: low ? 40 : 80, area, blocked: taken, minGap: 0.9 });
  const puffMesh = instanced(puffGeometry(), matte, puffs.length);
  puffs.forEach((f, i) => puffMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z), f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.setScalar(0.5 + (f.scale - 0.75) * 1.2))));

  // Fallen logs carrying shelf fungi.
  const logs = scatter({ rng, count: low ? 5 : 9, area, blocked: (x, z) => taken(x, z) || taken(x + 1.6, z) || taken(x - 1.6, z), minGap: 4 });
  const logMesh = instanced(logGeometry(), matte, logs.length, true);
  logs.forEach((f, i) => logMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.06, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.setScalar(0.8 + f.scale * 0.5))));

  const weather = new WeatherVolume('spores', low, Math.floor(rng() * 1e6));
  group.add(weather.object);

  // The horizon: a forest of caps, darker as they stand nearer.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 320, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    // Each cap is a flattened bump; stalks are left to the haze.
    const caps = Math.max(0, Math.cos(a * 47) * 0.7 + Math.cos(a * 19 + 0.8) * 0.5) ** 0.6 * (0.6 + noise2(Math.cos(a) * 5 + 2, Math.sin(a) * 5 + 7));
    rp.setY(i, top ? 2.5 + caps * 7 : -10);
    (top ? far.clone().lerp(haze, 0.25 * (1 - caps)) : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);

  const info: Record<string, number | string> = { fungi: tall.length, puffs: puffs.length, logs: logs.length };
  return {
    info,
    update(time, _danger, _enemies, camera) {
      glow.uniforms.uTime.value = time;
      if (camera) weather.update(time, camera);
    },
    dispose() {
      group.remove(weather.object);
      weather.dispose();
      backdrop.remove(horizon);
      ring.dispose();
      (horizon.material as THREE.Material).dispose();
      for (const { geometry, material } of owned) { geometry.dispose(); material.dispose(); }
    },
  };
}
