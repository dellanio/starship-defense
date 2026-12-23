import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { jointed, limbPose, modelKind, parseBug, pickDetail, SWARM, type BugModel, type BugMount, type BugSet, type LimbAction, type SwarmKind } from '../src/render/bugModels.ts';
import { Vfx } from '../src/render/vfx.ts';
import { ENEMIES, type EnemyKind } from '../src/sim/config.ts';
import { createSeededRandom } from '../src/utils/random.ts';

// Checks the models cut by tools/blender/meshy_bug.py plus the limb animation math; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'assets are platform independent'));

// The Ram is not part of the swarm: it has its own model (tests/ram-render.spec.ts).
const KINDS = (Object.keys(ENEMIES) as EnemyKind[]).filter((k): k is SwarmKind => k in SWARM);
/** Triangle ceilings per bug at each detail level: swarm kinds stay light. */
const BUDGET: Record<SwarmKind, { near: number; far: number }> = {
  mite: { near: 3000, far: 1000 }, skitter: { near: 5000, far: 1700 }, strider: { near: 9000, far: 2800 },
  bulwark: { near: 10_000, far: 3300 }, warden: { near: 6600, far: 2200 }, leviathan: { near: 17_000, far: 7500 },
  burrower: { near: 5500, far: 1900 }, stalker: { near: 5500, far: 1900 }, spitter: { near: 6600, far: 2100 },
  bloater: { near: 6600, far: 2100 }, mender: { near: 6600, far: 2100 }, howler: { near: 6600, far: 2100 },
};
const LIMBS: Record<SwarmKind, Partial<Record<LimbAction, number>>> = {
  mite: { walk: 4 }, skitter: { walk: 4 }, strider: { walk: 4, scythe: 2 }, bulwark: { walk: 6 },
  warden: { wing: 4 }, leviathan: { walk: 6, scythe: 2 },
  // The Burrower's tiny middle legs stay on its body.
  burrower: { walk: 4 }, stalker: { walk: 4 }, spitter: { walk: 6 }, bloater: { walk: 6 }, mender: { walk: 6 }, howler: { walk: 4 },
};

const asset = (kind: SwarmKind, name: string) => join(process.cwd(), 'src/assets/swarm', SWARM[kind], name);
const bugs = {} as BugSet;
test.beforeAll(async () => {
  for (const kind of KINDS) {
    const file = readFileSync(asset(kind, 'model.glb'));
    bugs[kind] = await parseBug(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, kind);
  }
});

