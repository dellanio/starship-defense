import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { skipDarkSpots } from '../src/render/spotSkip.ts';

test('a pixel outside the floodlights skips their shading, and only theirs', () => {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  // If a new three.js words its loop another way, the patch does nothing and free play pays for four dark lights again: this says so.
  expect(chunk.split('if ( directLight.visible ) RE_Direct(').length - 1).toBe(1);
  expect(chunk.indexOf('if ( directLight.visible ) RE_Direct(')).toBeGreaterThan(chunk.indexOf('NUM_SPOT_LIGHTS > 0'));
  expect(chunk.indexOf('if ( directLight.visible ) RE_Direct(')).toBeLessThan(chunk.indexOf('NUM_DIR_LIGHTS > 0'));
  expect(skipDarkSpots(chunk)).toBe(chunk);
});
