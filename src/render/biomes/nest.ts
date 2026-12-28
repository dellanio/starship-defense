import * as THREE from 'three';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { flowMaterial } from '../scenery/flow.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery } from '../sceneryLight.ts';

/**
 * Phase 10, Mother Nest (plan 2026-12-08-cenarios-4-10, Task 11b): a cavern dug by the swarm, with no sky. Organic walls close round the field
 * just beyond the burrows; their lower part is dark and matte, and only above 1.5 units do amber veins glow, breathing slowly; threads hang from
 * a ceiling out of frame and sway; resin knots and egg clusters lie by the walls; dust hangs in the air. The floor stays dark and unsaturated
 * and the light is cold, so the amber swarm is the warmest thing on the field. Vertex colour only.
 */

const PI = Math.PI;
const FLESH = 0x2e211b;
const RIDGE = 0x4a3a30;
const AMBER = 0xf0a33a;

/** Where the cavern wall stands at angle a: a rounded rectangle that hugs the board and the burrow mouths from outside. */
function wallRadius(a: number): number {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  // A superellipse (power 4) of half-axes 18.6 by 15.
  return 1 / Math.pow(Math.pow(c / 18.6, 4) + Math.pow(s / 15, 4), 0.25);
}

/** How much of the wall's height stands at angle a: full at the back, a low lip on the camera's side (+z), where a tall wall would hide the field. */
function wallRise(a: number): number {
  const t = THREE.MathUtils.clamp((0.55 - Math.sin(a)) / 0.9, 0, 1);
  return 0.06 + 0.94 * t * t * (3 - 2 * t);
}

