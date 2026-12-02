import * as THREE from 'three';
import { LANE_BOARD, type Board } from './board.ts';

export interface OrbitPose { yaw: number; elevation: number; distance: number; x: number; z: number }

export const ORBIT_LIMITS = {
  /** Radians above the deck: low enough for a horizon shot, never under the platform. */
  minElevation: 0.06,
  maxElevation: 1.45,
  minDistance: 3.5,
  maxDistance: 70,
  /** How far the focus point may travel from the centre of the lane board; larger boards use their own size. */
  rangeX: LANE_BOARD.cols / 2 + 2,
  rangeZ: LANE_BOARD.rows / 2 + 2,
  yawPerPixel: 0.006,
  elevationPerPixel: 0.005,
};

const FOCUS_HEIGHT = 0.6;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Free look for appreciating the scene: circle, tilt, dolly and slide a focus point over the platform. */
export class OrbitCamera {
  yaw = 0;
  elevation = 1;
  distance = 24;
  readonly target = new THREE.Vector3(0, FOCUS_HEIGHT, 0);
  private home: OrbitPose = { yaw: 0, elevation: 1, distance: 24, x: 0, z: 0 };
  board: Board = LANE_BOARD;

  start(pose: OrbitPose): void {
    this.home = { ...pose };
    this.reset();
  }

  reset(): void {
    const { yaw, elevation, distance, x, z } = this.home;
    this.yaw = yaw;
    this.elevation = elevation;
    this.distance = distance;
    this.target.set(x, FOCUS_HEIGHT, z);
  }

  /** Drag in CSS pixels: sideways circles the platform, downwards looks from higher up. */
  rotate(dx: number, dy: number): void {
    this.yaw -= dx * ORBIT_LIMITS.yawPerPixel;
    this.elevation = clamp(this.elevation + dy * ORBIT_LIMITS.elevationPerPixel, ORBIT_LIMITS.minElevation, ORBIT_LIMITS.maxElevation);
  }

  /** Factor above 1 moves closer. */
  zoomBy(factor: number): void {
    // Narrow screens can start beyond the usual limit; never yank them inwards.
    const max = Math.max(ORBIT_LIMITS.maxDistance, this.home.distance);
    this.distance = clamp(this.distance / factor, ORBIT_LIMITS.minDistance, max);
  }

  /** Slides the focus along the ground so the scene follows the drag. */
  pan(dx: number, dy: number, viewportHeight: number): void {
    const perPixel = this.distance * 0.62 / Math.max(1, viewportHeight);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Ground-plane right is (cos, -sin); away from the camera is (-sin, -cos).
    const x = this.target.x + (-cos * dx - sin * dy) * perPixel;
    const z = this.target.z + (sin * dx - cos * dy) * perPixel;
    const rangeX = this.board.cols / 2 + 2, rangeZ = this.board.rows / 2 + 2;
    this.target.x = clamp(x, -rangeX, rangeX);
    this.target.z = clamp(z, -rangeZ, rangeZ);
  }

  apply(camera: THREE.PerspectiveCamera): void {
    const flat = Math.cos(this.elevation) * this.distance;
    camera.position.set(
      this.target.x + Math.sin(this.yaw) * flat,
      this.target.y + Math.sin(this.elevation) * this.distance,
      this.target.z + Math.cos(this.yaw) * flat,
    );
    camera.lookAt(this.target);
    camera.updateMatrixWorld();
  }
}
