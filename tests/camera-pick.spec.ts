import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { pickPiece, type PieceBox } from '../src/render/picking.ts';

// Pure ray math; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'math is platform independent'));

const ray = (from: [number, number, number], to: [number, number, number]) =>
  new THREE.Ray(new THREE.Vector3(...from), new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize());
const piece = (id: number, x: number, z: number, height = 1.6, half = 0.4): PieceBox => ({ id, kind: 'tower', x, z, half, height });

test('a ray through the side of a tall piece hits it, not the tile behind', () => {
  expect(pickPiece(ray([6, 5, 6], [0, 1, 0]), [piece(1, 0, 0)])?.id).toBe(1);
});

test('the nearest of two hit pieces wins', () => {
  const hit = pickPiece(ray([8, 3, 8], [0, 0.8, 0]), [piece(1, 0, 0), piece(2, 3, 3)]);
  expect(hit?.id).toBe(2);
});

test('a ray that passes over a low wall returns null', () => {
  expect(pickPiece(ray([6, 5, 6], [0, 3, 0]), [piece(1, 0, 0, 0.65)])).toBeNull();
});

test('a ray straight down onto the top face hits', () => {
  expect(pickPiece(ray([0, 5, 0], [0, 0, 0]), [piece(1, 0, 0)])?.id).toBe(1);
});

test('an empty list returns null', () => {
  expect(pickPiece(ray([6, 5, 6], [0, 1, 0]), [])).toBeNull();
});
