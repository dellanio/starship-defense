import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { EnemyKind } from '../sim/config.ts';
import type { ModelPart } from './kit.ts';
import { loadAtlasMap } from './atlasMap.ts';

/** The kinds drawn by the swarm renderer: every enemy but the Ram, which has a renderer of its own (ramModel.ts). */
export type SwarmKind = Exclude<EnemyKind, 'ram'>;
/** The model a kind is drawn with, or null for the Ram. */
export const modelKind = (kind: EnemyKind): SwarmKind | null => kind === 'ram' ? null : kind;

/** The swarm: Meshy models cut into animated parts, see tools/blender/meshy_bug.py. */

export type LimbAction = 'walk' | 'scythe' | 'wing';

export interface BugMount {
  part: string;
  action: LimbAction;
  x: number; y: number; z: number;
  /** Rest rotation about the vertical axis. Limbs extend along their local +X. */
  yaw: number;
  side: number;
  phase: number;
}

export interface BugModel {
  body: ModelPart;
  limbs: Record<string, THREE.BufferGeometry>;
  mounts: BugMount[];
  /** Centre of the eyes, which marks the front of the bug. */
  eyes: THREE.Vector3;
  /** Lighter geometry for distant bugs, sharing the same mounts. */
  far: BugLevel;
  /** A few hundred triangles, for bugs seen by the hundred; the Queen has none. */
  swarm?: BugLevel;
  /** Loaded in the browser only; the geometry tests run without them. */
  maps?: BugMaps;
}

export interface BugLevel { body: ModelPart; limbs: Record<string, THREE.BufferGeometry> }

export type BugSet = Record<SwarmKind, BugModel>;

export interface BugMaps { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; glow?: THREE.Texture }

/** HDR boost so eyes and egg sacs catch the bloom pass. */
const GLOW = 2.6;

/** Asset folder of each kind under src/assets/swarm/. */
export const SWARM: Record<SwarmKind, string> = {
  mite: 'hatchling', skitter: 'scout', strider: 'warrior', bulwark: 'tanker', warden: 'flyer', leviathan: 'queen',
  burrower: 'burrower', stalker: 'stalker', spitter: 'spitter', bloater: 'bloater', mender: 'mender', howler: 'howler',
};

/** Keeps exactly the attributes the instanced materials read, as plain floats. */
function normalise(source: THREE.BufferGeometry, matrix: THREE.Matrix4, gain: number, surface: 'color' | 'uv'): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', surface] as const) {
    const from = source.getAttribute(name);
    if (!from) throw new Error(`Bug model part is missing ${name}`);
    const size = name === 'uv' ? 2 : 3;
    const data = new Float32Array(from.count * size);
    const scale = name === 'color' ? gain : 1;
    for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) data[i * size + c] = from.getComponent(i, c) * scale;
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  out.setIndex(source.index ? source.index.clone() : null);
  out.applyMatrix4(matrix);
  out.computeBoundingSphere();
  return out;
}

/** Collects the nodes named `<prefix>__*`: textured hulls and limbs, vertex-coloured glowing eyes. */
function readParts(scene: THREE.Object3D, prefix: string) {
  const limbs: Record<string, THREE.BufferGeometry> = {};
  const mounts: BugMount[] = [];
  let hull: THREE.BufferGeometry | null = null;
  let glow: THREE.BufferGeometry | null = null;
  const eyes = new THREE.Vector3();
  for (const node of scene.children) {
    if (!node.name.startsWith(`${prefix}__`)) continue;
    const name = node.name.slice(prefix.length + 2);
    if (name.startsWith('mount')) {
      const { part, action, yaw, side, phase } = node.userData as Omit<BugMount, 'x' | 'y' | 'z'>;
      mounts.push({ part, action, yaw, side, phase, x: node.position.x, y: node.position.y, z: node.position.z });
      continue;
    }
    const mesh = node as THREE.Mesh;
    const isEyes = name === 'eyes';
    const geometry = normalise(mesh.geometry, mesh.matrixWorld, isEyes ? GLOW : 1, isEyes ? 'color' : 'uv');
    mesh.geometry.dispose();
    if (name === 'body') hull = geometry;
    else if (isEyes) {
      geometry.computeBoundingBox();
      geometry.boundingBox!.getCenter(eyes);
      glow = geometry;
    } else limbs[name] = geometry;
  }
  if (!hull || !glow) throw new Error(`Incomplete bug model: ${prefix}`);
  const body: ModelPart = { hull, glow };
  return { body, limbs, mounts, eyes };
}

/** Triangles a bug seen by the hundred may cost. The Queen is never one of a hundred. */
export const SWARM_TRIANGLES: Partial<Record<SwarmKind, number>> = { mite: 220, skitter: 340, strider: 480, bulwark: 640, warden: 400, burrower: 360, stalker: 380, spitter: 520, bloater: 560, mender: 560, howler: 520 };

const trianglesOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** A copy of the geometry with roughly this many triangles, keeping only the vertices still used. */
function thin(geometry: THREE.BufferGeometry, triangles: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const source = geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: position.count }, (_, i) => i);
  let indices: Uint32Array<ArrayBufferLike> = source;
  // Sloppy simplification ignores seams and loose shells, which is what lets it reach a few hundred triangles.
  // It can overshoot downwards on thin parts, so the aim is raised until something is left.
  for (let aim = Math.round(triangles) * 3; aim < source.length; aim = Math.ceil(aim * 1.5 / 3) * 3) {
    const [result] = MeshoptSimplifier.simplifySloppy(source, position.array as Float32Array, 3, null, aim, 1);
    if (result.length >= 12) { indices = result; break; }
  }
  const remap = new Map<number, number>();
  const compact = Array.from(indices, (v) => {
    if (!remap.has(v)) remap.set(v, remap.size);
    return remap.get(v)!;
  });
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    const data = new Float32Array(remap.size * size);
    for (const [from, to] of remap) for (let c = 0; c < size; c++) data[to * size + c] = attribute.getComponent(from, c);
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  out.setIndex(compact);
  out.computeBoundingSphere();
  return out;
}

/** The swarm level: the same parts and mounts as the far one, a few hundred triangles in all. */
function lighten(far: BugLevel, target: number): BugLevel {
  const parts = [...Object.values(far.limbs), far.body.glow!];
  const loose = parts.reduce((sum, g) => sum + trianglesOf(g), 0);
  // Legs and eyes keep a minimum so they do not vanish; the body gets the rest.
  const share = (g: THREE.BufferGeometry, floor: number) => Math.max(floor, (target * 0.5 * trianglesOf(g)) / loose);
  let left = target;
  const limbs: Record<string, THREE.BufferGeometry> = {};
  for (const [name, geometry] of Object.entries(far.limbs)) {
    limbs[name] = thin(geometry, share(geometry, 16));
    left -= trianglesOf(limbs[name]);
  }
  const glow = thin(far.body.glow!, share(far.body.glow!, 8));
  left -= trianglesOf(glow);
  return { body: { hull: thin(far.body.hull!, Math.max(target * 0.35, left)), glow }, limbs };
}

/** A textured model with a `<kind>` level and a lighter `<kind>_far` one; the swarm level is made from the latter. */
export async function parseBug(buffer: ArrayBuffer, kind: SwarmKind): Promise<BugModel> {
  const [gltf] = await Promise.all([new GLTFLoader().parseAsync(buffer, ''), MeshoptSimplifier.ready]);
  gltf.scene.updateMatrixWorld(true);
  const near = readParts(gltf.scene, kind);
  const far = readParts(gltf.scene, `${kind}_far`);
  if (near.mounts.some((m) => !near.limbs[m.part] || !far.limbs[m.part])) throw new Error(`Incomplete bug model: ${kind}`);
  const level: BugLevel = { body: far.body, limbs: far.limbs };
  const budget = SWARM_TRIANGLES[kind];
  return { ...near, far: level, swarm: budget ? lighten(level, budget) : undefined };
}

const ATLAS = { columns: 4, rows: 3 };
/** Where a kind's textures sit in the shared 4x3 atlas (same order as tools/atlas_swarm.py). */
export function atlasCell(kind: SwarmKind): { column: number; row: number } {
  const index = Object.keys(SWARM).indexOf(kind);
  return { column: index % ATLAS.columns, row: Math.floor(index / ATLAS.columns) };
}

/** Moves a model's texture coordinates into its atlas cell, just inside the edges. */
function intoAtlas(model: BugModel, kind: SwarmKind): void {
  const { column, row } = atlasCell(kind);
  const inside = (v: number) => Math.min(0.998, Math.max(0.002, v));
  const geometries = [model, model.far, ...(model.swarm ? [model.swarm] : [])].flatMap((level) => [level.body.hull!, ...Object.values(level.limbs)]);
  for (const geometry of geometries) {
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (column + inside(uv.getX(i))) / ATLAS.columns, (row + inside(uv.getY(i))) / ATLAS.rows);
  }
}

