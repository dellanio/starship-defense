import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery } from '../sceneryLight.ts';

/**
 * Phase 7, Ice Plateau (plan 2026-12-08-cenarios-4-10, Task 9): a windy day on the ice. Fumarole seracs, hollow towers of ice that breathe
 * a thin column of steam, stand at the far edge and the sides (the lane camera looks at 38 degrees); sastrugi, the ridges the wind carves in the
 * snow, all lie along the roads, which run east; blue ice slabs show where the wind swept the snow off; snow blows along the roads; a small red
 * light blinks on the relay antenna by the base; a snow ridge rings the horizon under the two moons. Vertex colour only.
 */

const PI = Math.PI;
const ICE = 0x7b9db3;
const SNOW = 0xe9eef2;
const DEEP = 0x6d8ba0;
const STEAM_PUFFS = 4;

function paint(g: THREE.BufferGeometry, from: number, to = from, h0 = 0, h1 = 1): THREE.BufferGeometry {
  const a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, THREE.MathUtils.clamp((p.getY(i) - h0) / (h1 - h0 || 1), 0, 1)).toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** A fumarole serac one unit tall: a lumpy tapering chimney, deep blue ice at the foot, snow-crusted at the lip. */
function seracGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [];
  for (let k = 0; k <= 8; k++) {
    const y = k / 8;
    profile.push(new THREE.Vector2(0.24 * (1 - y * 0.62) + Math.sin(y * 9) * 0.018, y));
  }
  const tower = new THREE.LatheGeometry(profile, 9);
  const p = tower.attributes.position;
  // Break the lathe's symmetry: the ice grew in lumps.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bulge = 1 + (noise2(x * 6 + y * 3, z * 6 - y * 2) - 0.5) * 0.35;
    p.setXYZ(i, x * bulge, y, z * bulge);
  }
  const lip = new THREE.TorusGeometry(0.095, 0.03, 5, 9).rotateX(PI / 2).translate(0, 1, 0);
  return mergeGeometries([paint(tower, DEEP, 0xc2d4e2, 0, 1), paint(lip, SNOW)])!;
}

/** A sastruga: a long low ridge of wind-packed snow, pointed downwind (+x). */
function sastrugaGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, 10, 4, 0, PI * 2, 0, PI / 2).scale(1.6, 0.16, 0.22);
  const p = g.attributes.position;
  // A sharp windward prow and a long tapering tail.
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setY(i, p.getY(i) * (1 - p.getX(i) / 1.0));
  return paint(g, 0xc9d6e0, SNOW, 0, 0.08);
}

/** A slab of wind-cleared blue ice, flush with the snow. */
function slabGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.5, 7).rotateX(-PI / 2);
  const p = g.attributes.position;
  for (let i = 1; i < p.count; i++) { const r = 0.7 + noise2(i * 1.3, i * 0.7) * 0.6; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); }
  return paint(g, ICE);
}

