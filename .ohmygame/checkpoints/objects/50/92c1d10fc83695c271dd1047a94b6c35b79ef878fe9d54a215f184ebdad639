import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { LANE_BOARD, SIEGE_BOARD, type Board } from '../src/render/board.ts';
import { TacticalCamera, type Insets } from '../src/render/camera.ts';

// Pure camera math; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'math is platform independent'));

/** HUD-free insets measured from the running page (the readout Ui.insets() uses) on the three test screens. */
const SCREENS = {
  desktop: { w: 1280, h: 720, insets: { top: 66, right: 6, bottom: 108, left: 6 } },
  portrait: { w: 390, h: 664, insets: { top: 94, right: 6, bottom: 164, left: 6 } },
  landscape: { w: 750, h: 342, insets: { top: 47, right: 148, bottom: 6, left: 6 } },
} as const;
type Screen = keyof typeof SCREENS;

/** Frozen copy of the whole-field framing used before the siege camera change. */
function oldDistance(board: Board, w: number, h: number, insets: Insets): number {
  const portrait = h > w * 1.05;
  const elevation = portrait ? 1.15 : 0.98, yaw = portrait ? -Math.PI / 2 : 0;
  const safeW = Math.max(120, w - insets.left - insets.right), safeH = Math.max(120, h - insets.top - insets.bottom);
  const hx = board.cols / 2 + 0.55, hz = board.rows / 2 + 0.35;
  const camera = new THREE.PerspectiveCamera(34, w / h, 0.5, 420);
  const p = new THREE.Vector3();
  let lo = 6, hi = 140;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    camera.position.set(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation)).multiplyScalar(mid);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const [k, y] of [[1, 0], [0.94, 0.9]]) {
      p.set(x * k, y, z * k).project(camera);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    if (((maxX - minX) / 2) * w <= safeW && ((maxY - minY) / 2) * h <= safeH) hi = mid; else lo = mid;
  }
  return hi;
}

const rigFor = (board: Board, screen: Screen): TacticalCamera => {
  const { w, h, insets } = SCREENS[screen];
  const rig = new TacticalCamera();
  rig.setBoard(board);
  rig.setViewport(w, h, insets);
  rig.update(0, 0);
  return rig;
};
const run = (rig: TacticalCamera, steps: number, dt = 1 / 60) => { for (let i = 0; i < steps; i++) rig.update(dt, i * dt); };
const inside = (rig: TacticalCamera, screen: Screen, x: number, y: number, z: number, slack = 2): boolean => {
  const { w, h, insets } = SCREENS[screen];
  const p = rig.project(x, y, z);
  return p.x >= insets.left - slack && p.x <= w - insets.right + slack && p.y >= insets.top - slack && p.y <= h - insets.bottom + slack;
};
const screens = Object.keys(SCREENS) as Screen[];

test('lane framing is untouched', () => {
  for (const s of screens) {
    const { w, h, insets } = SCREENS[s];
    const rig = rigFor(LANE_BOARD, s);
    const old = oldDistance(LANE_BOARD, w, h, insets);
    expect(rig.framingDistance).toBeCloseTo(old, 6);
    expect(rig.baseDistance).toBeCloseTo(old, 6);
    expect(rig.fieldDistance).toBeCloseTo(old, 6);
    expect(rig.minZoom).toBe(1);
    rig.panByPixels(30, 10);
    rig.zoomBy(1.5);
    expect(rig.manual).toBe(false);
    expect(rig.shakeWorldScale).toBe(1);
  }
});

test('the siege base view is larger than today\'s whole-field view', () => {
  for (const s of screens) {
    const { w, h, insets } = SCREENS[s];
    const rig = rigFor(SIEGE_BOARD, s);
    const gain = oldDistance(SIEGE_BOARD, w, h, insets) / rig.baseDistance;
    expect(gain, s).toBeGreaterThanOrEqual(s === 'portrait' ? 1.4 : 1.25);
  }
});

test('the base square fits the HUD-free rectangle', () => {
  const half = SIEGE_BOARD.base!.half;
  for (const s of screens) {
    const rig = rigFor(SIEGE_BOARD, s);
    for (const x of [-half, half]) for (const z of [-half, half]) {
      expect(inside(rig, s, x, 0, z), `${s} ${x},${z}`).toBe(true);
      expect(inside(rig, s, x * 0.94, 0.9, z * 0.94), `${s} top ${x},${z}`).toBe(true);
    }
  }
});

test('zoom goes from the whole field to 2.6 over the base view', () => {
  for (const s of screens) {
    const rig = rigFor(SIEGE_BOARD, s);
    expect(rig.minZoom).toBeLessThan(1);
    rig.zoomBy(0.0001);
    expect(rig.zoom).toBeCloseTo(rig.minZoom, 8);
    rig.update(0, 0);
    const hx = SIEGE_BOARD.cols / 2 + 0.55, hz = SIEGE_BOARD.rows / 2 + 0.35;
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) expect(inside(rig, s, x, 0, z, 3), `${s} field ${x},${z}`).toBe(true);
    rig.panByPixels(500, 500);
    expect(rig.pan.length()).toBeCloseTo(0, 8);
    rig.zoomBy(1000);
    expect(rig.zoom).toBe(2.6);
    for (let i = 0; i < 40; i++) { rig.update(0, 0); rig.panByPixels(400, 400); }
    expect(Math.abs(rig.pan.x)).toBeLessThanOrEqual(SIEGE_BOARD.cols / 2);
    expect(Math.abs(rig.pan.y)).toBeLessThanOrEqual(SIEGE_BOARD.rows / 2);
  }
});

