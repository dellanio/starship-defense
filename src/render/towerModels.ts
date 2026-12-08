import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TowerKind } from '../sim/config.ts';
import type { BaseArt } from './baseModel.ts';
import type { BugSet } from './bugModels.ts';
import type { SoldierArt } from './soldierModel.ts';

/** The Meshy turrets: see tools/blender/meshy_towers.py. */

export const SKINNED = ['pulse', 'cryo', 'arc', 'nova', 'rail'] as const;

export interface TowerMaps { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }

export interface TowerSkin {
  base: THREE.BufferGeometry;
  /** Turns toward the target. */
  head: THREE.BufferGeometry;
  /** Slides back on recoil; the coolant sprayer has none. */
  barrel: THREE.BufferGeometry | null;
  /** The textures this turret is cut for. The five legacy turrets share `TowerArt.maps`; a catalog turret carries its division's atlas. */
  maps?: TowerMaps;
}

export type TowerSkins = Partial<Record<TowerKind, TowerSkin>>;

/** `maps` is the set the five legacy turrets share; catalog turrets that carry their own are in `skins[kind].maps`. */
export interface TowerArt { skins: TowerSkins; maps: TowerMaps }

/** Every distinct texture set of the turrets, the shared one first. */
export function allMaps(art: TowerArt): TowerMaps[] {
  const sets = new Set<TowerMaps>([art.maps]);
  for (const skin of Object.values(art.skins)) if (skin?.maps) sets.add(skin.maps);
  return [...sets];
}

export interface Art { bugs: BugSet; towers: TowerArt; base: BaseArt; soldier: SoldierArt }

/**
 * The turrets of one GLB, by kind: each is the nodes `<kind>__base`, `<kind>__head` and (for a gun that recoils) `<kind>__barrel`.
 * `towers.glb` carries the five legacy turrets; each division folder of the catalog (tools/blender/catalog_towers.py) carries its own.
 */
export async function parseSkins(buffer: ArrayBuffer, kinds: readonly string[]): Promise<Record<string, TowerSkin>> {
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  gltf.scene.updateMatrixWorld(true);
  const parts = new Map<string, THREE.BufferGeometry>();
  for (const node of gltf.scene.children) {
    const mesh = node as THREE.Mesh;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingSphere();
    mesh.geometry.dispose();
    parts.set(node.name, geometry);
  }
  const skins: Record<string, TowerSkin> = {};
  for (const kind of kinds) {
    const base = parts.get(`${kind}__base`), head = parts.get(`${kind}__head`);
    if (!base || !head) throw new Error(`Bug model set is incomplete: missing turret ${kind}`);
    skins[kind] = { base, head, barrel: parts.get(`${kind}__barrel`) ?? null };
  }
  return skins;
}

export async function parseTowers(buffer: ArrayBuffer): Promise<TowerSkins> {
  return parseSkins(buffer, SKINNED);
}

/**
 * Catalog towers whose own model is not cut yet: they wear another tower's skin until their kit's model pass (docs/torres-ledger.md). The sim does not
 * care what a tower looks like; the painted ring on the pad still carries the tower's own colour. Delete a row when its model arrives.
 */
export const STAND_IN_TOWER: Partial<Record<TowerKind, TowerKind>> = { optical: 'pulse', mortar: 'nova', tesla: 'arc', vulcan: 'pulse', incin: 'cryo', drone: 'extractor', radar: 'flak', overclock: 'polymer', plasma: 'rail', mines: 'disc', engineer: 'pulse', gunship: 'extractor' };

export interface TowerUrls { model: string; color: string; normal: string; orm: string }
/** One catalog division's files, and the towers its model carries (the keys of its index.json). */
export interface DivisionUrls extends TowerUrls { kinds: readonly string[] }

async function loadSet(urls: TowerUrls, kinds: readonly string[] | null): Promise<{ skins: Record<string, TowerSkin>; maps: TowerMaps }> {
  const loader = new THREE.TextureLoader();
  // The boot screen reports any failure to load models, hence the shared wording.
  const texture = async (url: string, colour = false): Promise<THREE.Texture> => {
    const map = await loader.loadAsync(url).catch(() => { throw new Error('Bug model set failed to load: turret texture'); });
    map.flipY = false; // glTF texture coordinates.
    map.anisotropy = 4;
    if (colour) map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const model = async () => {
    const response = await fetch(urls.model);
    if (!response.ok) throw new Error(`Bug model set failed to load: turrets ${response.status}`);
    const buffer = await response.arrayBuffer();
    return kinds ? parseSkins(buffer, kinds) : parseTowers(buffer);
  };
  const [skins, color, normal, orm] = await Promise.all([model(), texture(urls.color, true), texture(urls.normal), texture(urls.orm)]);
  return { skins, maps: { color, normal, orm } };
}

export async function loadTowers(urls: TowerUrls, divisions: readonly DivisionUrls[] = []): Promise<TowerArt> {
  const [legacy, ...loaded] = await Promise.all([loadSet(urls, null), ...divisions.map((d) => loadSet(d, d.kinds))]);
  const skins: Record<string, TowerSkin> = { ...legacy.skins };
  for (const division of loaded) for (const [kind, skin] of Object.entries(division.skins)) skins[kind] = { ...skin, maps: division.maps };
  for (const [kind, from] of Object.entries(STAND_IN_TOWER)) if (!skins[kind] && skins[from]) skins[kind] = skins[from];
  return { skins, maps: legacy.maps };
}