/** files maps asset paths under `swarm/` to their URLs: one model per folder and four shared atlases. */
export async function loadSwarm(files: Record<string, string>): Promise<BugSet> {
  const url = (file: string) => {
    const found = Object.entries(files).find(([path]) => path.endsWith(`swarm/${file}`))?.[1];
    if (!found) throw new Error(`Bug model file is missing: ${file}`);
    return found;
  };
  const texture = (name: string, colour = false): Promise<THREE.Texture> =>
    loadAtlasMap(url(`atlas-${name}.webp`), colour).catch(() => { throw new Error(`Bug model texture failed to load: ${name}`); });
  const model = async (kind: SwarmKind) => {
    const response = await fetch(url(`${SWARM[kind]}/model.glb`));
    if (!response.ok) throw new Error(`Bug models failed to load: ${response.status}`);
    const parsed = await parseBug(await response.arrayBuffer(), kind);
    intoAtlas(parsed, kind);
    return [kind, parsed] as const;
  };
  const [color, normal, orm, glow, ...entries] = await Promise.all([
    texture('color', true), texture('normal'), texture('orm'), texture('glow', true),
    ...(Object.keys(SWARM) as SwarmKind[]).map(model),
  ] as const);
  const maps = { color, normal, orm, glow };
  return Object.fromEntries(entries.map(([kind, parsed]) => [kind, { ...parsed, maps }])) as BugSet;
}

/** Camera distance up to which the detailed level is worth its triangles. */
const NEAR = { high: 9, low: 5 };

/** `crowd` marks the siege, where bugs beyond close range use the swarm level. */
export function pickDetail(distance: number, quality: 'high' | 'low', crowd = false): 'near' | 'far' | 'swarm' {
  return distance <= NEAR[quality] ? 'near' : crowd ? 'swarm' : 'far';
}

/** Gait cycles per tile travelled, matched to leg length so feet do not skate. */
export const STRIDE: Record<SwarmKind, number> = { mite: 20, skitter: 13, strider: 9.5, bulwark: 9, warden: 6, leviathan: 4.6, burrower: 13, stalker: 11, spitter: 10, bloater: 8.5, mender: 11, howler: 9.5 };

export const SWING = 0.34;
export const LIFT = 0.42;
/** Radians per second. */
export const WINGBEAT = 34;

/**
 * Pose of one limb. stride advances with distance walked, time drives the wingbeat.
 * lift rotates about the hip's local Z (positive raises the tip) before yaw is applied.
 */
export function limbPose(mount: BugMount, stride: number, time: number, out = { yaw: 0, lift: 0 }): { yaw: number; lift: number } {
  const s = stride + mount.phase;
  if (mount.action === 'walk') {
    // Planted while cos(s) >= 0, sweeping towards the tail; lifted on the way forward.
    out.yaw = mount.yaw + mount.side * Math.sin(s) * SWING;
    out.lift = Math.max(0, -Math.cos(s)) * LIFT;
  } else if (mount.action === 'wing') {
    out.yaw = mount.yaw;
    out.lift = 0.22 + Math.sin(time * WINGBEAT + mount.phase) * 0.5;
  } else {
    out.yaw = mount.yaw;
    out.lift = Math.max(0, Math.sin(stride * 0.5 + mount.phase)) ** 3 * 0.35;
  }
  return out;
}

/** How a limb moves, as the shader of a jointed bug reads it (kit.ts); 0 is the body, which does not. */
const ACTION_CODE: Record<LimbAction, number> = { walk: 1, wing: 2, scythe: 3 };

/**
 * Body and every limb in one geometry. Each vertex knows its hip (aHinge) and its limb's rest yaw, phase, side and action (aLimb), so the shader poses
 * the legs as limbPose does and a whole kind costs one draw call instead of one per limb. The eyes come along: their vertices carry the light they give
 * in aHinge and -1 for an action.
 */
export function jointed(level: BugLevel, mounts: BugMount[]): THREE.BufferGeometry {
  const mark = (geometry: THREE.BufferGeometry, hinge: number[], limb: number[]) => {
    const piece = geometry.clone(), n = piece.getAttribute('position').count;
    const fill = (values: number[]) => new THREE.BufferAttribute(Float32Array.from({ length: n * values.length }, (_, i) => values[i % values.length]), values.length);
    piece.setAttribute('aHinge', fill(hinge));
    piece.setAttribute('aLimb', fill(limb));
    return piece;
  };
  const pieces = [mark(level.body.hull!, [0, 0, 0], [0, 0, 0, 0]),
    ...mounts.map((m) => mark(level.limbs[m.part], [m.x, m.y, m.z], [m.yaw, m.phase, m.side, ACTION_CODE[m.action]]))];
  const eyes = level.body.glow!.clone(), light = eyes.getAttribute('color'), n = light.count;
  eyes.deleteAttribute('color');
  eyes.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  eyes.setAttribute('aHinge', light);
  eyes.setAttribute('aLimb', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? -1 : 0)), 4));
  pieces.push(eyes);
  const merged = mergeGeometries(pieces, false)!;
  for (const piece of pieces) piece.dispose();
  return merged;
}