const triangles = (g: THREE.BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
const total = (model: Pick<BugModel, 'body' | 'limbs' | 'mounts'>) =>
  triangles(model.body.hull) + triangles(model.body.glow) + model.mounts.reduce((sum, m) => sum + triangles(model.limbs[m.part]), 0);

/** World-space bounds of a limb at rest, exactly as the renderer composes it. */
function limbBounds(model: BugModel, mount: BugMount): THREE.Box3 {
  const geometry = model.limbs[mount.part];
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(mount.x, mount.y, mount.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, mount.yaw, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let i = 0; i < geometry.attributes.position.count; i++) box.expandByPoint(p.fromBufferAttribute(geometry.attributes.position, i).applyMatrix4(matrix));
  return box;
}

const bodyBounds = (model: BugModel) => (model.body.hull!.computeBoundingBox(), model.body.hull!.boundingBox!.clone());

function bounds(model: BugModel): THREE.Box3 {
  const box = bodyBounds(model);
  for (const mount of model.mounts) box.union(limbBounds(model, mount));
  return box;
}

test('every enemy kind ships a textured model with glowing eyes, inside both triangle budgets', () => {
  for (const kind of KINDS) {
    const model = bugs[kind];
    for (const [level, source] of [['near', model], ['far', { ...model, ...model.far! }]] as const) {
      for (const geometry of [source.body.hull!, ...Object.values(source.limbs)]) {
        for (const name of ['position', 'normal', 'uv']) expect(geometry.attributes[name], `${kind} ${level} ${name}`).toBeTruthy();
      }
      expect(source.body.glow!.attributes.color, `${kind} eyes`).toBeTruthy();
      expect(total(source), `${kind} ${level}`).toBeLessThanOrEqual(BUDGET[kind][level]);
    }
    expect(total(model), kind).toBeGreaterThan(total({ ...model, ...model.far! }) * 1.8);
  }
});

test('bugs face forward and sit where projectiles aim', () => {
  for (const kind of KINDS) {
    const body = bodyBounds(bugs[kind]);
    expect(bugs[kind].eyes.z, `${kind} eyes ahead of centre`).toBeGreaterThan(body.getCenter(new THREE.Vector3()).z);
    expect(body.min.y, kind).toBeLessThanOrEqual(ENEMIES[kind].hover + 0.05);
    expect(body.max.y, kind).toBeGreaterThanOrEqual(ENEMIES[kind].hover - 0.05);
  }
});

test('each bug has its limbs cut out: legs, claws or wings', () => {
  for (const kind of KINDS) {
    const model = bugs[kind];
    const found: Partial<Record<LimbAction, number>> = {};
    for (const mount of model.mounts) found[mount.action] = (found[mount.action] ?? 0) + 1;
    expect(found, kind).toEqual(LIMBS[kind]);
    expect(Object.keys(model.far!.limbs).sort(), kind).toEqual(Object.keys(model.limbs).sort());
    for (const mount of model.mounts) {
      // Limbs extend outwards from the hip along local +X.
      const geometry = model.limbs[mount.part];
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      expect(box.max.x, `${kind} ${mount.part}`).toBeGreaterThan(Math.abs(box.min.x) * 1.5);
    }
  }
});

test('walking legs reach the ground; the flyer stays airborne on wings', () => {
  for (const kind of KINDS) {
    const model = bugs[kind];
    for (const mount of model.mounts.filter((m) => m.action === 'walk')) {
      const lowest = limbBounds(model, mount).min.y;
      expect(lowest, `${kind} ${mount.part}`).toBeGreaterThan(-0.04);
      expect(lowest, `${kind} ${mount.part}`).toBeLessThan(0.05);
    }
    if (kind === 'warden') expect(bounds(model).min.y).toBeGreaterThan(0.08);
    else expect(bounds(model).min.y, kind).toBeGreaterThan(-0.05);
  }
});

test('limbs are mirrored left and right and walk in alternating tripods', () => {
  for (const kind of KINDS) {
    const model = bugs[kind];
    for (const mount of model.mounts) {
      const twin = model.mounts.find((m) => m !== mount && m.action === mount.action && Math.abs(m.x + mount.x) < 1e-3 && Math.abs(m.z - mount.z) < 1e-3);
      expect(twin, `${kind} twin`).toBeTruthy();
      expect(twin!.side).toBe(-mount.side);
      const apart = Math.cos(twin!.phase - mount.phase);
      expect(apart, `${kind} ${mount.action} pairing`).toBeCloseTo(mount.action === 'walk' ? -1 : 1, 3);
    }
    for (const side of [-1, 1]) {
      const row = model.mounts.filter((m) => m.action === 'walk' && m.side === side).sort((a, b) => b.z - a.z);
      for (let i = 1; i < row.length; i++) expect(Math.cos(row[i].phase - row[i - 1].phase), `${kind} neighbours`).toBeCloseTo(-1, 3);
    }
  }
});

test('sizes read at a glance from hatchling to queen', () => {
  const width = (kind: SwarmKind) => bounds(bugs[kind]).getSize(new THREE.Vector3()).x;
  expect(width('mite')).toBeLessThan(width('skitter'));
  expect(width('skitter')).toBeLessThan(width('strider'));
  expect(width('strider')).toBeLessThan(width('bulwark'));
  expect(width('bulwark')).toBeLessThan(width('leviathan'));
  for (const kind of KINDS) expect(width(kind), kind).toBeLessThanOrEqual(ENEMIES[kind].radius * 4.6);
});

test('textures are web sized, and only a sac, a pair of bladders and a lamp glow', () => {
  for (const kind of KINDS) {
    for (const name of ['color.webp', 'normal.webp', 'orm.webp']) {
      const bytes = statSync(asset(kind, name)).size;
      expect(bytes, `${kind} ${name}`).toBeGreaterThan(2_000);
      expect(bytes, `${kind} ${name}`).toBeLessThan(450_000);
    }
    expect(existsSync(asset(kind, 'glow.webp')), kind).toBe(['leviathan', 'spitter', 'mender'].includes(kind));
  }
});

test('the detailed mesh is only drawn when the camera is close, closer still on phones', () => {
  expect(pickDetail(4, 'high')).toBe('near');
  expect(pickDetail(20, 'high')).toBe('far');
  expect(pickDetail(7, 'high')).toBe('near');
  expect(pickDetail(7, 'low')).toBe('far');
  expect(pickDetail(3, 'low')).toBe('near');
});

const walkMount = (side: 1 | -1, phase = 0): BugMount => ({
  part: 'leg', action: 'walk', x: side * 0.2, y: 0.3, z: 0, side, phase, yaw: side > 0 ? 0 : Math.PI,
});

test('a planted foot pushes backwards and a lifted foot swings forwards, on both sides', () => {
  for (const side of [1, -1] as const) {
    let planted = 0, lifted = 0;
    for (let s = 0.05; s < Math.PI * 2; s += 0.1) {
      const now = limbPose(walkMount(side), s, 0), next = limbPose(walkMount(side), s + 0.01, 0);
      // The foot lies along local +X, so its forward position is -sin(yaw).
      const velocity = -Math.sin(next.yaw) + Math.sin(now.yaw);
      if (now.lift > 0.01 && next.lift > 0.01) { expect(velocity).toBeGreaterThan(0); lifted++; }
      if (now.lift === 0 && next.lift === 0) { expect(velocity).toBeLessThan(0); planted++; }
    }
    expect(planted).toBeGreaterThan(10);
    expect(lifted).toBeGreaterThan(10);
  }
});

test('wings flap together over time while scythes keep their aim', () => {
  const wing = (side: 1 | -1): BugMount => ({ ...walkMount(side), action: 'wing' });
  const lifts = [0, 0.02, 0.04, 0.06, 0.08].map((t) => {
    expect(limbPose(wing(1), 0, t).lift).toBeCloseTo(limbPose(wing(-1), 0, t).lift, 6);
    return limbPose(wing(1), 0, t).lift;
  });
  expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(0.3);
  const scythe: BugMount = { ...walkMount(1), action: 'scythe', yaw: -1.2 };
  for (let s = 0; s < 12; s += 0.7) {
    expect(limbPose(scythe, s, s).yaw).toBe(-1.2);
    expect(limbPose(scythe, s, s).lift).toBeGreaterThanOrEqual(0);
  }
});

test('enemy names describe the swarm', () => {
  expect(KINDS.map((k) => ENEMIES[k].name)).toEqual(['Scout', 'Strider', 'Hatchling', 'Bulwark', 'Flyer', 'Queen', 'Burrower', 'Stalker', 'Spitter', 'Broodsac', 'Mender', 'Howler']);
});

const quiet = { shake: () => {}, shockwave: () => {}, flash: () => {}, hitStop: () => {} };
const goo = (vfx: Vfx) => vfx.group.getObjectByName('goo') as THREE.InstancedMesh;

test('a dying bug leaves green goo on the deck where it fell, in one draw call', () => {
  const vfx = new Vfx(createSeededRandom(1), quiet, false);
  expect(goo(vfx).count).toBe(0);
  vfx.handle({ type: 'kill', kind: 'strider', x: 2, y: 0.36, z: -1, reward: 10 });
  expect(goo(vfx).count).toBe(1);
  const at = new THREE.Vector3(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  goo(vfx).getMatrixAt(0, matrix);
  matrix.decompose(at, new THREE.Quaternion(), scale);
  expect(at.x).toBeCloseTo(2);
  expect(at.z).toBeCloseTo(-1);
  expect(at.y).toBeLessThan(0.1);
  expect(scale.x).toBeGreaterThan(ENEMIES.strider.radius);
  vfx.clear();
  expect(goo(vfx).count).toBe(0);
});

test('the queen bursts into more goo than a hatchling, and splats are recycled', () => {
  const vfx = new Vfx(createSeededRandom(1), quiet, true);
  vfx.handle({ type: 'kill', kind: 'leviathan', x: 0, y: 0.7, z: 0, reward: 220 });
  expect(goo(vfx).count).toBeGreaterThan(3);
  for (let i = 0; i < 200; i++) vfx.handle({ type: 'kill', kind: 'mite', x: i % 5, y: 0.18, z: 0, reward: 2 });
  expect(goo(vfx).count).toBeLessThanOrEqual(goo(vfx).instanceMatrix.count);
  expect(goo(vfx).instanceMatrix.count).toBeLessThanOrEqual(64);
});

test('no two kinds share a body: every enemy but the Ram is drawn with a model of its own', () => {
  const swarm = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => k !== 'ram');
  expect([...KINDS].sort()).toEqual([...swarm].sort());
  expect(new Set(KINDS.map((k) => SWARM[k])).size).toBe(swarm.length);
  for (const kind of KINDS) expect(modelKind(kind), kind).toBe(kind);
  expect(modelKind('ram')).toBeNull();
});

test('a jointed bug is one mesh that carries every leg at its hip and the eyes as light', () => {
  for (const kind of KINDS) {
    const model = bugs[kind], level = model.swarm ?? model.far;
    const whole = jointed(level, model.mounts), limb = whole.getAttribute('aLimb'), hinge = whole.getAttribute('aHinge');
    const size = (g: THREE.BufferGeometry) => g.index!.count / 3;
    const parts = size(level.body.hull!) + size(level.body.glow!) + model.mounts.reduce((n, m) => n + size(level.limbs[m.part]), 0);
    expect(size(whole), kind).toBe(parts);
    const hips = new Set<string>();
    let lit = 0;
    for (let i = 0; i < limb.count; i++) {
      if (limb.getW(i) > 0) hips.add([hinge.getX(i), hinge.getY(i), hinge.getZ(i)].map((v) => v.toFixed(3)).join());
      if (limb.getW(i) < 0 && hinge.getX(i) + hinge.getY(i) + hinge.getZ(i) > 1) lit++;
    }
    expect(hips.size, `${kind} hips`).toBe(model.mounts.length);
    expect(lit, `${kind} eyes`).toBeGreaterThan(0);
    whole.dispose();
  }
});
