import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { ORBIT_LIMITS, OrbitCamera } from '../src/render/orbit.ts';

// Pure camera math; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'math is platform independent'));

const started = () => {
  const orbit = new OrbitCamera();
  orbit.start({ yaw: 0, elevation: 0.98, distance: 24, x: 0, z: 0 });
  return orbit;
};
const pose = (orbit: OrbitCamera) => {
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 420);
  orbit.apply(camera);
  return camera;
};

test('dragging sideways circles the platform at the same distance', () => {
  const orbit = started();
  const before = pose(orbit).position.clone();
  orbit.rotate(-260, 0);
  const after = pose(orbit).position;
  expect(after.distanceTo(before)).toBeGreaterThan(5);
  expect(after.distanceTo(orbit.target)).toBeCloseTo(before.distanceTo(orbit.target), 5);
  expect(after.y).toBeCloseTo(before.y, 5);
});

test('a full turn is possible in either direction', () => {
  const orbit = started();
  orbit.rotate(5000, 0);
  expect(Math.abs(orbit.yaw)).toBeGreaterThan(Math.PI * 2);
});

test('tilt stops above the deck and short of straight down', () => {
  const orbit = started();
  orbit.rotate(0, -5000);
  expect(orbit.elevation).toBe(ORBIT_LIMITS.minElevation);
  expect(pose(orbit).position.y).toBeGreaterThan(0.5);
  orbit.rotate(0, 5000);
  expect(orbit.elevation).toBe(ORBIT_LIMITS.maxElevation);
});

test('zoom reaches close-up detail and a wide shot, within limits', () => {
  const orbit = started();
  orbit.zoomBy(1000);
  expect(orbit.distance).toBe(ORBIT_LIMITS.minDistance);
  orbit.zoomBy(0.0001);
  expect(orbit.distance).toBe(ORBIT_LIMITS.maxDistance);
});

test('panning moves the focus along the screen axes after turning, and stays near the platform', () => {
  const orbit = started();
  orbit.rotate(-Math.PI / 2 / ORBIT_LIMITS.yawPerPixel, 0); // quarter turn
  const camera = pose(orbit);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const start = orbit.target.clone();
  orbit.pan(100, 0, 720); // drag right: the scene follows, so the focus moves left
  const moved = orbit.target.clone().sub(start);
  expect(moved.dot(right)).toBeLessThan(-1);
  expect(moved.y).toBe(0);
  for (let i = 0; i < 100; i++) orbit.pan(500, 500, 720);
  expect(Math.abs(orbit.target.x)).toBeLessThanOrEqual(ORBIT_LIMITS.rangeX);
  expect(Math.abs(orbit.target.z)).toBeLessThanOrEqual(ORBIT_LIMITS.rangeZ);
});

test('reset returns to the pose the free camera started from', () => {
  const orbit = started();
  const before = pose(orbit).position.clone();
  orbit.rotate(300, 80);
  orbit.zoomBy(2);
  orbit.pan(120, -90, 720);
  orbit.reset();
  expect(pose(orbit).position.distanceTo(before)).toBeLessThan(1e-6);
});

test('a start farther than the usual limit is not pulled in', () => {
  const orbit = new OrbitCamera();
  orbit.start({ yaw: 0, elevation: 1.15, distance: 90, x: 0, z: 0 });
  expect(orbit.distance).toBe(90);
});
