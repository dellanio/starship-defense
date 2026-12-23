import * as THREE from 'three';
import { BURROWS, tileX as siegeX, tileZ as siegeZ } from '../../sim/siege/map.ts';
import type { SiegeMap } from '../../sim/siege/siegeMap.ts';
import { groundHeight, noise2 } from '../terrain.ts';
import { scatter } from '../scenery/scatter.ts';
import { WeatherVolume } from '../scenery/weather.ts';
import { windMaterial, windPhases } from '../scenery/wind.ts';
import type { BiomeContext, BiomeHandle } from './index.ts';
import { asScenery, clump } from '../sceneryLight.ts';

/**
 * Phase 6, Acid Marsh (plan 2026-12-08-cenarios-4-10, Task 4): acid pools ringed with yellow crust, a carpet of silver moss, sentinel fans that
 * fold up when a bug comes within three tiles, colonies of tube worms, seed bladders drifting in the air, pollen and a low pearl mist, and a
 * flooded plain with fan trees on the horizon. Everything stays off the playable field; no textures (vertex colour only), as the phone budget
 * of the siege phases leaves one free texture for the station (ledger Task 0).
 */

const PI = Math.PI;
const FAN_REACH = 3;
const CRUST = 0xa8954a;
const ACID = 0x3a4424;
const TEAL = 0x3f7a74;
const SAGE = 0x8fa79a;
const BONE = 0xc9c2a6;

/** One fan: seven thin blades opening from a stem, teal at the root and sage at the tips. */
export function fanGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const root = new THREE.Color(0x1f3d38), tip = new THREE.Color(SAGE).lerp(new THREE.Color(TEAL), 0.35);
  for (let k = 0; k < 7; k++) {
    const length = 0.95 + (k % 3) * 0.12;
    const blade = new THREE.BufferGeometry();
    // A tapered leaf: narrow at the stem, widest two thirds up, a point at the tip.
    const pts = [[0, 0], [-0.03, 0], [-0.11, length * 0.65], [0, length], [0.11, length * 0.65], [0.03, 0]];
    const position: number[] = [], color: number[] = [];
    const tri = (a: number, b: number, c: number) => {
      for (const i of [a, b, c]) {
        const [x, y] = pts[i];
        position.push(x, y, 0);
        const c2 = root.clone().lerp(tip, y / length);
        color.push(c2.r, c2.g, c2.b);
      }
    };
    tri(0, 1, 2); tri(0, 2, 3); tri(0, 3, 4); tri(0, 4, 5);
    blade.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    blade.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    blade.rotateZ((k - 3) * 0.33);
    blade.rotateX(-0.35);
    blades.push(blade);
  }
  const merged = new THREE.BufferGeometry();
  const position: number[] = [], color: number[] = [];
  for (const b of blades) {
    position.push(...(b.attributes.position.array as Float32Array));
    color.push(...(b.attributes.color.array as Float32Array));
    b.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  merged.computeVertexNormals();
  return merged;
}

