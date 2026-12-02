import * as THREE from 'three';
import { LANE_BOARD, type Board } from './board.ts';
import { groundHeight, liftAboveGround } from './terrain.ts';
import { OrbitCamera } from './orbit.ts';

export interface Insets { top: number; right: number; bottom: number; left: number }

export interface ViewTarget { x: number; z: number; zoom: number }

const HOME: ViewTarget = { x: 0, z: 0, zoom: 1 };
/** Easing rate of the automatic camera: about a second to settle. */
const EASE = 4;

/**
 * Tactical camera that frames the battlefield inside the HUD-free rectangle.
 * Portrait screens rotate the view 90 degrees so the long axis runs vertically.
 *
 * Boards with a close resting view (the siege) also follow the fight on their own until the player takes
 * the camera; boards without one (the lane) frame the whole field and never move by themselves.
 */
export class TacticalCamera {
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 420);
  /** Multiple of the resting view. */
  zoom = 1;
  readonly pan = new THREE.Vector2();
  portrait = false;
  /** The player's setting "Auto camera": off, following returns to the resting view instead. */
  autoEnabled = true;
  private width = 1;
  private height = 1;
  private baseDist = 24;
  private fieldDist = 24;
  private nowDist = 24;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private trauma = 0;
  private shakeTime = 0;
  private cinematic = 0;
  private cinematicTarget = 0;
  private readonly target = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly probe = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  private readonly ndc = new THREE.Vector2();
  shakeScale = 1;
  private readonly orbit = new OrbitCamera();
  private free = false;
  private readonly baseShift = new THREE.Vector2();
  private readonly fieldShift = new THREE.Vector2();
  private board: Board = LANE_BOARD;
  private isManual = false;
  private followTarget: ViewTarget | null = null;
  private glide: ViewTarget | null = null;
  private held = false;
  private lastTime = 0;

  /** Distance from the board centre of the fitted view of the whole field. */
  get framingDistance(): number { return this.fieldDist; }
  /** Distance at which the base square fits (the whole field when the board has no close view). */
  get baseDistance(): number { return this.baseDist; }
  get fieldDistance(): number { return this.fieldDist; }
  /** Distance as rendered, with zoom and the menu flyover applied. */
  get currentDistance(): number { return this.nowDist; }
  /** Lowest zoom: the whole field. 1 when the board has no close view. */
  get minZoom(): number { return this.baseDist / this.fieldDist; }
  /** Elevation of the resting view, in radians. */
  get elevation(): number { return this.angles().elevation; }
  /** True once the player has taken the camera (siege only). */
  get manual(): boolean { return this.isManual; }
  /** The lane's shake was tuned at the whole-field distance; the siege keeps its size on screen at any zoom. */
  get shakeWorldScale(): number { return this.board.base ? this.nowDist / this.fieldDist : 1; }

  /** Frames a different field; takes effect at the next setViewport. */
  setBoard(board: Board): void {
    this.board = board;
    this.orbit.board = board;
    this.resetView();
  }

  setViewport(width: number, height: number, insets: Insets): void {
    this.width = width;
    this.height = height;
    this.insets = insets;
    this.portrait = height > width * 1.05;
    this.camera.aspect = width / height;
    this.fit();
  }

  private direction(out: THREE.Vector3, elevation: number, yaw: number): THREE.Vector3 {
    return out.set(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation));
  }

  /** Elevation and yaw of the resting view. */
  private angles(): { elevation: number; yaw: number } {
    const base = this.board.base;
    if (base) return { elevation: base.elevation, yaw: this.portrait ? base.portraitYaw : base.yaw };
    if (this.board.low) return { elevation: this.board.low.elevation, yaw: this.portrait ? -Math.PI / 2 : 0 };
    return { elevation: this.portrait ? 1.15 : 0.98, yaw: this.portrait ? -Math.PI / 2 : 0 };
  }

  /** Binary-searches the distance at which a box around the centre sits inside the safe rectangle. */
  private search(hx: number, hz: number, elevation: number, yaw: number, safeW: number, safeH: number): { distance: number; centerX: number; centerY: number } {
    const corners: [number, number, number][] = [];
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) corners.push([x, 0, z], [x * 0.94, 0.9, z * 0.94]);
    let lo = 6, hi = 140;
    let centerX = 0, centerY = 0;
    const camera = this.camera;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      this.direction(camera.position, elevation, yaw).multiplyScalar(mid);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y, z] of corners) {
        this.probe.set(x, y, z).project(camera);
        minX = Math.min(minX, this.probe.x); maxX = Math.max(maxX, this.probe.x);
        minY = Math.min(minY, this.probe.y); maxY = Math.max(maxY, this.probe.y);
      }
      const fits = ((maxX - minX) / 2) * this.width <= safeW && ((maxY - minY) / 2) * this.height <= safeH;
      if (fits) { hi = mid; centerX = (minX + maxX) / 2; centerY = (minY + maxY) / 2; } else lo = mid;
    }
    return { distance: hi, centerX, centerY };
  }

  private fit(): void {
    const { elevation, yaw } = this.angles();
    const safeW = Math.max(120, this.width - this.insets.left - this.insets.right);
    const safeH = Math.max(120, this.height - this.insets.top - this.insets.bottom);
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    // Shift the projection so the box centre lands in the middle of the safe rectangle.
    const shiftFor = (r: { centerX: number; centerY: number }, out: THREE.Vector2) => {
      const px = (r.centerX * 0.5 + 0.5) * this.width, py = (0.5 - r.centerY * 0.5) * this.height;
      out.set(px - (this.insets.left + safeW / 2), py - (this.insets.top + safeH / 2));
    };
    const field = this.search(this.board.cols / 2 + 0.55, this.board.rows / 2 + 0.35, elevation, yaw, safeW, safeH);
    this.fieldDist = field.distance;
    shiftFor(field, this.fieldShift);
    const base = this.board.base;
    if (base) {
      const close = this.search(base.half, base.half, elevation, yaw, safeW, safeH);
      this.baseDist = close.distance;
      shiftFor(close, this.baseShift);
    } else {
      this.baseDist = field.distance;
      this.baseShift.copy(this.fieldShift);
    }
    this.nowDist = this.baseDist / this.zoom;
    this.applyViewOffset();
  }

  /** The tactical view is shifted into the HUD-free rectangle; free look uses the whole screen. */
  private applyViewOffset(): void {
    if (this.free) { this.camera.clearViewOffset(); return; }
    // The shift follows the zoom between the whole field and the base square, and the flyover back to the field.
    const span = Math.log(this.minZoom);
    const wide = this.zoom >= 1 || span >= 0 ? 1 : Math.min(1, Math.max(0, 1 - Math.log(this.zoom) / span));
    const t = wide * (1 - this.cinematic);
    const x = this.fieldShift.x + (this.baseShift.x - this.fieldShift.x) * t;
    const y = this.fieldShift.y + (this.baseShift.y - this.fieldShift.y) * t;
    this.camera.setViewOffset(this.width, this.height, x, y, this.width, this.height);
  }

  /** Hands the camera to free orbit, starting from the current tactical angle. */
  startFreeLook(): void {
    this.free = true;
    this.trauma = 0;
    const { elevation, yaw } = this.angles();
    this.orbit.start({ yaw, elevation, distance: this.nowDist, x: this.pan.x, z: this.pan.y });
    this.applyViewOffset();
  }

  /** Returns to the tactical view with the zoom and pan it had before. */
  endFreeLook(): void {
    if (!this.free) return;
    this.free = false;
    this.applyViewOffset();
  }

  orbitBy(dx: number, dy: number): void { this.orbit.rotate(dx, dy); }
  orbitZoom(factor: number): void { this.orbit.zoomBy(factor); }
  orbitPan(dx: number, dy: number): void { this.orbit.pan(dx, dy, this.height); }
  orbitReset(): void { this.orbit.reset(); }

  setCinematic(on: boolean): void { this.cinematicTarget = on ? 1 : 0; }

  snap(): void { this.cinematic = this.cinematicTarget; this.trauma = 0; }

  addShake(amount: number): void { if (!this.free) this.trauma = Math.min(0.7, this.trauma + amount); }

  /** The automatic camera's wish; null is the resting view. Ignored while the player has the camera. */
  setFollow(target: ViewTarget | null): void { this.followTarget = target; }

  /** Gives the camera back to the automatic mode. */
  follow(): void {
    this.isManual = false;
    this.glide = null;
  }

  /** Called every frame: while true the camera stays exactly where it is. */
  hold(on: boolean): void { this.held = on; }

  /** Eases once to this view and stays manual. Any drag, wheel or key cancels it. */
  glideTo(x: number, z: number, zoom: number): void {
    if (!this.board.base) return;
    this.isManual = true;
    this.glide = { x, z, zoom };
  }

  /** Test hook: manual, zooms out until the point is on screen, then snaps. */
  reveal(x: number, z: number): void {
    if (!this.board.base) return;
    this.take();
    for (let i = 0; i < 60; i++) {
      this.update(0, this.lastTime);
      if (this.visible(x, z)) return;
      if (this.zoom <= this.minZoom) break;
      this.zoom = Math.max(this.minZoom, this.zoom * 0.9);
      this.clampPan();
    }
    this.update(0, this.lastTime);
  }

  private visible(x: number, z: number): boolean {
    const p = this.project(x, 0.05, z);
    return p.x >= this.insets.left && p.x <= this.width - this.insets.right && p.y >= this.insets.top && p.y <= this.height - this.insets.bottom;
  }

  /** The player moved the camera: it is theirs until they ask for it back. */
  private take(): void {
    if (!this.board.base) return;
    this.isManual = true;
    this.glide = null;
  }

  zoomBy(factor: number, clientX?: number, clientY?: number): void {
    this.take();
    const before = clientX === undefined ? null : this.pick(clientX, clientY!, this.probe.clone());
    const previous = this.zoom;
    this.zoom = Math.max(this.minZoom, Math.min(this.board.maxZoom, this.zoom * factor));
    if (before && this.zoom !== previous) {
      const k = 1 - previous / this.zoom;
      this.pan.x += (before.x - this.pan.x) * k;
      this.pan.y += (before.z - this.pan.y) * k;
    }
    this.clampPan();
  }

  panByPixels(dx: number, dy: number): void {
    this.take();
    const a = this.pick(this.width / 2, this.height / 2, new THREE.Vector3());
    const b = this.pick(this.width / 2 + dx, this.height / 2 + dy, new THREE.Vector3());
    if (!a || !b) return;
    this.pan.x -= b.x - a.x;
    this.pan.y -= b.z - a.z;
    this.clampPan();
  }

  private clampPan(): void {
    const k = Math.max(0, 1 - this.minZoom / this.zoom);
    const hx = this.board.cols / 2, hz = this.board.rows / 2;
    this.pan.x = Math.max(-hx * k, Math.min(hx * k, this.pan.x));
    this.pan.y = Math.max(-hz * k, Math.min(hz * k, this.pan.y));
  }

  resetView(): void {
    this.zoom = 1;
    this.pan.set(0, 0);
    this.isManual = false;
    this.followTarget = null;
    this.glide = null;
  }

  /** Moves pan and zoom toward the wanted view. */
  private ease(goal: ViewTarget, dt: number): void {
    if (dt <= 0) return;
    const k = 1 - Math.exp(-EASE * dt);
    this.pan.x += (goal.x - this.pan.x) * k;
    this.pan.y += (goal.z - this.pan.y) * k;
    const wanted = Math.max(this.minZoom, Math.min(this.board.maxZoom, goal.zoom));
    this.zoom *= Math.pow(wanted / this.zoom, k);
    this.clampPan();
  }

  update(dt: number, time: number): void {
    this.lastTime = time;
    if (this.free) {
      this.orbit.apply(this.camera);
      if (this.camera.position.y < groundHeight(this.camera.position.x, this.camera.position.z, this.board) + 0.5) {
        liftAboveGround(this.camera.position, this.board);
        this.camera.lookAt(this.orbit.target);
        this.camera.updateMatrixWorld();
      }
      return;
    }
    if (this.board.base) {
      if (this.glide) { if (!this.held) this.ease(this.glide, dt); }
      else if (!this.isManual && !this.held) this.ease(this.autoEnabled && this.followTarget ? this.followTarget : HOME, dt);
    }
    this.cinematic += (this.cinematicTarget - this.cinematic) * Math.min(1, dt * 2.6);
    const c = this.cinematic;
    const { elevation, yaw } = this.angles();
    // The menu flyover keeps the pre-existing look: the old straight-on angle and the whole field.
    const menuYaw = this.portrait ? -Math.PI / 2 : 0;
    const orbit = Math.sin(time * 0.09) * 0.5 - 0.35;
    this.direction(this.offset, elevation + (0.5 - elevation) * c, yaw + (menuYaw - yaw) * c + orbit * c);
    const distance = (this.baseDist / this.zoom * (1 - c) + this.fieldDist * c) * (1 - c * (this.portrait ? 0.12 : 0.22));
    this.nowDist = distance;
    this.applyViewOffset();
    this.target.set(this.pan.x * (1 - c) + c * 2.5, 0, this.pan.y * (1 - c));
    this.camera.position.copy(this.offset).multiplyScalar(distance).add(this.target);
    this.camera.lookAt(this.target);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.shakeTime += dt;
    const power = this.trauma * this.trauma * this.shakeScale;
    if (power > 0.0001) {
      const t = this.shakeTime * 38;
      const reach = this.shakeWorldScale;
      this.camera.position.x += Math.sin(t * 1.1) * power * 0.8 * reach;
      this.camera.position.y += Math.sin(t * 1.7 + 1) * power * 0.55 * reach;
      this.camera.position.z += Math.sin(t * 1.3 + 2) * power * 0.8 * reach;
      this.camera.rotateZ(Math.sin(t * 0.9) * power * 0.025);
    }
    this.camera.updateMatrixWorld();
  }

  /** Intersects a screen point (CSS pixels relative to the canvas) with the deck plane. */
  pick(x: number, y: number, out: THREE.Vector3): THREE.Vector3 | null {
    this.ndc.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, out);
  }

  /** The world ray through a screen point. */
  rayAt(x: number, y: number, out: THREE.Ray): THREE.Ray {
    this.ndc.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return out.copy(this.ray.ray);
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    this.probe.set(x, y, z).project(this.camera);
    return { x: (this.probe.x * 0.5 + 0.5) * this.width, y: (0.5 - this.probe.y * 0.5) * this.height };
  }
}