export function createPlateau(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  const nearLandmark = (x: number, z: number) => !!place && Math.hypot(x - place.x, z - place.z) < 3.4;
  const taken = (x: number, z: number) => ctx.blocked(x, z) || nearLandmark(x, z);
  // Tall seracs only beyond the far edge and the sides; below the near edge none (they would cover the board up the screen).
  const tallTaken = (x: number, z: number) => taken(x, z) || (Math.abs(x) < 10.6 && z > -6.8);
  const frame = { x0: -16, x1: 16, z0: -14, z1: 9 };
  const area = { x0: -30, x1: 30, z0: -22, z1: 18 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const ice = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }), 'rock', { low, facet: 0.35, dust: 0.6, bump: 0.35, base: 0 });
  const snow = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), 'rock', { low, facet: 0, dust: 0.3, strata: 0.2, bump: 0.3, base: 0 });
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    owned.push({ geometry, material });
    group.add(mesh);
    return mesh;
  };

  // Fumarole seracs, 3 to 7 units tall (the plan's 6-10 m in scene scale), most of them framing the board.
  const seracs = [
    ...scatter({ rng, count: low ? 7 : 11, area: frame, blocked: tallTaken, minGap: 2.2 }),
    ...scatter({ rng, count: low ? 3 : 6, area, blocked: (x, z) => tallTaken(x, z) || (x > frame.x0 && x < frame.x1 && z > frame.z0 && z < frame.z1), minGap: 4 }),
  ];
  const tops: { x: number; y: number; z: number; w: number }[] = [];
  const seracMesh = instanced(seracGeometry(), ice, seracs.length, true);
  seracs.forEach((f, i) => {
    const h = 3 + (f.scale - 0.75) * 8, w = h * (0.55 + noise2(f.x, f.z) * 0.3);
    const y = ground(f.x, f.z) - 0.1;
    seracMesh.setMatrixAt(i, m.compose(p.set(f.x, y, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.set(w, h, w)));
    tops.push({ x: f.x, y: y + h, z: f.z, w });
  });

  // A thin column of steam over each serac: a few soft puffs rising and fading, set by the clock.
  const steamGeometry = new THREE.IcosahedronGeometry(0.5, 1);
  const steamMaterial = new THREE.MeshBasicMaterial({ color: 0xf4f7fa, transparent: true, opacity: 0.16, depthWrite: false });
  const steam = new THREE.InstancedMesh(steamGeometry, steamMaterial, Math.max(1, tops.length * STEAM_PUFFS));
  steam.count = tops.length * STEAM_PUFFS;
  steam.renderOrder = 2;
  owned.push({ geometry: steamGeometry, material: steamMaterial });
  group.add(steam);

  // Sastrugi, all pointing downwind along the roads.
  const ridges = scatter({ rng, count: low ? 40 : 80, area, blocked: taken, minGap: 1.1 });
  const ridgeMesh = instanced(sastrugaGeometry(), snow, ridges.length);
  ridges.forEach((f, i) => ridgeMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.01, f.z), q.setFromEuler(e.set(0, (f.yaw - PI) * 0.06, 0)), s.setScalar(0.7 + (f.scale - 0.75) * 1.4))));

  // Blue ice where the wind swept the snow off.
  const slabs = scatter({ rng, count: low ? 8 : 14, area, blocked: taken, minGap: 2 });
  const slabMesh = instanced(slabGeometry(), ice, slabs.length);
  slabs.forEach((f, i) => slabMesh.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) + 0.012, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.set(0.9 + f.scale * 1.1, 1, 0.5 + f.scale * 0.7))));

  // The relay antenna's warning light, near the top of the model.
  let beacon: THREE.Mesh | null = null;
  if (place) {
    beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8463a).multiplyScalar(2.2) }));
    beacon.position.set(place.x, ground(place.x, place.z) + place.height * 0.97, place.z);
    owned.push({ geometry: beacon.geometry, material: beacon.material as THREE.Material });
    group.add(beacon);
  }

  const weather = new WeatherVolume('snow', low, Math.floor(rng() * 1e6));
  group.add(weather.object);

  // The horizon: a snow ridge, ice-blue where it falls steeply.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 320, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon), blue = new THREE.Color(0x8fb3cc);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    const ridge = noise2(Math.cos(a) * 3 + 11, Math.sin(a) * 3 + 4) * 0.7 + noise2(Math.cos(a) * 9 + 1, Math.sin(a) * 9 - 2) * 0.3;
    rp.setY(i, top ? 2 + ridge * 9 : -10);
    (top ? far.clone().lerp(blue, Math.abs(Math.sin(a * 23)) * 0.25 * ridge) : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);

  const info: Record<string, number | string> = { seracs: seracs.length, sastrugi: ridges.length, slabs: slabs.length };
  return {
    info,
    update(time, _danger, _enemies, camera) {
      // Steam: each puff climbs 1.6 units over its cycle, swelling and drifting downwind.
      tops.forEach((t, i) => {
        for (let k = 0; k < STEAM_PUFFS; k++) {
          const u = ((time * 0.22 + k / STEAM_PUFFS + i * 0.37) % 1 + 1) % 1;
          const r = t.w * (0.12 + u * 0.35);
          steam.setMatrixAt(i * STEAM_PUFFS + k, m.compose(p.set(t.x + u * 0.9, t.y + u * 1.6, t.z + u * 0.25), q.identity(), s.setScalar(u < 0.9 ? r : r * (1 - u) * 10)));
        }
      });
      steam.instanceMatrix.needsUpdate = true;
      if (beacon) beacon.visible = (time % 1.6) < 0.5;
      if (camera) weather.update(time, camera);
    },
    dispose() {
      group.remove(weather.object);
      weather.dispose();
      backdrop.remove(horizon);
      ring.dispose();
      (horizon.material as THREE.Material).dispose();
      const seen = new Set<unknown>();
      for (const { geometry, material } of owned) {
        if (!seen.has(geometry)) { seen.add(geometry); geometry.dispose(); }
        if (!seen.has(material)) { seen.add(material); material.dispose(); }
      }
    },
  };
}
