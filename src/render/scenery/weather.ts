import * as THREE from 'three';
import type { Look } from '../looks.ts';
import { createSeededRandom } from '../../utils/random.ts';

/** What falls or floats over a campaign field. Positions are a function of time, so a frame skipped or a tab left changes nothing. */
type Kind = Exclude<Look['weather'], 'none' | 'heat' | 'dust'>;

interface Spec { count: number; size: number; color: number; opacity: number; velocity: [number, number, number]; box: [number, number, number]; sway: number }

const SPECS: Record<Kind, Spec> = {
  snow: { count: 900, size: 0.07, color: 0xf2f6fa, opacity: 0.3, velocity: [1.6, -1.1, 0.5], box: [44, 9, 34], sway: 0.3 },
  rain: { count: 1100, size: 0.05, color: 0xb9c6d2, opacity: 0.22, velocity: [0.4, -9, 0.2], box: [40, 10, 30], sway: 0 },
  ash: { count: 600, size: 0.06, color: 0x9a948e, opacity: 0.28, velocity: [0.35, -0.45, 0.15], box: [44, 8, 34], sway: 0.25 },
  spores: { count: 380, size: 0.07, color: 0xe8dcc0, opacity: 0.22, velocity: [0.1, 0.12, 0.05], box: [40, 5, 30], sway: 0.35 },
  pollen: { count: 420, size: 0.06, color: 0xf0f2e4, opacity: 0.2, velocity: [0.3, 0.05, 0.12], box: [40, 4, 30], sway: 0.3 },
  embers: { count: 260, size: 0.05, color: 0xd9a066, opacity: 0.2, velocity: [0.05, 0.2, 0.04], box: [36, 6, 28], sway: 0.2 },
  mist: { count: 160, size: 0.6, color: 0xdfe4e1, opacity: 0.06, velocity: [0.18, 0, 0.06], box: [44, 1.2, 34], sway: 0.1 },
};

export class WeatherVolume {
  readonly object: THREE.Object3D;
  private readonly base: Float32Array;
  private readonly spec: Spec;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.PointsMaterial;

  constructor(kind: Kind, low: boolean, seed: number) {
    this.spec = SPECS[kind];
    const count = low ? Math.floor(this.spec.count / 2) : this.spec.count;
    const rng = createSeededRandom(seed);
    const [bx, by, bz] = this.spec.box;
    this.base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) this.base.set([(rng() - 0.5) * bx, rng() * by, (rng() - 0.5) * bz], i * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.base.slice(), 3));
    this.material = new THREE.PointsMaterial({ color: this.spec.color, size: this.spec.size, transparent: true, opacity: Math.min(0.3, this.spec.opacity), depthWrite: false, fog: true });
    // Round and soft: a bare point is a square, and the big ones showed it.
    this.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5));\n#include <opaque_fragment>');
    };
    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    points.renderOrder = 2;
    this.object = points;
  }

  /** Places every particle for this moment: drifted by the wind, wrapped inside a box that follows the camera over the ground. */
  update(time: number, camera: THREE.Camera): void {
    const p = this.geometry.attributes.position as THREE.BufferAttribute;
    const [vx, vy, vz] = this.spec.velocity, [bx, by, bz] = this.spec.box, sway = this.spec.sway;
    const cx = camera.position.x, cz = camera.position.z * 0.5;
    const wrap = (v: number, size: number) => ((v % size) + size) % size - size / 2;
    for (let i = 0; i < p.count; i++) {
      const x0 = this.base[i * 3], y0 = this.base[i * 3 + 1], z0 = this.base[i * 3 + 2];
      // Each particle's sway phase comes from where it started, so it never jumps when the box moves.
      const phase = x0 * 1.7 + z0 * 0.9;
      const x = cx + wrap(x0 + vx * time + Math.sin(time * 0.8 + phase) * sway - cx, bx);
      const y = ((y0 + vy * time) % by + by) % by;
      const z = cz + wrap(z0 + vz * time + Math.cos(time * 0.6 + phase) * sway - cz, bz);
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  }

  dispose(): void { this.geometry.dispose(); this.material.dispose(); }
}
