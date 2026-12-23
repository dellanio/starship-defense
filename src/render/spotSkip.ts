import * as THREE from 'three';

/**
 * three.js works out a spotlight's shading even where its light does not fall. The campaign's four floodlights (view.ts) are always in the scene, so every
 * pixel outside their pools, and all of free play, where they are dark, paid for them. This skips the shading there; the image is the same.
 */
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
export function skipDarkSpots(chunk: string): string {
  const spots = chunk.indexOf('NUM_SPOT_LIGHTS > 0'), at = spots < 0 ? -1 : chunk.indexOf(CALL, spots);
  if (at < 0 || chunk.lastIndexOf('if ( directLight.visible ) ', at) === at - 27) return chunk;
  return `${chunk.slice(0, at)}if ( directLight.visible ) ${chunk.slice(at)}`;
}
THREE.ShaderChunk.lights_fragment_begin = skipDarkSpots(THREE.ShaderChunk.lights_fragment_begin);
