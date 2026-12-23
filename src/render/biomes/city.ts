import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import { windMaterial, windPhases } from '../scenery/wind.ts';
import { asBuilding } from '../buildings.ts';
import { fanGeometry } from './marsh.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery, clump } from '../sceneryLight.ts';

/**
 * Phase 8, Fallen City (plan 2026-12-08-cenarios-4-10, Task 10): a rainy night in a colony town that fell. Broken concrete shells with rebar
 * sticking out of their torn tops stand beyond the wall, fallen slabs and rubble heaps around them, the flora of Hadra (the teal fans and sage
 * moss of the Acid Marsh) taking the gaps; the slate ground holds puddles that catch the transport's white floodlights; rain falls; the pale
 * streak of the orbital wreck crosses the sky. Vertex colour only: the siege phones have no texture to spare (ledger Task 4).
 */

const PI = Math.PI;
const CONCRETE = 0x6c767d;
const STAIN = 0x3f4b55;
const REBAR = 0x5a3a2a;

function paint(g: THREE.BufferGeometry, from: number, to = from, h0 = 0, h1 = 1): THREE.BufferGeometry {
  const a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, THREE.MathUtils.clamp((p.getY(i) - h0) / (h1 - h0 || 1), 0, 1)).toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** A wall one unit long and tall with a torn top, a window hole, and rebar out of the break. */
function wallGeometry(seed: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // The wall is built of columns of different heights, so its top is broken; one column stops low to leave a window gap.
  const columns = 6;
  for (let k = 0; k < columns; k++) {
    const top = k === 2 ? 0.35 : 0.55 + noise2(seed + k * 0.9, seed * 0.3) * 0.45;
    const x = -0.5 + (k + 0.5) / columns;
    parts.push(paint(new THREE.BoxGeometry(1 / columns, top, 0.14).translate(x, top / 2, 0), STAIN, CONCRETE, 0, 0.6));
    if (k === 2) parts.push(paint(new THREE.BoxGeometry(1 / columns, 0.1, 0.14).translate(x, 0.9, 0), CONCRETE));
    if (k % 2 === 1) parts.push(paint(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 3).rotateZ((noise2(k, seed) - 0.5) * 0.8).translate(x, top + 0.08, 0), REBAR));
  }
  return mergeGeometries(parts)!;
}

/** A building shell: two walls meeting in a corner, a slab of floor hanging off them. */
function shellGeometry(seed: number): THREE.BufferGeometry {
  const a = wallGeometry(seed);
  const b = wallGeometry(seed + 5).rotateY(PI / 2).translate(-0.5, 0, 0.5);
  const floor = paint(new THREE.BoxGeometry(0.7, 0.05, 0.6).rotateZ(-0.18).translate(-0.1, 0.5, 0.32), 0x575f66);
  return mergeGeometries([a, b, floor])!;
}

/** A heap of rubble: broken blocks in a low mound. */
function rubbleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z, r, y] of [[0, 0, 0.32, 0.08], [0.28, 0.1, 0.18, 0.02], [-0.22, 0.2, 0.2, 0.02], [0.08, -0.26, 0.16, 0.02], [-0.1, 0.02, 0.15, 0.28]]) {
    parts.push(paint(new THREE.DodecahedronGeometry(r, 0).scale(1, 0.6, 1).translate(x, y, z), 0x434c53, 0x6a737a, -0.1, 0.4));
  }
  return mergeGeometries(parts)!;
}