test('following eases in about a second and never jumps', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.setFollow({ x: 6, z: 0, zoom: 1.8 });
  let last = rig.pan.x, biggest = 0;
  for (let i = 0; i < 72; i++) {
    rig.update(1 / 60, i / 60);
    biggest = Math.max(biggest, Math.abs(rig.pan.x - last));
    last = rig.pan.x;
  }
  expect(biggest).toBeLessThan(0.5);
  expect(Math.abs(rig.pan.x - 6)).toBeLessThan(0.3);
  expect(Math.abs(rig.zoom - 1.8)).toBeLessThan(0.09);
  expect(rig.manual).toBe(false);
});

test('manual stops following until follow()', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.panByPixels(30, 0);
  expect(rig.manual).toBe(true);
  const before = rig.pan.clone();
  rig.setFollow({ x: 6, z: 0, zoom: 1.8 });
  run(rig, 60);
  expect(rig.pan.distanceTo(before)).toBeLessThan(1e-9);
  rig.follow();
  expect(rig.manual).toBe(false);
  run(rig, 120);
  expect(Math.abs(rig.pan.x - 6)).toBeLessThan(0.1);
});

test('with Auto camera off, follow() returns to the base view', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.autoEnabled = false;
  rig.setFollow({ x: 6, z: 0, zoom: 1.8 });
  run(rig, 120);
  expect(rig.pan.length()).toBeLessThan(1e-6);
  expect(rig.zoom).toBeCloseTo(1, 6);
  rig.zoomBy(2);
  rig.panByPixels(80, 0);
  expect(rig.manual).toBe(true);
  rig.follow();
  run(rig, 160);
  expect(rig.pan.length()).toBeLessThan(0.05);
  expect(rig.zoom).toBeCloseTo(1, 1);
});

test('hold keeps the camera exactly where it is', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.setFollow({ x: 6, z: 0, zoom: 1.8 });
  const before = rig.camera.position.clone();
  for (let i = 0; i < 60; i++) { rig.hold(true); rig.update(1 / 60, i / 60); }
  expect(rig.camera.position.distanceTo(before)).toBeLessThan(1e-9);
  for (let i = 0; i < 30; i++) { rig.hold(false); rig.update(1 / 60, i / 60); }
  expect(rig.camera.position.distanceTo(before)).toBeGreaterThan(0.5);
});

test('glideTo ends manual at the target in about a second, and a drag cancels it midway', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.glideTo(6, 0, 1.8);
  expect(rig.manual).toBe(true);
  run(rig, 72);
  expect(Math.abs(rig.pan.x - 6)).toBeLessThan(0.3);
  expect(Math.abs(rig.zoom - 1.8)).toBeLessThan(0.09);
  expect(rig.manual).toBe(true);
  rig.glideTo(-6, 0, 1.2);
  run(rig, 20);
  rig.panByPixels(5, 0);
  const frozen = rig.pan.clone();
  run(rig, 60);
  expect(rig.pan.distanceTo(frozen)).toBeLessThan(1e-9);
});

test('reveal brings any tile into view and snaps', () => {
  for (const s of screens) {
    for (const [col, row] of [[0, 0], [24, 0], [0, 18], [24, 18]]) {
      const rig = rigFor(SIEGE_BOARD, s);
      rig.reveal(col - 12, row - 9);
      expect(rig.manual).toBe(true);
      expect(inside(rig, s, col - 12, 0.05, row - 9), `${s} ${col},${row}`).toBe(true);
    }
  }
});

test('shake on screen is about the same at any zoom', () => {
  const displacement = (zoom: number) => {
    const rig = rigFor(SIEGE_BOARD, 'desktop');
    rig.zoomBy(zoom);
    rig.shakeScale = 0;
    rig.update(0, 0);
    const rest = rig.camera.position.clone();
    rig.shakeScale = 1;
    rig.addShake(0.7);
    let peak = 0;
    for (let i = 0; i < 30; i++) { rig.update(1 / 60, 0); peak = Math.max(peak, rig.camera.position.distanceTo(rest)); }
    return { peak, scale: rig.shakeWorldScale, distance: rig.currentDistance, field: rig.fieldDistance, min: rig.minZoom };
  };
  const wide = displacement(0.0001), close = displacement(1000);
  expect(close.scale).toBeCloseTo(close.distance / close.field, 6);
  expect(close.peak / wide.peak).toBeCloseTo(close.distance / wide.distance, 1);
  expect(close.peak / wide.peak).toBeGreaterThan(0.1);
});

test('the menu flyover keeps the old distance rule', () => {
  for (const s of screens) {
    const rig = rigFor(SIEGE_BOARD, s);
    rig.setCinematic(true);
    rig.snap();
    rig.update(0, 0);
    const k = SCREENS[s].h > SCREENS[s].w * 1.05 ? 0.12 : 0.22;
    expect(rig.currentDistance).toBeCloseTo(rig.fieldDistance * (1 - k), 6);
  }
});

test('a glide also waits while the player is busy', () => {
  const rig = rigFor(SIEGE_BOARD, 'desktop');
  rig.glideTo(6, 0, 1.8);
  const before = rig.camera.position.clone();
  for (let i = 0; i < 30; i++) { rig.hold(true); rig.update(1 / 60, i / 60); }
  expect(rig.camera.position.distanceTo(before)).toBeLessThan(1e-9);
  for (let i = 0; i < 30; i++) { rig.hold(false); rig.update(1 / 60, i / 60); }
  expect(rig.camera.position.distanceTo(before)).toBeGreaterThan(0.2);
});
