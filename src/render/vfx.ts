import { BLOW } from '../sim/blows.ts';
import * as THREE from 'three';
import { ENEMIES, TOWERS } from '../sim/config.ts';
import { muzzleHeight, muzzleReach, type Projectile, type Ray, type SimEvent, type Tower, type Zone } from '../sim/sim.ts';
import { createOrdnance, Rounds, type Ordnance } from './ballistics.ts';

const TAU = Math.PI * 2;

/**
 * GPU-simulated particle ring buffer. CPU only writes spawn data.
 * Soft ground contact is analytic (the deck is flat at y=0), so no depth pre-pass is needed.
 */
class Particles {
  readonly mesh: THREE.Mesh;
  private readonly start: THREE.InstancedBufferAttribute;
  private readonly velocity: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private cursor = 0;
  private dirtyFrom = -1;
  private dirtyCount = 0;
  private readonly uniforms = { uTime: { value: 0 } };

  constructor(private readonly capacity: number, additive: boolean) {
    const geometry = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('uv', quad.attributes.uv);
    const attr = (size: number, name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    this.start = attr(4, 'aStart'); // xyz, birth
    this.velocity = attr(4, 'aVelocity'); // xyz, life
    this.color = attr(4, 'aColor'); // rgb, gravity
    this.shape = attr(4, 'aShape'); // size0, size1, stretch, drag
    geometry.instanceCount = capacity;
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      // Fire and smoke are one program: a second one would be compiled for a few lines.
      uniforms: { ...this.uniforms, uSmoke: { value: !additive } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute vec4 aStart; attribute vec4 aVelocity; attribute vec4 aColor; attribute vec4 aShape;
        varying vec2 vUv; varying vec3 vColor; varying float vLife; varying float vHeight; varying float vSeed;
        void main() {
          float age = uTime - aStart.w;
          float life = age / max(aVelocity.w, 0.001);
          if (age < 0.0 || life >= 1.0 || aVelocity.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = max(aShape.w, 0.001);
          float travel = (1.0 - exp(-drag * age)) / drag;
          vec3 p = aStart.xyz + aVelocity.xyz * travel;
          p.y -= 0.5 * aColor.w * age * age;
          if (aColor.w > 0.0) p.y = max(p.y, 0.05);
          vec3 vel = aVelocity.xyz * exp(-drag * age); vel.y -= aColor.w * age;
          float size = mix(aShape.x, aShape.y, 1.0 - (1.0 - life) * (1.0 - life));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vec2 corner = position.xy * size;
          if (aShape.z > 0.0) {
            vec3 viewVel = mat3(viewMatrix) * vel;
            vec2 dir = normalize(viewVel.xy + vec2(1e-5));
            float len = 1.0 + length(viewVel.xy) * aShape.z;
            corner = dir * position.x * size * len + vec2(-dir.y, dir.x) * position.y * size * 0.35;
          } else {
            float spin = aStart.w * 13.0 + age * 0.7;
            corner = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * corner;
          }
          mv.xy += corner;
          vUv = uv * 2.0 - 1.0; vColor = aColor.rgb; vLife = life; vSeed = fract(aStart.w * 7.31);
          vHeight = p.y + (viewMatrix[1].x * corner.x + viewMatrix[1].y * corner.y);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform bool uSmoke; varying vec2 vUv; varying vec3 vColor; varying float vLife; varying float vHeight; varying float vSeed;
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float ground = smoothstep(-0.02, 0.16, vHeight);
          if (uSmoke) {
          float lobes = 0.74 + 0.26 * sin(atan(vUv.y, vUv.x + 1e-5) * 5.0 + vSeed * 20.0 + r * 4.0);
          float alpha = (1.0 - smoothstep(0.25, lobes, r)) * smoothstep(0.0, 0.18, vLife) * (1.0 - vLife) * 0.62;
          gl_FragColor = vec4(vColor, alpha * ground);
          } else {
          float core = pow(max(0.0001, 1.0 - r), 2.2);
          float fade = (1.0 - vLife) * (1.0 - vLife);
          gl_FragColor = vec4(vColor * (core * fade + pow(max(0.0001, 1.0 - r), 7.0) * fade) * ground, 1.0);
          }
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 12 : 11;
    this.velocity.array.fill(0);
  }

  emit(time: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number,
    color: THREE.Color, intensity: number, size0: number, size1: number, gravity = 0, stretch = 0, drag = 1.5): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.start.setXYZW(i, x, y, z, time);
    this.velocity.setXYZW(i, vx, vy, vz, life);
    this.color.setXYZW(i, color.r * intensity, color.g * intensity, color.b * intensity, gravity);
    this.shape.setXYZW(i, size0, size1, stretch, drag);
    if (this.dirtyFrom < 0) this.dirtyFrom = i;
    this.dirtyCount++;
  }

  update(time: number): void {
    this.uniforms.uTime.value = time;
    if (this.dirtyFrom < 0) return;
    const wraps = this.dirtyFrom + this.dirtyCount > this.capacity;
    for (const a of [this.start, this.velocity, this.color, this.shape]) {
      a.clearUpdateRanges();
      if (!wraps) a.addUpdateRange(this.dirtyFrom * 4, this.dirtyCount * 4);
      a.needsUpdate = true;
    }
    this.dirtyFrom = -1;
    this.dirtyCount = 0;
  }

  clear(): void {
    this.velocity.array.fill(0);
    this.velocity.clearUpdateRanges();
    this.velocity.needsUpdate = true;
  }
}

type DecalStyle = 'wave' | 'frost' | 'scorch' | 'reticle';
const STYLE_INDEX: Record<DecalStyle, number> = { wave: 0, frost: 1, scorch: 2, reticle: 3 };

interface Decal { mesh: THREE.Mesh; material: THREE.ShaderMaterial; age: number; life: number; from: number; to: number }

/** Flat ground effects: shockwaves, frost, scorch marks and strike reticles. */
class Decals {
  readonly group = new THREE.Group();
  private readonly pool: Decal[] = [];
  private readonly geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color() }, uT: { value: 0 }, uStyle: { value: 0 }, uSeed: { value: i * 1.7 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uT; uniform int uStyle; uniform float uSeed; varying vec2 vUv;
          float band(float x, float c, float w) { return 1.0 - smoothstep(0.0, w, abs(x - c)); }
          void main() {
            float r = length(vUv); if (r > 1.0) discard;
            float a = atan(vUv.y, vUv.x + 1e-5);
            float fade = 1.0 - uT;
            float v = 0.0;
            if (uStyle == 0) {
              v = (band(r, 0.9, 0.09) + smoothstep(0.35, 0.9, r) * (1.0 - smoothstep(0.9, 0.93, r)) * 0.3) * fade * fade;
            } else if (uStyle == 1) {
              float spoke = band(abs(fract(a * 0.95493 + 0.5) - 0.5) * r, 0.0, 0.016);
              float barbs = band(fract(r * 4.0 - abs(fract(a * 0.95493 + 0.5) - 0.5) * r * 6.0), 0.5, 0.09) * step(abs(fract(a * 0.95493 + 0.5) - 0.5) * r, 0.09);
              v = (spoke + barbs * 0.65) * step(r, 0.25 + uT * 1.5) * fade;
              v += band(r, 0.96, 0.035) * fade;
            } else if (uStyle == 2) {
              float rough = 0.72 + 0.14 * sin(a * 7.0 + uSeed) + 0.1 * sin(a * 13.0 - uSeed);
              float cracks = band(sin(a * 9.0 + sin(r * 9.0 + uSeed) * 1.4), 0.0, 0.16) * (1.0 - smoothstep(0.2, rough, r));
              v = (cracks * 1.2 + (1.0 - smoothstep(0.0, rough * 0.7, r)) * 0.35) * fade * fade;
            } else {
              float spin = a + uT * 4.0;
              v = band(r, 0.95, 0.025) + band(r, mix(1.0, 0.08, uT), 0.03);
              v += step(0.55, sin(spin * 8.0)) * band(r, 0.78, 0.03);
              v += step(r, 0.95) * step(0.5, r) * band(abs(sin(a * 2.0)) * r, 0.0, 0.025);
              v *= 0.55 + uT * 0.9;
              v += (1.0 - r) * uT * 0.35;
            }
            gl_FragColor = vec4(uColor * v, 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 10;
      this.group.add(mesh);
      this.pool.push({ mesh, material, age: 0, life: 0, from: 0, to: 0 });
    }
  }

  add(style: DecalStyle, x: number, z: number, from: number, to: number, life: number, color: THREE.Color, intensity: number, y = 0.06): void {
    let slot = this.pool.find((d) => !d.mesh.visible);
    if (!slot) slot = this.pool.reduce((a, b) => (a.life - a.age < b.life - b.age ? a : b));
    slot.age = 0; slot.life = life; slot.from = from; slot.to = to;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y + (STYLE_INDEX[style] * 0.002), z);
    slot.mesh.scale.setScalar(from);
    slot.material.uniforms.uColor.value.copy(color).multiplyScalar(intensity);
    slot.material.uniforms.uStyle.value = STYLE_INDEX[style];
    slot.material.uniforms.uT.value = 0;
  }

  update(dt: number): void {
    for (const d of this.pool) {
      if (!d.mesh.visible) continue;
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) { d.mesh.visible = false; continue; }
      const eased = 1 - (1 - t) ** 3;
      d.mesh.scale.setScalar(d.from + (d.to - d.from) * eased);
      d.material.uniforms.uT.value = t;
    }
  }

  clear(): void { for (const d of this.pool) d.mesh.visible = false; }

  dispose(): void { this.geometry.dispose(); for (const d of this.pool) d.material.dispose(); }
}

/** Green gore left on the deck: one instanced draw, aged on the GPU, oldest recycled first. */
class Splats {
  readonly mesh: THREE.InstancedMesh;
  private readonly data: THREE.InstancedBufferAttribute;
  private readonly uniforms = { uTime: { value: 0 } };
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private next = 0;

