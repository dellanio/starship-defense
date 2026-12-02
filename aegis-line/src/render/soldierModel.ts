import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** The Meshy soldier, cut at the hips: see tools/blender/meshy_soldier.py. */

export const LIMBS = ['torso', 'legL', 'legR'] as const;
export type Limb = (typeof LIMBS)[number];
export type SoldierLevel = Record<Limb, THREE.BufferGeometry>;

export interface SoldierParts {
  near: SoldierLevel;
  far: SoldierLevel;
  /** Where each leg hangs; its geometry is centred there. */
  pivots: { legL: THREE.Vector3; legR: THREE.Vector3 };
}

export interface SoldierArt { parts: SoldierParts; maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture } }

export async function parseSoldier(buffer: ArrayBuffer): Promise<SoldierParts> {
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  gltf.scene.updateMatrixWorld(true);
  const nodes = new Map(gltf.scene.children.map((node) => [node.name, node as THREE.Mesh]));
  const part = (level: string, limb: Limb): THREE.Mesh => {
    const mesh = nodes.get(`${level}__${limb}`);
    if (!mesh?.geometry) throw new Error(`Bug model set is incomplete: missing soldier ${level} ${limb}`);
    return mesh;
  };
  const level = (name: string): SoldierLevel => Object.fromEntries(LIMBS.map((limb) => {
    const geometry = part(name, limb).geometry.clone();
    geometry.computeBoundingSphere();
    return [limb, geometry];
  })) as SoldierLevel;
  const parts: SoldierParts = {
    near: level('near'), far: level('far'),
    pivots: { legL: part('near', 'legL').position.clone(), legR: part('near', 'legR').position.clone() },
  };
  for (const mesh of nodes.values()) mesh.geometry?.dispose();
  return parts;
}

export interface SoldierUrls { model: string; color: string; normal: string; orm: string }

export async function loadSoldier(urls: SoldierUrls): Promise<SoldierArt> {
  const loader = new THREE.TextureLoader();
  // The boot screen reports any failure to load models, hence the shared wording.
  const texture = async (url: string, colour = false): Promise<THREE.Texture> => {
    const map = await loader.loadAsync(url).catch(() => { throw new Error('Bug model set failed to load: soldier texture'); });
    map.flipY = false; // glTF texture coordinates.
    map.anisotropy = 4;
    if (colour) map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const model = async () => {
    const response = await fetch(urls.model);
    if (!response.ok) throw new Error(`Bug model set failed to load: soldier ${response.status}`);
    return parseSoldier(await response.arrayBuffer());
  };
  const [parts, color, normal, orm] = await Promise.all([model(), texture(urls.color, true), texture(urls.normal), texture(urls.orm)]);
  return { parts, maps: { color, normal, orm } };
}