/** A tube worm: a closed stalk, dark teal at the mud and bone at the lip. */
function tubeGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.1, 0.15, 1, 7, 3).translate(0, 0.5, 0);
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  const low = new THREE.Color(0x29443f), high = new THREE.Color(BONE), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.copy(low).lerp(high, Math.pow(p.getY(i), 1.6)).toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function createMarsh(ctx: BiomeContext): BiomeHandle {
  const { group, backdrop, rng, low, look, board } = ctx;
  const place = look.place;
  const owned: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  const ground = (x: number, z: number) => groundHeight(x, z, board);
  // Off the field, and off the station's mud.
  const taken = (x: number, z: number) => ctx.blocked(x, z) || (!!place && Math.hypot(x - place.x, z - place.z) < place.height * 1.15);
  const area = { x0: -30, x1: 30, z0: -24, z1: 24 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    owned.push({ geometry, material });
    group.add(mesh);
    return mesh;
  };

  // Acid pools: dark olive liquid in a ring of sulphur crust; the only warm colour on the ground.
  const pools = scatter({ rng, count: low ? 7 : 10, area, blocked: (x, z) => [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].some(([dx, dz]) => taken(x + dx, z + dz)), minGap: 4.5 });
  // A ragged shore, and a crust that thins out into the mud instead of ending in a painted ring.
  const shore = (fade: boolean) => {
    const g = new THREE.RingGeometry(0.001, 1, 36, 6).rotateX(-PI / 2), at = g.attributes.position, tint = new Float32Array(at.count * 4).fill(1);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i), d = Math.hypot(x, z) || 1, a = Math.atan2(z, x);
      const push = 0.86 + noise2(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 9) * 0.3;
      at.setXYZ(i, x * push, at.getY(i), z * push);
      if (fade) tint[i * 4 + 3] = THREE.MathUtils.clamp((1 - d) * 5, 0, 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(tint, 4));
    return g;
  };
  const crust = instanced(shore(true), new THREE.MeshStandardMaterial({ color: new THREE.Color(CRUST).multiplyScalar(0.5), roughness: 0.95, metalness: 0, vertexColors: true, transparent: true, depthWrite: false }), pools.length);
  const acid = instanced(shore(false), new THREE.MeshStandardMaterial({ color: ACID, roughness: 0.12, metalness: 0.1 }), pools.length);
  pools.forEach((pool, i) => {
    const rx = 1.3 + pool.scale * 0.9, rz = rx * (0.55 + noise2(pool.x, pool.z) * 0.35);
    let y = ground(pool.x, pool.z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, ground(pool.x + dx * rx * 1.2, pool.z + dz * rz * 1.2));
    q.setFromEuler(e.set(0, pool.yaw, 0));
    crust.setMatrixAt(i, m.compose(p.set(pool.x, y + 0.045, pool.z), q, s.set(rx * 1.3, 1, rz * 1.3)));
    acid.setMatrixAt(i, m.compose(p.set(pool.x, y + 0.06, pool.z), q, s.set(rx, 1, rz)));
  });
  crust.receiveShadow = acid.receiveShadow = true;

  // Silver moss: low cushions in drifts, from sage to a pale silver.
  const mossSpots = scatter({ rng, count: low ? 150 : 280, area, blocked: taken, minGap: 0.55 });
  const moss = instanced(clump(), asScenery(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }), 'rock', { low, facet: 0, dust: 1, cap: 0, strata: 0, bump: 1.2, base: -0.05, sky: 1.6 }), mossSpots.length);
  mossSpots.forEach((spot, i) => {
    const k = spot.scale;
    moss.setMatrixAt(i, m.compose(p.set(spot.x, ground(spot.x, spot.z) + 0.02, spot.z), q.setFromEuler(e.set(0, spot.yaw, 0)), s.set(0.7 + k, 0.22 + k * 0.12, 0.6 + k * 0.8).multiplyScalar(0.34)));
    moss.setColorAt(i, color.set(0x2c3a31).lerp(new THREE.Color(0x4d5f54), noise2(spot.x * 0.4, spot.z * 0.4)).multiplyScalar(0.75 + k * 0.15));
  });
  moss.receiveShadow = true;

  // Sentinel fans: a few guard every open burrow, the rest stand in the meadow beyond the wall.
  const fanSpots: { x: number; z: number; yaw: number; size: number }[] = [];
  if (ctx.layout === 'siege') {
    for (const side of Object.keys((ctx.map as SiegeMap).burrows) as (keyof typeof BURROWS)[]) {
      const t = BURROWS[side];
      const out = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[side];
      const mx = siegeX(t.col) + out[0] * 1.5, mz = siegeZ(t.row) + out[1] * 1.5;
      for (let k = 0; k < 7; k++) {
        const a = Math.atan2(out[1], out[0]) + (k - 3) * 0.42, r = 3.4 + (k % 3) * 0.55;
        const x = mx + Math.cos(a) * r, z = mz + Math.sin(a) * r;
        // Each fan faces the burrow it watches.
        if (!taken(x, z)) fanSpots.push({ x, z, yaw: Math.atan2(mx - x, mz - z), size: 1.05 + (k % 2) * 0.3 });
      }
    }
  }
  for (const spot of scatter({ rng, count: low ? 18 : 30, area, blocked: taken, minGap: 1.6 })) fanSpots.push({ x: spot.x, z: spot.z, yaw: spot.yaw, size: 0.9 + spot.scale * 0.7 });
  const fans = instanced(fanGeometry(), windMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }), { amplitude: 0.08, translucency: 0.55 }), fanSpots.length);
  const fold = new Float32Array(fanSpots.length);
  const setFan = (i: number) => {
    const f = fanSpots[i], k = fold[i];
    // Folded, the blades close to a spike and sink a little.
    fans.setMatrixAt(i, m.compose(p.set(f.x, ground(f.x, f.z) - 0.02, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), s.set(f.size * (1 - k * 0.78), f.size * (1 - k * 0.25), f.size * (1 - k * 0.4))));
  };
  fanSpots.forEach((_, i) => setFan(i));
  windPhases(fans.geometry, fans);

  // Tube worm colonies, in clumps.
  const clumps = scatter({ rng, count: low ? 5 : 8, area, blocked: taken, minGap: 5 });
  const tubeSpots: { x: number; z: number; h: number }[] = [];
  for (const c of clumps) for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + c.yaw, r = k === 0 ? 0 : 0.25 + (k % 3) * 0.22;
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    if (!taken(x, z)) tubeSpots.push({ x, z, h: (k === 0 ? 1.7 : 0.6 + ((k * 7) % 5) * 0.22) * (0.8 + c.scale * 0.4) });
  }
  const tubes = instanced(tubeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }), tubeSpots.length);
  tubeSpots.forEach((t, i) => tubes.setMatrixAt(i, m.compose(p.set(t.x, ground(t.x, t.z) - 0.05, t.z), q.setFromEuler(e.set((t.x % 1) * 0.12, 0, (t.z % 1) * 0.12)), s.set(1, t.h, 1))));
  tubes.castShadow = true;
  tubes.receiveShadow = true;

  // Seed bladders drifting a few metres up.
  const bladderSpots = scatter({ rng, count: low ? 10 : 18, area, blocked: taken, minGap: 2.5 });
  const bladders = instanced(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6d6a45, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.7 }), bladderSpots.length);
  const lift = bladderSpots.map((b) => ({ ...b, y: 1.4 + b.scale * 1.8, r: 0.07 + b.scale * 0.06 }));

  // Pollen in the air and a low pearl mist over the water.
  const seed = Math.floor(rng() * 1e6);
  const weather = [new WeatherVolume('pollen', low, seed), new WeatherVolume('mist', low, seed + 1)];
  for (const w of weather) group.add(w.object);

  // The horizon: a flooded plain ringed with fan trees, baked into the sky once.
  const ring = new THREE.CylinderGeometry(105, 105, 1, 320, 1, true);
  const rp = ring.attributes.position, rc = new Float32Array(rp.count * 3);
  const far = new THREE.Color(...look.sky.far), haze = new THREE.Color(...look.sky.horizon);
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getZ(i), rp.getX(i));
    const top = rp.getY(i) > 0;
    // Crowns of fan trees: clusters of rounded bumps over a low line of reeds.
    const crown = Math.max(0, Math.sin(a * 41) * 0.6 + Math.sin(a * 97 + 1.3) * 0.4) * (0.4 + noise2(Math.cos(a) * 6 + 3, Math.sin(a) * 6 + 8) * 1.2);
    rp.setY(i, top ? 1.2 + crown * 4.5 : -10);
    (top ? far.clone().lerp(haze, 0.15 + (1 - crown) * 0.2) : haze).toArray(rc, i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  const horizon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  backdrop.add(horizon);

  const info: Record<string, number | string> = {
    fans: fanSpots.length, fansClosed: 0, fanNear: fanSpots.length ? `${fanSpots[0].x.toFixed(2)},${fanSpots[0].z.toFixed(2)}` : '',
    pools: pools.length, moss: mossSpots.length, tubes: tubeSpots.length,
  };
  let last = 0;

  return {
    info,
    update(time, _danger, enemies, camera) {
      const dt = Math.min(0.1, Math.max(0, time - last));
      last = time;
      let closed = 0, moved = false;
      for (let i = 0; i < fanSpots.length; i++) {
        const f = fanSpots[i];
        let near = false;
        for (const bug of enemies) if (Math.abs(bug.x - f.x) < FAN_REACH && Math.abs(bug.z - f.z) < FAN_REACH && Math.hypot(bug.x - f.x, bug.z - f.z) < FAN_REACH) { near = true; break; }
        // Snap shut, open slowly.
        const next = near ? Math.min(1, fold[i] + dt * 5) : Math.max(0, fold[i] - dt * 0.6);
        if (next !== fold[i]) { fold[i] = next; setFan(i); moved = true; }
        if (fold[i] > 0.5) closed++;
      }
      if (moved) fans.instanceMatrix.needsUpdate = true;
      info.fansClosed = closed;
      lift.forEach((b, i) => {
        const bob = Math.sin(time * 0.6 + b.x) * 0.25;
        bladders.setMatrixAt(i, m.compose(p.set(b.x + Math.sin(time * 0.13 + b.z) * 0.6, ground(b.x, b.z) + b.y + bob, b.z + Math.cos(time * 0.11 + b.x) * 0.6), q.identity(), s.setScalar(b.r)));
      });
      bladders.instanceMatrix.needsUpdate = true;
      if (camera) for (const w of weather) w.update(time, camera);
    },
    dispose() {
      for (const w of weather) { group.remove(w.object); w.dispose(); }
      backdrop.remove(horizon);
      ring.dispose();
      (horizon.material as THREE.Material).dispose();
      for (const { geometry, material } of owned) { geometry.dispose(); material.dispose(); }
    },
  };
}
