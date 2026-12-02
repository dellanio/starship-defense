import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** The Meshy command building of the siege mode: see tools/blender/meshy_base.py. */
export interface BaseArt {
  geometry: THREE.BufferGeometry;
  maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; glow: THREE.Texture };
}

export async function parseBase(buffer: ArrayBuffer): Promise<THREE.BufferGeometry> {
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  gltf.scene.updateMatrixWorld(true);
  const mesh = gltf.scene.children.find((node) => node.name === 'base') as THREE.Mesh | undefined;
  if (!mesh?.geometry) throw new Error('Bug model set is incomplete: missing the base building');
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mesh.geometry.dispose();
  return geometry;
}

export interface BaseUrls { model: string; color: string; normal: string; orm: string; glow: string }

export async function loadBase(urls: BaseUrls): Promise<BaseArt> {
  const loader = new THREE.TextureLoader();
  // The boot screen reports any failure to load models, hence the shared wording.
  const texture = async (url: string, colour = false): Promise<THREE.Texture> => {
    const map = await loader.loadAsync(url).catch(() => { throw new Error('Bug model set failed to load: base texture'); });
    map.flipY = false; // glTF texture coordinates.
    map.anisotropy = 4;
    if (colour) map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const model = async () => {
    const response = await fetch(urls.model);
    if (!response.ok) throw new Error(`Bug model set failed to load: base ${response.status}`);
    return parseBase(await response.arrayBuffer());
  };
  const [geometry, color, normal, orm, glow] = await Promise.all([
    model(), texture(urls.color, true), texture(urls.normal), texture(urls.orm), texture(urls.glow, true),
  ]);
  return { geometry, maps: { color, normal, orm, glow } };
}
