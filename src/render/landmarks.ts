import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { LookId } from './looks.ts';

/**
 * The Meshy landmark of a campaign look, cut by tools/blender/landmarks.py into src/assets/landmarks/<look>/. Only the landmark of the
 * phase on show is downloaded (the glob gives URLs, nothing is fetched until asked); a look without a folder, or a failed download,
 * resolves to null and the field keeps its block stand-in.
 */
export interface LandmarkIndex { id: string; triangles: number; lodTriangles: number; height: number; footprint: [number, number] }
export interface LandmarkArt {
  geometry: THREE.BufferGeometry;
  lod: THREE.BufferGeometry;
  maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture };
  index: LandmarkIndex;
}

const FILES = import.meta.glob('../assets/landmarks/*/*', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const loaded = new Map<LookId, Promise<LandmarkArt | null>>();

const url = (look: LookId, file: string) => FILES[`../assets/landmarks/${look}/${file}`];

async function fetchLandmark(look: LookId): Promise<LandmarkArt | null> {
  const parts = ['landmark.glb', 'color.webp', 'normal.webp', 'orm.webp', 'index.json'].map((f) => url(look, f));
  if (parts.some((p) => !p)) return null;
  try {
    const [model, color, normal, orm, index] = await Promise.all(parts.map((p) => p!()));
    const textures = new THREE.TextureLoader();
    const texture = async (u: string, colour = false) => {
      const map = await textures.loadAsync(u);
      map.flipY = false;
      map.anisotropy = 4;
      if (colour) map.colorSpace = THREE.SRGBColorSpace;
      return map;
    };
    const [gltf, colorMap, normalMap, ormMap, info] = await Promise.all([
      new GLTFLoader().loadAsync(model), texture(color, true), texture(normal), texture(orm),
      fetch(index).then((r) => r.json() as Promise<LandmarkIndex>),
    ]);
    gltf.scene.updateMatrixWorld(true);
    const meshes = new Map<string, THREE.BufferGeometry>();
    gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) meshes.set(o.name, o.geometry.clone().applyMatrix4(o.matrixWorld)); });
    const geometry = meshes.get('landmark'), lod = meshes.get('landmark__lod');
    if (!geometry || !lod) return null;
    return { geometry, lod, maps: { color: colorMap, normal: normalMap, orm: ormMap }, index: info };
  } catch {
    return null;
  }
}

/** The landmark of a look, downloaded once; null when it has none or it could not be loaded. */
export function loadLandmark(look: LookId): Promise<LandmarkArt | null> {
  let promise = loaded.get(look);
  if (!promise) {
    promise = fetchLandmark(look).then((art) => { if (!art) loaded.delete(look); return art; });
    loaded.set(look, promise);
  }
  return promise;
}

/** Whether a look has a landmark model to load at all. */
export const hasLandmark = (look: LookId): boolean => !!url(look, 'landmark.glb');