export function createNest(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

  // The wall: a lumpy band leaning inward over the field, dark flesh low and lighter ridges high.
  const segments = low ? 72 : 160, rings = 6, height = 12;
  const wall = new THREE.BufferGeometry();
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const low0 = new THREE.Color(FLESH), high0 = new THREE.Color(RIDGE), c = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const v = j / rings, y = v * height;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * PI * 2;
      const lump = (noise2(Math.cos(a) * 6 + v * 3, Math.sin(a) * 6 - v * 2) - 0.5) * 2.2;
      // The wall leans in as it rises, a cave and not a cliff.
      const rise = wallRise(a);
      const r = wallRadius(a) + 0.6 + lump - v * v * 4 * rise;
      pos.push(Math.cos(a) * r, y * rise - 0.3, Math.sin(a) * r);
      c.copy(low0).lerp(high0, v).multiplyScalar(0.8 + noise2(a * 9, v * 4) * 0.4).toArray(col, col.length);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, b = a + segments + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wall.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  wall.setIndex(idx);
  wall.computeVertexNormals();
  const wallMaterial = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide }), 'rock', { low, facet: 0, dust: 0, strata: 0.8, bump: 0.9 });
  const wallMesh = new THREE.Mesh(wall, wallMaterial);
  wallMesh.receiveShadow = true;
  owned.push({ geometry: wall, material: wallMaterial });
  group.add(wallMesh);

  // Amber veins on the wall, only above 1.5 units, breathing.
  const veinCount = low ? 26 : 44;
  const veinGeometry = low ? new THREE.SphereGeometry(1, 7, 4) : new THREE.SphereGeometry(1, 10, 6);
  const glow = flowMaterial({ dark: 0x24120a, hot: new THREE.Color(AMBER).multiplyScalar(0.55).getHex(), speed: 0.06, pulse: 0.7 });
  const veins = new THREE.InstancedMesh(veinGeometry, glow, veinCount);
  const veinBase: { x: number; y: number; z: number; a: number; w: number; h: number; phase: number }[] = [];
  for (let i = 0; i < veinCount; i++) {
    // Only on the tall part of the wall, away from the camera.
    const a = PI + (i / (veinCount - 1) - 0.5) * PI * 1.25 + (rng() - 0.5) * 0.08;
    const top = height * wallRise(a);
    const y = 1.5 + 0.6 + rng() * Math.max(0.5, top - 3);
    const v = y / height;
    const r = wallRadius(a) + 0.6 - v * v * 4 * wallRise(a) - 0.15;
    veinBase.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, a, w: 0.5 + rng() * 1.2, h: 0.25 + rng() * 0.5, phase: rng() * PI * 2 });
  }
  owned.push({ geometry: veinGeometry, material: glow });
  group.add(veins);

  // Threads hanging from the ceiling out of frame, in the corners and beside the burrows, never over the field.
  const nearLandmark = (x: number, z: number) => !!place && Math.hypot(x - place.x, z - place.z) < 3;
  const inside = (x: number, z: number) => Math.hypot(x, z) < wallRadius(Math.atan2(z, x)) - 1.2;
  // Threads only behind the field and at its far sides: hanging from above, nearer ones would cross the field on screen.
  const taken = (x: number, z: number) => ctx.blocked(x, z) || nearLandmark(x, z) || !inside(x, z) || z > -2 - Math.max(0, 14 - Math.abs(x)) * 0.4;
  const threadSpots = scatter({ rng, count: low ? 24 : 40, area: { x0: -20, x1: 20, z0: -17, z1: 17 }, blocked: taken, minGap: 0.9 });
  const threadGeometry = new THREE.CylinderGeometry(0.018, 0.012, 1, 4, 1, true).translate(0, -0.5, 0);
  const threadMaterial = new THREE.MeshStandardMaterial({ color: 0xbfb29a, roughness: 0.6, metalness: 0 });
  const threads = new THREE.InstancedMesh(threadGeometry, threadMaterial, Math.max(1, threadSpots.length));
  threads.count = threadSpots.length;
  const dropGeometry = new THREE.SphereGeometry(0.07, low ? 4 : 6, low ? 2 : 4).scale(1, 1.5, 1);
  const dropMaterial = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.25, metalness: 0 });
  const drops = new THREE.InstancedMesh(dropGeometry, dropMaterial, Math.max(1, threadSpots.length));
  drops.count = threadSpots.length;
  const threadBase = threadSpots.map((f) => ({ x: f.x, z: f.z, top: 13, end: ground(f.x, f.z) + 1.4 + (f.scale - 0.75) * 7, phase: f.yaw }));
  owned.push({ geometry: threadGeometry, material: threadMaterial }, { geometry: dropGeometry, material: dropMaterial });
  group.add(threads, drops);

  // Resin knots and egg clusters along the foot of the wall.
  const eggSpots = scatter({ rng, count: low ? 30 : 56, area: { x0: -21, x1: 21, z0: -18, z1: 18 }, blocked: (x, z) => ctx.blocked(x, z) || nearLandmark(x, z) || !inside(x, z), minGap: 0.8 });
  const eggGeometry = new THREE.SphereGeometry(0.22, low ? 6 : 8, low ? 4 : 6).scale(1, 1.25, 1).translate(0, 0.2, 0);
  const eggMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0 });
  const eggs = new THREE.InstancedMesh(eggGeometry, eggMaterial, Math.max(1, eggSpots.length));
  eggs.count = eggSpots.length;
  const tone = new THREE.Color();
  eggSpots.forEach((f, i) => {
    eggs.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.05, f.z), q.setFromEuler(e.set((noise2(f.x, f.z) - 0.5) * 0.5, f.yaw, 0)), s.setScalar(0.7 + (f.scale - 0.75) * 1.6)));
    eggs.setColorAt(i, tone.set(0x5a4636).lerp(new THREE.Color(0x8a7458), noise2(f.x * 0.7, f.z * 0.7)));
  });
  eggs.receiveShadow = true;
  eggs.castShadow = !low;
  owned.push({ geometry: eggGeometry, material: eggMaterial });
  group.add(eggs);

  const weather = new WeatherVolume('embers', low, Math.floor(rng() * 1e6));
  group.add(weather.object);

  // No sky: the backdrop is the dark of the cave all round.
  const domeGeometry = new THREE.SphereGeometry(100, 24, 12);
  const dome = new THREE.Mesh(domeGeometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.sky.horizon), side: THREE.BackSide }));
  backdrop.add(dome);

  const info: Record<string, number | string> = { threads: threadSpots.length, veins: veinCount, eggs: eggSpots.length };
  const place3 = (time: number) => {
    veinBase.forEach((v, i) => {
      const breath = 1 + Math.sin(time * 0.7 + v.phase) * 0.12;
      veins.setMatrixAt(i, m.compose(p.set(v.x, v.y, v.z), q.setFromEuler(e.set(0, -v.a, 0)), s.set(0.25 * breath, v.h * breath, v.w * breath)));
    });
    veins.instanceMatrix.needsUpdate = true;
    threadBase.forEach((t, i) => {
      // Each thread swings a little from its anchor in the ceiling.
      const sway = Math.sin(time * 0.5 + t.phase) * 0.03, length = t.top - t.end;
      m.compose(p.set(t.x, t.top, t.z), q.setFromEuler(e.set(sway, 0, Math.cos(time * 0.4 + t.phase) * 0.03)), s.set(1, length, 1));
      threads.setMatrixAt(i, m);
      p.set(t.x + Math.cos(time * 0.4 + t.phase) * 0.03 * length, t.end, t.z - sway * length);
      drops.setMatrixAt(i, m.compose(p, q.identity(), s.setScalar(1)));
    });
    threads.instanceMatrix.needsUpdate = true;
    drops.instanceMatrix.needsUpdate = true;
  };
  place3(0);
  return {
    info,
    update(time, _danger, _enemies, camera) {
      glow.uniforms.uTime.value = time;
      place3(time);
      if (camera) weather.update(time, camera);
    },
    dispose() {
      group.remove(weather.object);
      weather.dispose();
      backdrop.remove(dome);
      domeGeometry.dispose();
      (dome.material as THREE.Material).dispose();
      for (const { geometry, material } of owned) { geometry.dispose(); material.dispose(); }
    },
  };
}