  constructor(private readonly capacity: number) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3); // born, life, seed
    this.data.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aSplat', this.data);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aSplat; uniform float uTime; varying vec2 vUv; varying vec2 vSplat;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vSplat = vec2((uTime - aSplat.x) / aSplat.y, aSplat.z);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec2 vSplat;
        void main() {
          float t = vSplat.x; float seed = vSplat.y;
          float r = length(vUv);
          if (t >= 1.0 || r > 1.0) discard;
          float a = atan(vUv.y, vUv.x + 1e-5);
          float edge = 0.43 + 0.13 * sin(a * 3.0 + seed * 7.0) + 0.09 * sin(a * 7.0 - seed * 3.0) + 0.06 * sin(a * 13.0 + seed);
          float pool = 1.0 - smoothstep(edge - 0.05, edge + 0.02, r);
          vec2 grid = vUv * 5.0 + seed * 17.0;
          float h = fract(sin(dot(floor(grid), vec2(12.9898, 78.233))) * 43758.5453);
          float drop = step(0.68, h) * (1.0 - smoothstep(0.1 + h * 0.15, 0.17 + h * 0.16, length(fract(grid) - 0.5))) * (1.0 - smoothstep(0.65, 0.98, r));
          float mask = max(pool, drop);
          if (mask < 0.02) discard;
          float depth = clamp(pool * (1.0 - r / max(edge, 0.1)) + drop * 0.35, 0.0, 1.0);
          vec3 color = mix(vec3(0.018, 0.06, 0.003), vec3(0.09, 0.235, 0.012), depth);
          color += vec3(0.13, 0.27, 0.04) * smoothstep(0.72, 1.0, sin(vUv.x * 9.0 + seed * 5.0) * sin(vUv.y * 8.0 - seed * 2.0)) * pool;
          gl_FragColor = vec4(color, mask * (1.0 - smoothstep(0.55, 1.0, t)) * 0.9);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = 'goo';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  add(x: number, z: number, size: number, life: number, time: number, turn: number): void {
    const i = this.next++ % this.capacity;
    // Staggered heights stop overlapping splats from flickering.
    this.m.compose(this.p.set(x, 0.05 + (i % 8) * 0.0007, z), this.q.setFromAxisAngle(this.up, turn), this.s.setScalar(size));
    this.mesh.setMatrixAt(i, this.m);
    this.data.setXYZ(i, time, life, turn);
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.data.needsUpdate = true;
  }

  update(time: number): void { this.uniforms.uTime.value = time; }

  clear(): void {
    this.next = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

interface Flash { light: THREE.PointLight; age: number; life: number; peak: number }

export interface Feedback {
  shake(amount: number): void;
  shockwave(position: THREE.Vector3, strength: number): void;
  flash(color: THREE.Color, amount: number): void;
  hitStop(seconds: number): void;
}

const color = (hex: number) => new THREE.Color(hex);

export class Vfx {
  readonly group = new THREE.Group();
  private readonly sparks: Particles;
  private readonly smoke: Particles;
  private readonly decals = new Decals(28);
  private readonly splats: Splats;
  private readonly flashes: Flash[] = [];
  private readonly rounds = new Rounds();
  private readonly ordnance: Ordnance;
  private time = 0;
  private emitClock = 0;
  reducedMotion = false;

  private readonly colors = {
    pulse: color(TOWERS.pulse.color), cryo: color(TOWERS.cryo.color), arc: color(TOWERS.arc.color),
    nova: color(TOWERS.nova.color), rail: color(TOWERS.rail.color), flak: color(TOWERS.flak.color), polymer: color(TOWERS.polymer.color), disc: color(TOWERS.disc.color), extractor: color(TOWERS.extractor.color), optical: color(TOWERS.optical.color), vulcan: color(TOWERS.vulcan.color), incin: color(TOWERS.incin.color), mortar: color(TOWERS.mortar.color), tesla: color(TOWERS.tesla.color), drone: color(TOWERS.drone.color), radar: color(TOWERS.radar.color), overclock: color(TOWERS.overclock.color), plasma: color(TOWERS.plasma.color), mines: color(TOWERS.mines.color), engineer: color(TOWERS.engineer.color), gunship: color(TOWERS.gunship.color),
    muzzle: color(0xffb45a), spark: color(0xffd49a),
    enemy: color(0xff2f7d), hot: color(0xff8a2a), shield: color(0x7a8cff), white: color(0xffffff),
    goo: color(0x6dff1f), smoke: color(0x4a3426), frost: color(0xcfefff), strike: color(0xff9a3c), gold: color(0xffd27a), danger: color(0xff2038), sell: color(0x7dffb0),
  };
  private readonly v = new THREE.Vector3();

  constructor(private readonly rng: () => number, private readonly feedback: Feedback, private readonly lowQuality: boolean) {
    this.sparks = new Particles(lowQuality ? 1400 : 3600, true);
    this.smoke = new Particles(lowQuality ? 180 : 500, false);
    this.splats = new Splats(lowQuality ? 64 : 200);
    this.ordnance = createOrdnance(lowQuality);
    this.group.add(this.splats.mesh, this.smoke.mesh, this.sparks.mesh, this.decals.group, this.rounds.group,
      ...Object.values(this.ordnance).map((pool) => pool.mesh));
    for (let i = 0; i < (lowQuality ? 0 : 2); i++) {
      const light = new THREE.PointLight(0xffffff, 0, 6, 1.6);
      this.group.add(light);
      this.flashes.push({ light, age: 1, life: 1, peak: 0 });
    }
  }

  private rand(a: number, b: number): number { return a + this.rng() * (b - a); }

  private light(x: number, y: number, z: number, tint: THREE.Color, peak: number, life: number): void {
    if (this.lowQuality) return;
    let slot = this.flashes[0];
    for (const f of this.flashes) if (f.life - f.age < slot.life - slot.age) slot = f;
    if (slot.life - slot.age > 0 && slot.peak > peak * 1.5) return;
    slot.light.position.set(x, y, z);
    slot.light.color.copy(tint);
    slot.age = 0; slot.life = life; slot.peak = peak;
  }

  private burst(x: number, y: number, z: number, tint: THREE.Color, count: number, speed: number, life: number, size: number, intensity = 2.4, gravity = 5, stretch = 0.35): void {
    const n = Math.ceil(count * (this.lowQuality ? 0.55 : 1) * (this.reducedMotion ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      const a = this.rng() * TAU, up = this.rand(-0.2, 1), v = this.rand(0.35, 1) * speed, h = Math.sqrt(Math.max(0, 1 - up * up));
      this.sparks.emit(this.time, x, y, z, Math.cos(a) * h * v, up * v, Math.sin(a) * h * v, life * this.rand(0.6, 1.25), tint, intensity, size, size * 0.3, gravity, stretch, 2.2);
    }
  }

  private flare(x: number, y: number, z: number, tint: THREE.Color, size: number, life: number, intensity = 2): void {
    this.sparks.emit(this.time, x, y, z, 0, 0, 0, life, tint, intensity, size * 0.5, size, 0, 0, 1);
  }

  private puff(x: number, y: number, z: number, count: number, spread: number, size: number, life: number): void {
    const n = Math.ceil(count * (this.lowQuality ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      this.smoke.emit(this.time, x + this.rand(-spread, spread) * 0.4, y + this.rand(0, spread * 0.4), z + this.rand(-spread, spread) * 0.4,
        this.rand(-spread, spread), this.rand(0.2, 0.8), this.rand(-spread, spread), life * this.rand(0.7, 1.2), this.colors.smoke, 1, size * 0.4, size * this.rand(1, 1.6), 0, 0, 2);
    }
  }

  private muzzle(tower: Tower): [number, number, number] {
    const reach = muzzleReach(tower.kind);
    return [tower.x + Math.sin(tower.yaw) * reach, muzzleHeight(tower.kind), tower.z + Math.cos(tower.yaw) * reach];
  }

  /** Flash, forward spray and smoke at the end of a barrel. */
  private muzzleBlast(x: number, y: number, z: number, yaw: number, power: number): void {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    this.flare(x, y, z, this.colors.muzzle, 0.42 + power * 0.6, 0.075, 2.8);
    const n = Math.ceil((5 + power * 11) * (this.lowQuality ? 0.55 : 1) * (this.reducedMotion ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      const spread = this.rand(-0.35, 0.35), v = this.rand(1.6, 4.5) * (0.6 + power * 0.6);
      this.sparks.emit(this.time, x, y, z, (fx - fz * spread) * v, this.rand(-0.3, 0.6), (fz + fx * spread) * v, this.rand(0.07, 0.17), this.colors.spark, 2, 0.045 + power * 0.025, 0.01, 2, 0.4, 4);
    }
    if (power > 0.3) this.puff(x + fx * 0.15, y - 0.05, z + fz * 0.15, Math.ceil(power * 5), power * 0.5, 0.2 + power * 0.35, 0.7);
  }

  /** The Flak's ring: a streak of hot metal along every ray, a flash at the hub and a low puff of smoke. */
  private flakBurst(tower: Tower, rays: readonly Ray[]): void {
    const y = muzzleHeight(tower.kind);
    const life = 0.11;
    this.flare(tower.x, y, tower.z, this.colors.muzzle, 0.55, 0.06, 2.2);
    const step = this.lowQuality ? 2 : 1;
    for (let i = 0; i < rays.length; i += step) {
      const dx = rays[i].x - tower.x, dz = rays[i].z - tower.z, length = Math.hypot(dx, dz) || 1;
      const start = Math.min(0.25, length * 0.4);
      const speed = (length - start) / life;
      this.sparks.emit(this.time, tower.x + (dx / length) * start, y, tower.z + (dz / length) * start,
        (dx / length) * speed, 0, (dz / length) * speed, life, this.colors.spark, 2.6, 0.07, 0.025, 0, 1.1, 0.1);
    }
    this.puff(tower.x, y - 0.1, tower.z, 3, 0.35, 0.3, 0.5);
    this.light(tower.x, y + 0.3, tower.z, this.colors.muzzle, 4, 0.1);
  }

  /**
   * The Optical's tracer: a thin streak of hot metal from the muzzle to the bug, there and gone in a few frames (the hit itself was instant). A critical
   * round is a longer, hotter streak with a flash at the muzzle and one casing; the plain ones leave no brass, there are five of them a second.
   */
  private tracer(tower: Tower, tx: number, ty: number, tz: number, crit: boolean): void {
    const [x, y, z] = this.muzzle(tower);
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dy, dz) || 1;
    const life = crit ? 0.1 : 0.065;
    const speed = length / life;
    this.sparks.emit(this.time, x, y, z, (dx / length) * speed, (dy / length) * speed, (dz / length) * speed, life,
      crit ? this.colors.muzzle : this.colors.optical, crit ? 3.2 : 2.4, crit ? 0.09 : 0.055, 0.02, 0, crit ? 1.8 : 1.2, 0.1);
    this.flare(x, y, z, crit ? this.colors.muzzle : this.colors.optical, crit ? 0.4 : 0.16, 0.05, 2.4);
    if (crit) { this.eject(tower, 1); this.light(x, y + 0.3, z, this.colors.muzzle, 4, 0.08); }
  }

  /** Flame ticks drawn so far: the soot rides on every other tick of a jet that ticks five times a second. */
  private flameTicks = 0;

  /**
   * The Incinerator's jet, drawn on each tick: a fan of burning fuel thrown from the nozzle along the cone toward the bug it aims at, hot yellow near the
   * nozzle and orange as it slows, a flicker of light at the nozzle and dark soot rising where the flame ends (every other tick). Burning fuel, not a glow.
   */
  private flame(tower: Tower, tx: number, ty: number, tz: number): void {
    const [x, y, z] = this.muzzle(tower);
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dz) || 1;
    const base = Math.atan2(dz, dx);
    const n = Math.ceil(15 * (this.lowQuality ? 0.5 : 1) * (this.reducedMotion ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const a = base + this.rand(-0.38, 0.38);
      const reach = length * this.rand(0.75, 1.15);
      const life = this.rand(0.22, 0.34);
      const speed = reach / life * 1.6;
      const hot = i % 3 === 0;
      this.sparks.emit(this.time, x, y, z, Math.cos(a) * speed, (dy / length) * speed * 0.5 + this.rand(0, 0.6), Math.sin(a) * speed, life,
        hot ? this.colors.muzzle : this.colors.incin, hot ? 3 : 2.1, 0.1, 0.42, -0.9, 0.3, 3.2);
    }
    if (++this.flameTicks % 2 === 0) this.puff(x + dx * 0.9, y + 0.15, z + dz * 0.9, 2, 0.4, 0.35, 0.8);
    this.light(x + dx * 0.5, y + 0.5, z + dz * 0.5, this.colors.incin, 11, 0.24);
  }

  /** Rounds drawn by the Vulcan so far: its stream is up to 16 a second a gun, so the flash, the brass and the light ride on every few rounds, not on each. */
  private vulcanRounds = 0;

  /**
   * The Vulcan's stream: every round a short brass-yellow streak from the muzzle to where it went (the bug it struck, or on past the bug it missed),
   * a small flash every second round, a casing every third and a flicker of light every fourth, so a stream of guns stays inside the spark budget.
   */
  private stream(tower: Tower, tx: number, ty: number, tz: number): void {
    const [x, y, z] = this.muzzle(tower);
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dy, dz) || 1;
    const life = 0.06;
    const speed = length / life;
    const n = ++this.vulcanRounds;
    this.sparks.emit(this.time, x, y, z, (dx / length) * speed, (dy / length) * speed, (dz / length) * speed, life, this.colors.vulcan, 2.2, 0.05, 0.02, 0, 1.1, 0.1);
    if (n % 2 === 0) this.muzzleBlast(x, y, z, tower.yaw, 0.14);
    if (n % 3 === 0) this.eject(tower, 1);
    if (n % 4 === 0) this.light(x, y + 0.3, z, this.colors.muzzle, 3, 0.06);
  }

  private plasmaSlugs = 0;

  /**
   * The Plasma's stream, one call per slug: a short white-hot slug from the coil to the bug, a spit of molten sparks where it lands, a small flash at the
   * coil every other slug and a flicker of light every fourth. Solid slugs, not a glow beam.
   */
  private slugs(tower: Tower, tx: number, ty: number, tz: number): void {
    const [x, y, z] = this.muzzle(tower);
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dy, dz) || 1;
    const life = 0.09;
    const speed = length / life;
    const n = ++this.plasmaSlugs;
    this.sparks.emit(this.time, x, y, z, (dx / length) * speed, (dy / length) * speed, (dz / length) * speed, life, this.colors.plasma, 2.8, 0.07, 0.02, 0, 1.4, 0.1);
    this.burst(tx, ty, tz, this.colors.muzzle, this.lowQuality ? 1 : 3, 1.4, 0.12, 0.04, 1.6, 2, 0.15);
    if (n % 2 === 0) this.muzzleBlast(x, y, z, tower.yaw, 0.12);
    if (n % 4 === 0) this.light(x, y + 0.3, z, this.colors.muzzle, 3, 0.06);
  }

  /** Gun rounds drawn from the Drones' planes so far: the flash and the light ride on every few rounds. */
  private strafeRounds = 0;

  /** A Drone's gun, fired from the plane: a short brass streak down to the bug every round, a small flash under the nose every third, a flicker every sixth. */
  private strafe(from: { x: number; y: number; z: number }, tx: number, ty: number, tz: number): void {
    const { x, y, z } = from;
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dy, dz) || 1;
    const life = 0.07;
    const speed = length / life;
    const n = ++this.strafeRounds;
    this.sparks.emit(this.time, x, y - 0.05, z, (dx / length) * speed, (dy / length) * speed, (dz / length) * speed, life, this.colors.vulcan, 2.2, 0.05, 0.02, 0, 1.1, 0.1);
    if (n % 3 === 0) this.burst(x, y - 0.08, z, this.colors.muzzle, 3, 1.2, 0.08, 0.05, 1.4, 2, 0.1);
    if (n % 6 === 0) this.light(x, y, z, this.colors.muzzle, 2.5, 0.06);
  }

  /**
   * The Tesla's shot, drawn in three parts for a discharge that was instant: a dart (a short hot streak) from the muzzle to the first bug, a flash at the muzzle,
   * and a jagged wire of sparks on every leg of the chain, thinner and dimmer the further it runs (see `wire`). The legs come with the `chain` event.
   */
  private dart(tower: Tower, tx: number, ty: number, tz: number): void {
    const [x, y, z] = this.muzzle(tower);
    const dx = tx - x, dz = tz - z, dy = ty - y, length = Math.hypot(dx, dy, dz) || 1;
    const life = 0.07, speed = length / life;
    this.sparks.emit(this.time, x, y, z, (dx / length) * speed, (dy / length) * speed, (dz / length) * speed, life, this.colors.white, 3, 0.11, 0.04, 0, 1.6, 0.1);
    this.flare(x, y, z, this.colors.tesla, 0.3, 0.06, 2.4);
    this.light(x, y + 0.2, z, this.colors.tesla, 4, 0.1);
  }

  /** One leg of the wire: sparks strung along the line with a sideways jitter, white-hot every third one, the rest the Tesla's own verdigris. */
  private wire(ax: number, ay: number, az: number, bx: number, by: number, bz: number, power: number): void {
    const dx = bx - ax, dy = by - ay, dz = bz - az, length = Math.hypot(dx, dy, dz) || 1;
    const steps = Math.max(2, Math.min(14, Math.ceil((length / 0.14) * (this.lowQuality ? 0.5 : 1))));
    const sx = -dz / length, sz = dx / length;
    for (let i = 1; i < steps; i++) {
      const k = i / steps, off = this.rand(-0.09, 0.09) * Math.min(1, length);
      this.sparks.emit(this.time, ax + dx * k + sx * off, ay + dy * k + this.rand(-0.05, 0.05), az + dz * k + sz * off, 0, 0, 0,
        this.rand(0.14, 0.22), i % 2 === 0 ? this.colors.white : this.colors.tesla, 1.4 + 2 * power, 0.12 + 0.03 * power, 0.03, 0, 0, 1);
    }
  }

  /** Brass thrown out of the breech, to the right of the barrels. */
  private eject(tower: Tower, count: number): void {
    const sx = Math.cos(tower.yaw), sz = -Math.sin(tower.yaw);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const out = this.rand(0.5, 1.2) * side;
      this.ordnance.casings.throw(tower.x + sx * 0.2 * side, muzzleHeight(tower.kind), tower.z + sz * 0.2 * side,
        sx * out + this.rand(-0.2, 0.2), this.rand(0.8, 1.8), sz * out + this.rand(-0.2, 0.2), 1, this.rand(2, 2.8), this.rng() * TAU);
    }
  }

  private rubble(x: number, z: number, count: number, speed: number, size: number): void {
    const n = Math.ceil(count * (this.lowQuality ? 0.5 : 1) * (this.reducedMotion ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      const a = this.rng() * TAU, v = this.rand(0.3, 1) * speed;
      this.ordnance.debris.throw(x, 0.12, z, Math.cos(a) * v, this.rand(1.5, 4.2), Math.sin(a) * v, size * this.rand(0.6, 1.4), this.rand(0.9, 1.7), a);
    }
  }

  handle(event: SimEvent): void {
    const C = this.colors;
    switch (event.type) {
      case 'shoot': {
        const t = event.tower;
        if (t.kind === 'pulse') {
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 0.12 + t.level * 0.05);
          this.eject(t, t.level === 0 ? 1 : 2);
        } else if (t.kind === 'arc') {
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 0.35);
          this.eject(t, 1);
        } else if (t.kind === 'nova') {
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 0.85);
          this.eject(t, 1);
          this.light(x, 1, z, C.muzzle, 5, 0.14);
        } else if (t.kind === 'mortar') {
          // A cough out of the tube: flash, a column of smoke and a ring on the pad; the bomb itself climbs and falls on the round meshes.
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 1.0);
          this.puff(x, y + 0.1, z, 6, 0.5, 0.4, 1.1);
          this.light(x, 1, z, C.muzzle, 5, 0.14);
          this.decals.add('wave', t.x, t.z, 0.2, 0.9, 0.3, C.mortar, 0.5, 0.2);
        } else if (t.kind === 'tesla') {
          this.dart(t, event.tx, event.ty, event.tz);
        } else if (t.kind === 'incin') {
          this.flame(t, event.tx, event.ty, event.tz);
        } else if (t.kind === 'vulcan') {
          this.stream(t, event.tx, event.ty, event.tz);
        } else if (t.kind === 'engineer') {
          // The carbine from the engineer's muzzle, or a mini's burst from where it stands: a short brass streak either way.
          if (event.from) this.strafe(event.from, event.tx, event.ty, event.tz);
          else { const [x, y, z] = this.muzzle(t); this.strafe({ x, y, z }, event.tx, event.ty, event.tz); }
        } else if (t.kind === 'plasma') {
          this.slugs(t, event.tx, event.ty, event.tz);
        } else if (t.kind === 'gunship' && event.from) {
          this.strafe(event.from, event.tx, event.ty, event.tz);
        } else if (t.kind === 'drone' && event.from) {
          this.strafe(event.from, event.tx, event.ty, event.tz);
        } else if (t.kind === 'optical') {
          this.tracer(t, event.tx, event.ty, event.tz, !!event.crit);
        } else if (t.kind === 'flak' && event.rays) {
          this.flakBurst(t, event.rays);
        } else if (t.kind === 'disc') {
          // The blade leaves the slot with a snap: a thin flash and a few sparks along the barrel, and a ring on the pad.
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 0.22);
          this.decals.add('wave', t.x, t.z, 0.2, 0.7, 0.25, C.disc, 0.45, 0.2);
        } else if (t.kind === 'overclock') {
          // A flask flung off the arm: a soft thump of vapour at the mouth, no flash.
          const [x, y, z] = this.muzzle(t);
          this.puff(x, y, z, 2, 0.16, 0.18, 0.4);
        } else if (t.kind === 'polymer') {
          // A thick lob out of a wide mouth: a green gout and a low puff, no flash, no brass.
          const [x, y, z] = this.muzzle(t);
          this.burst(x, y, z, C.polymer, 5, 1.6, 0.3, 0.06, 1.6, 6, 0.2);
          this.puff(x, y - 0.05, z, 2, 0.2, 0.22, 0.5);
        } else if (t.kind === 'rail') {
          const [x, y, z] = this.muzzle(t);
          this.muzzleBlast(x, y, z, t.yaw, 1.2 + t.level * 0.15);
          this.eject(t, 1);
          this.decals.add('wave', t.x, t.z, 0.2, 1.0, 0.3, C.muzzle, 0.7, 0.24);
          this.light(x, y + 0.3, z, C.muzzle, 9, 0.16);
          this.feedback.shake(0.05 + t.level * 0.02);
        }
        break;
      }
      case 'rifle': {
        this.muzzleBlast(event.x, event.y, event.z, event.yaw, 0.04);
        const sx = Math.cos(event.yaw), sz = -Math.sin(event.yaw);
        this.ordnance.casings.throw(event.x - Math.sin(event.yaw) * 0.1, event.y, event.z - Math.cos(event.yaw) * 0.1,
          sx * this.rand(0.4, 0.9), this.rand(0.6, 1.4), sz * this.rand(0.4, 0.9), 0.6, this.rand(1.4, 2), this.rng() * TAU);
        break;
      }
      case 'soldier': {
        const { x, z, op } = event;
        if (op === 'hire' || op === 'return') {
          this.decals.add('wave', x, z, 0.15, 0.7, 0.5, C.gold, 0.9);
          this.burst(x, 0.4, z, C.gold, 10, 1.6, 0.45, 0.05);
        } else {
          this.puff(x, 0.2, z, 5, 0.35, 0.35, 0.8);
          this.burst(x, 0.35, z, op === 'down' ? C.danger : C.spark, 12, 2.2, 0.4, 0.05);
        }
        break;
      }
      case 'chain': {
        // The wire runs from the muzzle through every bug struck; an EMP adds a ring on the ground around the first one, a spray of sparks and a short flash.
        const [mx, my, mz] = this.muzzle(event.tower);
        let px = mx, py = my, pz = mz;
        event.points.forEach((p, i) => {
          this.wire(px, py, pz, p.x, p.y, p.z, 0.8 ** i);
          px = p.x; py = p.y; pz = p.z;
        });
        if (event.emp && event.points.length > 0) {
          const first = event.points[0];
          this.decals.add('wave', first.x, first.z, 0.2, event.radius * 1.15, 0.45, C.tesla, 0.9, 0.2);
          this.burst(first.x, 0.3, first.z, C.tesla, 14, 3.2, 0.4, 0.06, 2.2, 6, 0.4);
          this.light(first.x, 0.8, first.z, C.tesla, 8, 0.2);
        }
        break;
      }
      case 'cryo': {
        const t = event.tower;
        this.decals.add('frost', t.x, t.z, event.radius * 0.35, event.radius, 0.6, C.cryo, 0.22);
        const n = this.lowQuality ? 14 : 30;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + this.rng() * 0.3, v = event.radius * this.rand(2.2, 3.4);
          this.ordnance.shards.throw(t.x + Math.cos(a) * 0.3, this.rand(0.45, 0.65), t.z + Math.sin(a) * 0.3,
            Math.cos(a) * v, this.rand(0.1, 0.9), Math.sin(a) * v, this.rand(0.7, 1.25), this.rand(0.45, 0.7), a);
          // Low freezing mist behind the shards.
          if (i % 2 === 0) this.smoke.emit(this.time, t.x, 0.2, t.z, Math.cos(a) * v * 0.55, 0.15, Math.sin(a) * v * 0.55, 0.5, C.frost, 0.35, 0.12, 0.42, 0, 0, 2.4);
        }
        break;
      }
      case 'hit': {
        const tint = event.shield ? C.shield : C.spark;
        const heavy = event.kind === 'rail';
        // A flak burst lands up to sixteen shards at once: each gets a flash and a pinch of sparks, no gore of its own.
        const shard = event.kind === 'flak';
        if (event.kind === 'polymer') {
          // A glob bursting on a bug: acid green droplets, a ring on the ground and a puddle that stays a while.
          this.flare(event.x, event.y, event.z, C.polymer, 0.4, 0.1, 1.5);
          this.burst(event.x, event.y, event.z, C.polymer, 9, 1.9, 0.5, 0.055, 1.6, 7, 0.25);
          this.decals.add('wave', event.x, event.z, 0.1, 0.5, 0.35, C.polymer, 0.6);
          this.decals.add('scorch', event.x, event.z, 0.25, 0.32, 2.4, C.polymer, 0.35, 0.05);
          break;
        }
        // A critical round from the Optical lands harder than its plain ones: a bigger flash and a spray of sparks.
        if (event.crit) {
          this.flare(event.x, event.y, event.z, C.muzzle, 0.42, 0.1, 2.4);
          this.burst(event.x, event.y, event.z, C.muzzle, 7, 3.2, 0.26, 0.05, 2.2, 7, 0.5);
        }
        this.flare(event.x, event.y, event.z, tint, heavy ? 0.6 : shard ? 0.18 : 0.26, heavy ? 0.12 : 0.07, 1.8);
        this.burst(event.x, event.y, event.z, tint, heavy ? 10 : shard ? 2 : 4, heavy ? 4.2 : 2.6, heavy ? 0.32 : 0.2, heavy ? 0.065 : 0.045, 2, 7, 0.5);
        // A round that gets through throws gore; a heavy one also knocks chips loose.
        if (!event.shield && !shard) this.burst(event.x, event.y, event.z, C.goo, heavy ? 9 : 2, heavy ? 3 : 1.6, 0.34, heavy ? 0.07 : 0.045, 1.1, 8, 0.25);
        if (heavy) this.rubble(event.x, event.z, 4, 2.2, 0.6);
        break;
      }
      case 'blast': {
        const { x, z, radius } = event;
        if (event.acid) {
          // An acid flask bursting: no fire, a splash of yellow-green droplets, a hissing low cloud and a stain that eats at the ground a while.
          this.burst(x, 0.15, z, C.overclock, 14, 2.4, 0.5, 0.06, 1.8, 8, 0.3);
          this.decals.add('wave', x, z, 0.12, radius * 1.05, 0.3, C.overclock, 0.5);
          this.decals.add('scorch', x, z, radius * 0.55, radius * 0.6, 3, C.overclock, 0.32, 0.05);
          this.puff(x, 0.15, z, 6, radius * 0.7, radius * 0.5, 1.6);
          break;
        }
        this.flare(x, 0.35, z, C.hot, radius * 1.5, 0.12, 2);
        this.burst(x, 0.15, z, C.spark, 20, 4.6, 0.45, 0.07, 2.4, 9, 0.5);
        this.rubble(x, z, 16, radius * 2.4, 1);
        this.decals.add('wave', x, z, 0.15, radius * 1.15, 0.28, C.hot, 0.45);
        this.decals.add('scorch', x, z, radius * 0.5, radius * 0.55, 1.4, C.hot, 0.28, 0.045);
        this.puff(x, 0.2, z, 10, radius * 0.8, radius * 0.8, 1.2);
        this.light(x, 0.8, z, C.hot, 8, 0.22);
        this.v.set(x, 0.2, z);
        this.feedback.shockwave(this.v, 0.35);
        this.feedback.shake(0.07);
        break;
      }
      case 'kill': {
        const spec = ENEMIES[event.kind];
        const big = spec.radius / 0.32;
        this.flare(event.x, event.y, event.z, C.goo, 0.35 + big * 0.35, 0.14, 1.4);
        // Droplets fly out and fall; the pool stays on the deck.
        this.burst(event.x, event.y, event.z, C.goo, Math.round(7 + big * 9), 2 + big, 0.48, 0.06 + big * 0.018, 1.3, 8, 0.25);
        this.splats.add(event.x, event.z, spec.radius * this.rand(2.6, 3.6), 14, this.time, this.rand(0, TAU));
        if (event.kind === 'bulwark' || event.kind === 'leviathan') {
          this.decals.add('wave', event.x, event.z, 0.2, spec.radius * 4, 0.55, C.goo, 0.8);
          this.light(event.x, 1, event.z, C.goo, 7, 0.35);
          this.feedback.shake(event.kind === 'leviathan' ? 0.55 : 0.1);
        }
        if (event.kind === 'leviathan') {
          for (let i = 0; i < 6; i++) {
            const ox = this.rand(-1.1, 1.1), oz = this.rand(-1.1, 1.1);
            this.splats.add(event.x + ox, event.z + oz, this.rand(0.55, 1.2), this.rand(6, 8), this.time, this.rand(0, TAU));
            this.flare(event.x + ox * 0.6, this.rand(0.3, 1.2), event.z + oz * 0.6, C.goo, this.rand(0.7, 1.4), this.rand(0.2, 0.55), 1.6);
            this.burst(event.x + ox * 0.6, 0.6, event.z + oz * 0.6, C.goo, 18, 5, 0.9, 0.1, 1.5, 8);
          }
          this.v.set(event.x, 0.5, event.z);
          this.feedback.shockwave(this.v, 1);
          this.feedback.flash(C.goo, 0.22);
          this.feedback.hitStop(0.11);
        }
        break;
      }
      case 'shieldBreak':
        this.flare(event.x, event.y, event.z, C.shield, 1.0, 0.18, 2);
        this.burst(event.x, event.y, event.z, C.shield, 16, 3.4, 0.4, 0.075, 2.4, 2);
        this.decals.add('wave', event.x, event.z, 0.2, 0.9, 0.3, C.shield, 1.4);
        break;
      case 'spawn': {
        // Something digs its way out of the burrow: the lane has one, the siege field says where.
        const big = event.kind === 'leviathan';
        const x = this.portal ? this.portal.x : event.x, z = this.portal ? this.portal.z : event.z;
        this.rubble(x + (this.portal ? 0.35 : 0), z, big ? 26 : 3, big ? 3.4 : 1.4, big ? 1.4 : 0.7);
        this.puff(x + (this.portal ? 0.25 : 0), 0.15, z, big ? 14 : 2, big ? 1.4 : 0.5, big ? 0.9 : 0.35, 0.9);
        break;
      }
      case 'boss': {
        const { x, z, op } = event;
        if (op === 'warn') {
          this.puff(x, 0.15, z, 6, 1.0, 0.6, 1.0);
        } else if (op === 'charge') {
          this.puff(x, 0.2, z, 10, 1.2, 0.8, 1.2);
          this.burst(x, 0.3, z, C.spark, 6, 2.4, 0.3, 0.05, 2, 6, 0.4);
        } else if (op === 'impact') {
          // The wall of the bend takes the whole weight: rock flies, the ground rings, the camera jolts once.
          this.rubble(x, z, 24, 3.2, 1.2);
          this.puff(x, 0.2, z, 12, 1.4, 1.0, 1.3);
          this.burst(x, 0.5, z, C.spark, 18, 4.2, 0.45, 0.07, 2.4, 9, 0.5);
          this.decals.add('wave', x, z, 0.3, 3.4, 0.5, C.hot, 1.2);
          this.decals.add('scorch', x, z, 0.8, 0.9, 2.5, C.hot, 0.35, 0.045);
          this.light(x, 1, z, C.hot, 8, 0.3);
          this.v.set(x, 0.3, z);
          this.feedback.shockwave(this.v, 0.7);
          this.feedback.shake(0.6);
        } else if (op === 'stun') {
          this.burst(x, 0.9, z, C.spark, 12, 2.6, 0.5, 0.06, 2.2, 7, 0.4);
        } else if (op === 'rage') {
          this.flare(x, 0.8, z, C.danger, 2.2, 0.4, 2.2);
          this.decals.add('wave', x, z, 0.3, 2.6, 0.6, C.danger, 1.5);
          this.feedback.shake(0.3);
          this.feedback.flash(C.danger, 0.1);
        } else if (op === 'recover') {
          this.puff(x, 0.2, z, 6, 1.0, 0.7, 0.9);
        }
        break;
      }
      case 'blow': {
        const { x, z, op, id, marks } = event;
        if (op === 'warn') {
          // The marks close in for exactly as long as the warning lasts.
          for (const m of marks) { this.decals.add('reticle', m.x, m.z, m.r * 1.7 + 0.35, m.r + 0.2, BLOW.warn, C.danger, 1.5, 0.08); this.decals.add('wave', m.x, m.z, m.r + 0.2, 0.15, BLOW.warn, C.danger, 0.9); }
          this.puff(x, 0.15, z, 6, 1.0, 0.6, 1.0);
          break;
        }
        if (op === 'over') { this.puff(x, 0.2, z, 5, 0.9, 0.6, 0.8); break; }
        if (op === 'broken') {
          this.decals.add('wave', x, z, 0.3, 2.4, 0.6, C.gold, 1.8);
          this.flare(x, 0.9, z, C.gold, 2.0, 0.22, 2);
          this.burst(x, 0.9, z, C.spark, 26, 4.4, 0.6, 0.07, 2.2, 7, 0.5);
          this.feedback.shake(0.2);
          break;
        }
        for (const m of marks) {
          const wide = m.r > 1;
          if (id === 'rally') { this.decals.add('wave', m.x, m.z, 0.3, m.r, 0.6, C.danger, 1.6); continue; }
          this.rubble(m.x, m.z, wide ? 18 : 9, wide ? 3 : 1.8, 0.9);
          this.puff(m.x, 0.2, m.z, wide ? 10 : 5, wide ? 1.3 : 0.7, 0.8, 1.2);
          this.decals.add('wave', m.x, m.z, 0.2, m.r * (wide ? 1 : 1.8), 0.45, C.hot, 1.2);
          if (id === 'barrage' || id === 'clutch') this.burst(m.x, 0.45, m.z, C.goo, 18, 3.2, 0.5, 0.08, 1.8, 7, 0.25);
        }
        this.v.set(x, 0.4, z);
        this.feedback.shockwave(this.v, 0.5);
        this.feedback.shake(0.35);
        break;
      }
      case 'wall': {
        const { x, z, op } = event;
        if (op === 'hit') {
          this.rubble(x, z, 2, 1.3, 0.45);
          this.burst(x, 0.4, z, C.spark, 3, 2, 0.2, 0.04, 2, 7, 0.4);
        } else if (op === 'down') {
          this.rubble(x, z, 16, 2.6, 1);
          this.puff(x, 0.2, z, 8, 0.7, 0.7, 1.2);
          this.decals.add('wave', x, z, 0.2, 1.2, 0.35, C.hot, 0.5);
          this.feedback.shake(0.08);
        } else if (op === 'sell') {
          this.puff(x, 0.25, z, 4, 0.45, 0.5, 0.7);
        } else {
          this.puff(x, 0.1, z, 3, 0.4, 0.35, 0.5);
          this.burst(x, 0.5, z, C.sell, op === 'repair' ? 8 : 4, 1.4, 0.35, 0.05);
        }
        break;
      }
      case 'leak':
        // The siege base is bitten every second: a mark on the spot, without flashing the whole screen.
        if (!this.portal) {
          this.burst(event.x, 0.5, event.z, C.danger, 8, 2.6, 0.35, 0.06);
          this.rubble(event.x, event.z, 3, 1.4, 0.5);
          this.feedback.shake(0.05);
          break;
        }
        this.flare(event.x, 0.7, event.z, C.danger, 1.8, 0.28, 2.2);
        this.burst(event.x, 0.6, event.z, C.danger, 24, 4.4, 0.55, 0.09);
        this.decals.add('wave', event.x, event.z, 0.3, 2.4, 0.6, C.danger, 1.7);
        this.light(event.x, 1.2, event.z, C.danger, 12, 0.4);
        this.feedback.flash(C.danger, 0.22);
        this.feedback.shake(Math.min(0.4, 0.14 + event.damage * 0.04));
        break;
      case 'place':
      case 'upgrade': {
        const t = event.tower;
        const tint = C[t.kind];
        this.decals.add('wave', t.x, t.z, 0.2, event.type === 'upgrade' ? 1.3 : 0.95, 0.5, tint, 1.5);
        const n = event.type === 'upgrade' ? 30 : 16;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          this.sparks.emit(this.time + (event.type === 'upgrade' ? i * 0.006 : 0), t.x + Math.cos(a) * 0.4, 0.1, t.z + Math.sin(a) * 0.4, -Math.cos(a) * 0.15, this.rand(0.8, 2.4), -Math.sin(a) * 0.15, this.rand(0.4, 0.8), tint, 2, 0.07, 0.02, 0, 0.3, 1.8);
        }
        if (event.type === 'upgrade') this.light(t.x, 1.1, t.z, tint, 6, 0.4);
        break;
      }
      case 'deploy':
        // A mini-turret set down: a puff of dust round its feet and a faint ring.
        this.puff(event.x, 0.1, event.z, 2, 0.25, 0.3, 0.7);
        this.decals.add('wave', event.x, event.z, 0.15, 0.55, 0.35, C.engineer, 0.6);
        break;
      case 'income': {
        // Gold sparks off the extractor's head and a ring on the pad: the wave paid out.
        const t = event.tower;
        this.decals.add('wave', t.x, t.z, 0.2, 0.85, 0.5, C.extractor, 1.2);
        this.burst(t.x, 0.95, t.z, C.extractor, 12, 1.8, 0.7, 0.06);
        break;
      }
      case 'sell':
        this.burst(event.tower.x, 0.4, event.tower.z, C.sell, 20, 2.4, 0.5, 0.07);
        this.puff(event.tower.x, 0.25, event.tower.z, 5, 0.5, 0.55, 0.8);
        break;
      case 'strikeMark': {
        this.decals.add('reticle', event.x, event.z, 2.1, 1.7, 0.85, C.strike, 1.1, 0.08);
        // A salvo that arrives exactly when the rules apply the damage.
        const fall = 0.85, height = 13;
        for (let i = 0; i < 6; i++) {
          const a = this.rng() * TAU, r = i === 0 ? 0 : this.rand(0.35, 1.25), delay = i === 0 ? 0 : this.rand(0, 0.2);
          const x = event.x + Math.cos(a) * r, z = event.z + Math.sin(a) * r, flight = fall - delay;
          this.ordnance.bombs.throw(x - 1.2, height, z, 1.2 / flight, -(height - 0.2) / flight, 0, 1, flight, a, delay);
        }
        break;
      }
      case 'strikeImpact': {
        const { x, z, radius } = event;
        for (let i = 0; i < 6; i++) {
          const a = this.rng() * TAU, r = i === 0 ? 0 : this.rand(0.35, 1.25);
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          this.flare(px, 0.45, pz, C.hot, i === 0 ? radius * 2.4 : radius, i === 0 ? 0.18 : 0.14, 2);
          this.burst(px, 0.2, pz, C.spark, 12, 6, 0.55, 0.085, 2.4, 9, 0.5);
          this.rubble(px, pz, 8, radius * 2.6, 1.35);
          this.puff(px, 0.25, pz, 5, radius, radius * 0.85, 1.8);
        }
        this.decals.add('wave', x, z, 0.2, radius * 1.9, 0.45, C.hot, 1.2);
        this.decals.add('scorch', x, z, radius, radius * 1.05, 3.5, C.hot, 0.7, 0.045);
        this.light(x, 2, z, C.hot, 20, 0.45);
        this.v.set(x, 0.3, z);
        this.feedback.shockwave(this.v, 0.9);
        this.feedback.flash(C.hot, 0.16);
        this.feedback.shake(0.42);
        this.feedback.hitStop(0.07);
        break;
      }
      // Campaign dynamics: what the combos, squads and orbital abilities look like on the field.
      case 'combo': {
        if (event.combo === 'thermal' && event.from && event.to) {
          // Thermal Shock: a wire from the Cryo to the Tesla that used its chill, and a burst of frost on the bug.
          this.wire(event.from.x, 0.75, event.from.z, event.to.x, 0.55, event.to.z, 1);
          this.flare(event.x, event.y, event.z, C.cryo, 0.55, 0.12, 2.2);
          this.burst(event.x, event.y, event.z, C.frost, 10, 2.6, 0.35, 0.05, 2, 6, 0.4);
        } else {
          // Flashpoint: the coat catches in a short fire blast.
          const r = event.radius ?? 1.2;
          this.flare(event.x, 0.4, event.z, C.hot, r * 1.4, 0.14, 2);
          this.burst(event.x, 0.2, event.z, C.hot, 18, 3.6, 0.45, 0.07, 2.2, 8, 0.5);
          this.decals.add('wave', event.x, event.z, 0.15, r * 1.1, 0.35, C.hot, 0.9);
          this.decals.add('scorch', event.x, event.z, r * 0.5, r * 0.55, 2.2, C.hot, 0.4, 0.05);
          this.light(event.x, 0.8, event.z, C.hot, 8, 0.25);
        }
        break;
      }
      case 'link': {
        // A Tesla and a Cryo side by side: a wire between them and a ring on each pad.
        const { a, b } = event;
        this.wire(a.x, 0.75, a.z, b.x, 0.55, b.z, 1);
        this.decals.add('wave', a.x, a.z, 0.2, 0.9, 0.5, C.cryo, 1.2);
        this.decals.add('wave', b.x, b.z, 0.2, 0.9, 0.5, C.tesla, 1.2);
        break;
      }
      case 'squad':
        // A squad comes online: a gold ring on every tower of the division.
        if (event.on) for (const t of event.towers) {
          this.decals.add('wave', t.x, t.z, 0.2, 1.1, 0.6, C.gold, 1.4);
          this.burst(t.x, 0.9, t.z, C.gold, 8, 1.6, 0.6, 0.05);
        }
        break;
      case 'command':
        // The Commander's order: a small gold wave where he is headed (the view keeps a ring there until he arrives).
        this.decals.add('wave', event.x, event.z, 0.1, 0.55, 0.45, C.gold, 0.8);
        break;
      case 'supply': {
        // A supply crate dropped from orbit: a reticle on the ground, a gold flash and sparks over the area it covers.
        this.decals.add('reticle', event.x, event.z, event.radius * 1.1, event.radius, 0.7, C.gold, 1, 0.08);
        this.decals.add('wave', event.x, event.z, 0.2, event.radius * 1.15, 0.6, C.gold, 1.1);
        this.flare(event.x, 0.6, event.z, C.gold, 1.2, 0.18, 2);
        this.burst(event.x, 1.2, event.z, C.gold, 24, 3, 0.7, 0.06, 2, 6, 0.4);
        this.light(event.x, 1.4, event.z, C.gold, 10, 0.4);
        break;
      }
      case 'emp':
        // EMP: one wide ring across the field, a pale flash and a jolt.
        this.decals.add('wave', 0, 0, 0.5, 11, 0.8, C.tesla, 1.2, 0.2);
        this.v.set(0, 0.5, 0);
        this.feedback.shockwave(this.v, 0.7);
        this.feedback.flash(C.tesla, 0.2);
        this.feedback.shake(0.18);
        break;
      case 'trait': {
        const { x, z, radius } = event;
        if (event.trait === 'heal') { this.decals.add('wave', x, z, 0.2, radius, 0.6, C.sell, 0.45); break; }
        const wide = event.trait === 'burst';
        this.splats.add(x, z, radius * this.rand(1.4, 1.9), wide ? 14 : 7, this.time, this.rand(0, TAU));
        this.burst(x, 0.45, z, C.goo, wide ? 26 : 9, wide ? 3.6 : 2.2, 0.5, wide ? 0.09 : 0.06, 1.8, 7, 0.25);
        if (wide) this.puff(x, 0.3, z, 4, 0.4, 0.4, 0.9);
        break;
      }
      case 'lastStand':
        this.decals.add('wave', event.x, event.z, 0.4, event.radius, 0.9, C.gold, 2.2);
        this.decals.add('wave', event.x, event.z, 0.2, event.radius * 0.7, 0.6, C.hot, 1.8);
        this.burst(event.x, 0.8, event.z, C.spark, 40, 6, 0.8, 0.08);
        this.v.set(event.x, 0.7, event.z);
        this.feedback.shockwave(this.v, 0.8);
        this.feedback.shake(0.3);
        break;
      case 'cache':
        this.decals.add('wave', event.x, event.z, 0.2, 1.3, 0.6, C.gold, 1.2);
        this.burst(event.x, 0.4, event.z, C.gold, 16, 2.4, 0.6, 0.06);
        break;
      case 'bossPhase':
        this.decals.add('wave', event.x, event.z, 0.3, 2.8, 0.7, C.enemy, 1.8);
        this.burst(event.x, 0.8, event.z, C.enemy, 36, 5, 0.7, 0.09);
        this.v.set(event.x, 0.7, event.z);
        this.feedback.shockwave(this.v, 0.6);
        this.feedback.shake(0.25);
        break;
      default:
        break;
    }
  }

  private portal: THREE.Vector3 | null = new THREE.Vector3();
  /** The lane's single burrow, or null on the siege field. */
  setPortal(position: THREE.Vector3 | null): void { this.portal = position ? position.clone() : null; }

  private readonly seenZones = new WeakSet<Zone>();
  private zoneClock = 0;

  /** Napalm pools: a scorch on the ground when one appears, then embers and smoke rising out of it while it burns. */
  private burnZones(dt: number, zones: readonly Zone[]): void {
    const C = this.colors;
    this.zoneClock += dt;
    const tick = this.zoneClock > 0.1;
    if (tick) this.zoneClock = 0;
    for (const z of zones) {
      if (!this.seenZones.has(z)) {
        this.seenZones.add(z);
        this.decals.add('scorch', z.x, z.z, z.radius, z.radius * 1.05, z.time, C.hot, 0.7, 0.045);
        this.decals.add('wave', z.x, z.z, 0.2, z.radius * 1.4, 0.4, C.hot, 0.5);
      }
      if (!tick || z.dps <= 0) continue;
      const n = this.lowQuality ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const a = this.rng() * TAU, r = Math.sqrt(this.rng()) * z.radius;
        this.sparks.emit(this.time, z.x + Math.cos(a) * r, 0.08, z.z + Math.sin(a) * r, this.rand(-0.1, 0.1), this.rand(0.8, 1.8), this.rand(-0.1, 0.1), this.rand(0.4, 0.8), C.hot, 2.2, 0.07, 0.015, 0, 0.3, 1.6);
      }
      if (this.rng() < 0.4) this.puff(z.x, 0.2, z.z, 1, z.radius * 0.8, 0.35, 1.2);
    }
  }

  update(dt: number, _camera: THREE.Camera, projectiles: readonly Projectile[], zones: readonly Zone[] = []): void {
    this.time += dt;
    this.emitClock += dt;
    const trail = this.emitClock > 0.022;
    if (trail) this.emitClock = 0;
    this.rounds.update(projectiles, this.time);
    this.burnZones(dt, zones);
    for (const pool of Object.values(this.ordnance)) pool.update(dt);
    if (trail) {
      for (const p of projectiles) {
        // Heavy rounds leave smoke; bullets rely on their tracer.
        if (p.kind === 'nova' || p.kind === 'mortar') this.smoke.emit(this.time, p.x, p.y, p.z, this.rand(-0.1, 0.1), 0.15, this.rand(-0.1, 0.1), this.lowQuality ? 0.35 : 0.6, this.colors.smoke, 1.4, 0.07, 0.3, 0, 0, 1);
        else if (p.kind === 'rail') this.smoke.emit(this.time, p.x, p.y, p.z, 0, 0.08, 0, 0.3, this.colors.smoke, 1.6, 0.06, 0.2, 0, 0, 1);
      }
    }
    this.sparks.update(this.time);
    this.smoke.update(this.time);
    this.decals.update(dt);
    this.splats.update(this.time);
    for (const f of this.flashes) {
      f.age += dt;
      const k = Math.max(0, 1 - f.age / f.life);
      f.light.intensity = f.peak * k * k;
    }
  }

  clear(): void {
    this.sparks.clear();
    this.smoke.clear();
    this.decals.clear();
    this.splats.clear();
    this.rounds.update([], this.time);
    for (const pool of Object.values(this.ordnance)) pool.clear();
    for (const f of this.flashes) { f.age = f.life; f.light.intensity = 0; }
  }

  dispose(): void {
    for (const mesh of [this.sparks.mesh, this.smoke.mesh]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.rounds.dispose();
    for (const pool of Object.values(this.ordnance)) pool.dispose();
    this.decals.dispose();
    this.splats.dispose();
  }
}