export function createCity(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const nearLandmark = (x: number, z: number) => !!place && Math.hypot(x - place.x, z - place.z) < 4;
  const taken = (x: number, z: number) => ctx.blocked(x, z) || nearLandmark(x, z);
  const area = { x0: -32, x1: 32, z0: -26, z1: 24 };
  // The lane camera stands south: whatever is tall stays beyond the far edge of the board.
  const hides = (z: number) => ctx.layout === 'lane' && z > -board.flatZ;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const concrete = asBuilding(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), 'concrete', { low });
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = shadow && !low;
    mesh.receiveShadow = true;
    owned.push({ geometry, material });
    group.add(mesh);
    return mesh;
  };

  // Ruins: building shells 2 to 5 units tall and loose wall stretches, all beyond the wall, never on the field.
  const shellSpots = scatter({ rng, count: low ? 8 : 14, area, blocked: (x, z) => hides(z) || taken(x, z) || taken(x + 1.5, z + 1.5) || taken(x - 1.5, z - 1.5), minGap: 3.6 });
  const shells = instanced(shellGeometry(3), concrete, shellSpots.length, true);
  shellSpots.forEach((f, i) => {
    const w = 2.4 + (f.scale - 0.75) * 3, h = 2 + (f.scale - 0.75) * 6;
    shells.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.05, f.z), q.setFromEuler(e.set(0, Math.round(f.yaw / (PI / 2)) * (PI / 2) + (noise2(f.x, f.z) - 0.5) * 0.2, 0)), s.set(w, h, w)));
  });
  const wallSpots = scatter({ rng, count: low ? 10 : 18, area, blocked: (x, z) => hides(z) || taken(x, z) || taken(x + 1, z) || taken(x - 1, z), minGap: 2.2 });
  const walls = instanced(wallGeometry(11), concrete, wallSpots.length, true);
  wallSpots.forEach((f, i) => walls.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.05, f.z), q.setFromEuler(e.set(0, f.yaw, (noise2(f.z, f.x) - 0.5) * 0.12)), s.set(1.8 + f.scale, 1.2 + f.scale * 1.4, 1.6))));

  // Fallen slabs and rubble heaps around the ruins.
  const slabSpots = scatter({ rng, count: low ? 10 : 18, area, blocked: taken, minGap: 1.6 });
  const slabs = instanced(paint(new THREE.BoxGeometry(1, 0.08, 0.7), 0x4f585f, 0x6a737a, -0.04, 0.04), concrete, slabSpots.length, true);
  slabSpots.forEach((f, i) => slabs.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) + 0.1, f.z), q.setFromEuler(e.set((noise2(f.x, f.z) - 0.5) * 0.5, f.yaw, (noise2(f.z, f.x) - 0.5) * 0.6)), s.setScalar(0.9 + f.scale))));
  const rubbleSpots = scatter({ rng, count: low ? 22 : 40, area, blocked: taken, minGap: 1 });
  const rubble = instanced(rubbleGeometry(), concrete, rubbleSpots.length);
  rubbleSpots.forEach((f, i) => rubble.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.03, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.setScalar(0.8 + (f.scale - 0.75) * 2.4))));

  // The flora of Hadra taking the gaps: sage moss in drifts and teal fans.
  const color = new THREE.Color();
  const mossSpots = scatter({ rng, count: low ? 70 : 130, area, blocked: taken, minGap: 0.6 });
  const moss = instanced(clump(), asScenery(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }), 'rock', { low, facet: 0, dust: 1, cap: 0, strata: 0, bump: 1.2, base: -0.05, sky: 1.6 }), mossSpots.length);
  mossSpots.forEach((f, i) => {
    const k = noise2(f.x * 0.6, f.z * 0.6);
    moss.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) + 0.02, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.set(0.7 + k, 0.2 + k * 0.1, 0.6 + k * 0.7).multiplyScalar(0.3)));
    moss.setColorAt(i, color.set(0x3a4f46).lerp(new THREE.Color(0x667e72), k));
  });
  const fanSpots = scatter({ rng, count: low ? 14 : 26, area, blocked: taken, minGap: 1.2 });
  const fans = instanced(fanGeometry(), windMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }), { amplitude: 0.05, translucency: 0.45 }), fanSpots.length);
  fanSpots.forEach((f, i) => fans.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z), f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.setScalar(0.6 + (f.scale - 0.75) * 1.2))));
  windPhases(fans.geometry, fans);

  const weather = new WeatherVolume('rain', low, Math.floor(rng() * 1e6));
  group.add(weather.object);

  // The horizon: a broken skyline of dead towers, and the pale streak of the orbital wreck across the sky.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 360, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    // Blocks of different heights, stepped: a skyline, broken where a tower fell.
    const block = Math.floor((a + PI) * 30);
    const h = noise2(block * 0.37, 2.1) > 0.35 ? 3 + noise2(block * 0.71, 5.3) * 12 : 1.5 + noise2(block * 0.2, 1) * 2;
    rp.setY(i, top ? h : -10);
    (top ? far : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);
  const streakGeometry = new THREE.PlaneGeometry(120, 1.6, 24, 1);
  const sp = streakGeometry.attributes.position, sc = new Float32Array(sp.count * 4);
  // Bright at the head, fading along the tail.
  for (let i = 0; i < sp.count; i++) { const u = (sp.getX(i) + 60) / 120; sc.set([0.78, 0.8, 0.82, Math.pow(u, 1.8) * 0.55 * (1 - Math.abs(sp.getY(i)) / 0.8 * 0.6)], i * 4); }
  streakGeometry.setAttribute('color', new THREE.BufferAttribute(sc, 4));
  const streak = new THREE.Mesh(streakGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  streak.position.set(-10, 62, -85);
  streak.rotation.set(0.5, 0.15, -0.32);
  backdrop.add(streak);

  const info: Record<string, number | string> = { ruins: shellSpots.length + wallSpots.length, rubble: rubbleSpots.length, flora: mossSpots.length + fanSpots.length };
  return {
    info,
    update(time, _danger, _enemies, camera) {
      if (camera) weather.update(time, camera);
    },
    dispose() {
      group.remove(weather.object);
      weather.dispose();
      backdrop.remove(horizon, streak);
      ring.dispose();
      streakGeometry.dispose();
      (horizon.material as THREE.Material).dispose();
      (streak.material as THREE.Material).dispose();
      const seen = new Set<unknown>();
      for (const { geometry, material } of owned) {
        if (!seen.has(geometry)) { seen.add(geometry); geometry.dispose(); }
        if (!seen.has(material)) { seen.add(material); material.dispose(); }
      }
    },
  };
}
