import * as THREE from 'three';

const bitmaps = typeof createImageBitmap === 'function' ? new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null;
const images = new THREE.TextureLoader();

/**
 * Loads a glTF atlas map (no flip, anisotropy 4; sRGB when it holds colour). The image is decoded off the main thread
 * (createImageBitmap) where the browser can, instead of in the first upload to the GPU, which held the first frame for a second or more.
 * The options match what three.js asks of an <img> upload here, so the pixels are the same: no flip, no premultiplied alpha, no colour conversion.
 */
export async function loadAtlasMap(url: string, colour = false): Promise<THREE.Texture> {
  const map = bitmaps ? new THREE.Texture(await bitmaps.loadAsync(url)) : await images.loadAsync(url);
  map.flipY = false; // glTF texture coordinates.
  map.anisotropy = 4;
  if (colour) map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}
