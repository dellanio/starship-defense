import * as THREE from 'three';
import type { Look } from './looks.ts';
import type { CampaignLook } from './campaignLooks.ts';

/**
 * The building material: every construction of the game (command base, bunker, walls and posts, city blocks, houses, ruins and the landmark of a
 * phase) is lit by the sky of the phase on show and carries surface relief, roughness variation, grime and occlusion near the ground.
 * Desktop: a prefiltered HDR map of that sky and a tiling relief texture. Phones: the same sky and relief worked out in the shader, because the
 * phone tier already sits at its texture cap.
 */
export type Surface = 'concrete' | 'metal' | 'facade' | 'textured';

const srgb = (hex: number) => new THREE.Color(hex);
const luminance = (c: THREE.Color | THREE.Vector3) => (c instanceof THREE.Color ? c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 : c.x * 0.2126 + c.y * 0.7152 + c.z * 0.0722);

/** The sky of the phase on show, as uniforms: buildings and scenery (sceneryLight.ts) read the same ones. */
export const sharedSky = {
  uSkyHorizon: { value: new THREE.Vector3() }, uSkyLow: { value: new THREE.Vector3() }, uSkyZenith: { value: new THREE.Vector3() },
  uSkyGround: { value: new THREE.Vector3() }, uSkyKey: { value: new THREE.Vector3() }, uSkyKeyDir: { value: new THREE.Vector3(0, 1, 0) },
  uSkyGain: { value: 1 }, uLift: { value: 1 }, uRelief: { value: null as THREE.Texture | null },
};
const lit = new Set<THREE.MeshStandardMaterial>();
let sky: THREE.Texture | null = null;

const envIntensity = (m: THREE.Material) => sharedSky.uSkyGain.value * (m.userData.lifted ? sharedSky.uLift.value : 1) * (m.userData.skyShare ?? 1);

/** Desktop: the material is lit by the baked sky of whatever phase is on show, until it is disposed. */
export function joinSky(material: THREE.MeshStandardMaterial, share = 1): void {
  material.userData.skyShare = share;
  material.envMap = sky;
  material.envMapIntensity = envIntensity(material);
  lit.add(material);
  material.addEventListener('dispose', () => lit.delete(material));
}

export const reliefMap = () => (sharedSky.uRelief.value ??= reliefTexture());

/** Tiling relief: RG the surface normal, B its height, A cracks and pits. Periodic value noise, so it repeats without a seam. */
function reliefTexture(size = 256): THREE.DataTexture {
  const hash = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (u: number, v: number, cells: number, s: number) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
    const a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p: number, q: number) => hash(p % cells, q % cells, s);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const height = new Float32Array(size * size), crack = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = y * size + x;
    const h = noise(u, v, 4, 1) * 0.42 + noise(u, v, 11, 2) * 0.27 + noise(u, v, 29, 3) * 0.19 + noise(u, v, 73, 4) * 0.12;
    const line = 1 - Math.min(1, Math.abs(noise(u, v, 5, 5) * 0.7 + noise(u, v, 17, 6) * 0.3 - 0.5) / 0.014);
    const pit = noise(u, v, 47, 7) > 0.86 ? 0.7 : 0;
    crack[i] = Math.max(line * (noise(u, v, 6, 8) > 0.5 ? 1 : 0), pit);
    height[i] = h - crack[i] * 0.1;
  }
  const data = new Uint8Array(size * size * 4), at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, k = 7;
    const nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k, l = Math.hypot(nx, ny, 1);
    data.set([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, Math.min(1, Math.max(0, (height[i] - 0.5) * 1.7 + 0.5)) * 255, crack[i] * 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = 'building-relief';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** The sky of the phase as light, for phones: a blurred gradient plus a wide lobe around the key light. Replaces three's texture lookups. */
export const ANALYTIC_SKY = /* glsl */ `
uniform vec3 uSkyHorizon, uSkyLow, uSkyZenith, uSkyGround, uSkyKey, uSkyKeyDir; uniform float uSkyGain, uLift;
vec3 skyLight(vec3 d, float blur) {
  float up = d.y;
  vec3 above = mix(mix(uSkyHorizon, uSkyLow, smoothstep(0.0, 0.22 + blur * 0.3, up)), uSkyZenith, smoothstep(0.2 - blur * 0.2, 0.75, up));
  // Blurred to the full, a roof takes in the whole sky, horizon included, and a wall half of it.
  above = mix(above, uSkyHorizon * 0.3 + uSkyLow * 0.3 + uSkyZenith * 0.4, blur);
  vec3 c = mix(uSkyGround, above, smoothstep(-0.04 - blur * 0.8, 0.04 + blur * 0.8, up));
  return (c + uSkyKey * pow(max(dot(d, uSkyKeyDir), 0.0), mix(60.0, 2.0, sqrt(blur))) * (1.0 - blur)) * uSkyGain * SKY_GAIN;
}
vec3 getIBLIrradiance(const in vec3 normal) { return PI * skyLight(inverseTransformDirection(normal, viewMatrix), 1.0); }
vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
  vec3 r = normalize(mix(reflect(-viewDir, normal), normal, pow4(roughness)));
  return skyLight(inverseTransformDirection(r, viewMatrix), roughness);
}`;

export const RELIEF_TEXTURE = /* glsl */ `
uniform sampler2D uRelief;
/** xyz: the push on the world normal; w: height. crack: cracks and pits. */
vec4 relief(vec3 p, vec3 n, out float crack) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  vec4 a = texture2D(uRelief, p.zy), b = texture2D(uRelief, p.xz), c = texture2D(uRelief, p.xy);
  crack = a.a * w.x + b.a * w.y + c.a * w.z;
  a.xy = a.xy * 2.0 - 1.0; b.xy = b.xy * 2.0 - 1.0; c.xy = c.xy * 2.0 - 1.0;
  return vec4(vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.xy, 0.0) * w.z, a.b * w.x + b.b * w.y + c.b * w.z);
}`;

export const RELIEF_NOISE = /* glsl */ `
float cell(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
/** Value noise and its slope. */
vec4 slope(vec3 x) {
  vec3 i = floor(x), f = fract(x), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = cell(i), b = cell(i + vec3(1,0,0)), c = cell(i + vec3(0,1,0)), d = cell(i + vec3(1,1,0));
  float e = cell(i + vec3(0,0,1)), g = cell(i + vec3(1,0,1)), h = cell(i + vec3(0,1,1)), k = cell(i + vec3(1,1,1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = -a + b + c - d + e - g - h + k;
  return vec4(du * (vec3(k1, k2, k3) + u.yzx * vec3(k4, k5, k6) + u.zxy * vec3(k6, k4, k5) + k7 * u.yzx * u.zxy),
    a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z);
}
vec4 relief(vec3 p, vec3 n, out float crack) {
  vec4 wide = slope(p * 5.0);
  crack = 0.0;
  return vec4(-wide.xyz * 0.2, wide.w);
}`;

/** How strongly each surface takes the relief, and the size of its pattern. */
const TUNING: Record<Surface, { scale: number; bump: number; tone: number; rough: number; grime: number }> = {
  concrete: { scale: 0.62, bump: 0.62, tone: 0.5, rough: 0.34, grime: 0.55 },
  facade: { scale: 0.55, bump: 0.5, tone: 0.55, rough: 0.3, grime: 0.6 },
  metal: { scale: 0.9, bump: 0.22, tone: 0.3, rough: 0.4, grime: 0.4 },
  textured: { scale: 0.8, bump: 0.26, tone: 0.24, rough: 0.24, grime: 0.35 },
};
const f = (n: number) => n.toFixed(4);

/** Storeys of windows drawn on the walls of a block standing on one tile: dark glass that takes the sky, some broken, a few still lit. */
export const STOREY = 0.3;
const FACADE = /* glsl */ `
if (abs(wn.y) < 0.4) {
  float along = (abs(wn.x) > abs(wn.z) ? vBuild.z - uTile.y : vBuild.x - uTile.x) + 0.5;
  vec2 cellAt = vec2(along * 3.0, vBuild.y / ${f(STOREY)}), id = floor(cellAt), q = fract(cellAt), px = max(fwidth(cellAt), vec2(1e-4));
  float tileEdge = abs(fract(along) - 0.5);
  vec2 lo = smoothstep(vec2(0.18, 0.3) - px, vec2(0.18, 0.3) + px, q), hi = 1.0 - smoothstep(vec2(0.82, 0.84) - px, vec2(0.82, 0.84) + px, q);
  // Only the outer walls: rubble on a roof lies further in.
  vec2 inTile = abs(fract(vBuild.xz - uTile + 0.5) - 0.5);
  float pane = step(0.4, max(inTile.x, inTile.y)) * lo.x * lo.y * hi.x * hi.y * step(tileEdge, 0.47);
  float pick = fract(sin(dot(vec3(id, floor(vBuild.x + vBuild.z + 0.5) + (abs(wn.x) > abs(wn.z) ? 7.0 : 0.0)), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float broken = step(0.62, pick), lamp = step(0.93, pick);
  float mullion = 1.0 - smoothstep(0.02, 0.02 + px.x, abs(q.x - 0.5));
  // The wall stands proud of the glass: the head of the opening shades the pane under it.
  float recess = smoothstep(0.84, 0.66, q.y);
  vec3 glass = mix(vec3(0.028, 0.034, 0.038), vec3(0.006), broken) * (0.4 + 0.6 * recess);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(glass, vec3(0.05), mullion), pane);
  roughnessFactor = mix(roughnessFactor, mix(0.16, 0.95, broken), pane);
  metalnessFactor *= 1.0 - pane;
  bump *= 1.0 - pane;
  totalEmissiveRadiance += vec3(1.5, 0.72, 0.24) * lamp * pane * (0.35 + 0.65 * recess) * (1.0 - mullion);
  // A slab edge at every floor, and a sill that catches the light.
  float slab = 1.0 - smoothstep(0.0, 0.05 + px.y, abs(q.y - 0.05));
  diffuseColor.rgb *= 1.0 + 0.22 * slab * (1.0 - pane);
}`;

export interface BuildingOptions { low: boolean; tile?: THREE.Vector2 }

/** Turns a standard material into a building's: see the note at the top of the file. Returns the same material. */
export function asBuilding(material: THREE.MeshStandardMaterial, surface: Surface, { low, tile }: BuildingOptions): THREE.MeshStandardMaterial {
  const t = TUNING[surface], uTile = { value: tile ?? new THREE.Vector2() };
  const uTune = { value: new THREE.Vector4(t.scale, t.bump, t.tone, t.rough) }, uGrime = { value: t.grime };
  // Concrete and metal differ only in these numbers: they share one program.
  const kind = surface === 'metal' ? 'concrete' : surface;
  if (!low) reliefMap();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedSky, { uTile, uTune, uGrime });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBuild;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      vec4 buildAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        buildAt = instanceMatrix * buildAt;
      #endif
      vBuild = (modelMatrix * buildAt).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBuild; uniform vec2 uTile; uniform vec4 uTune; uniform float uGrime;\n${low ? RELIEF_NOISE : RELIEF_TEXTURE}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      vec3 wn = inverseTransformDirection(normal, viewMatrix);
      float crack, bump = uTune.y;
      vec4 rel = relief(vBuild * uTune.x, wn, crack);
      float upright = 1.0 - smoothstep(0.35, 0.75, abs(wn.y));
      // Rain runs down the walls: stains stretched along the drop, and dirt splashed up from the ground.
      float ignored, stain = relief(vec3(vBuild.x * 1.9, vBuild.y * 0.16, vBuild.z * 1.9) * uTune.x + 3.7, wn, ignored).w;
      float splash = (1.0 - smoothstep(0.0, 0.42, vBuild.y + rel.w * 0.16)) * upright;
      diffuseColor.rgb *= 1.0 + (rel.w - 0.5) * uTune.z - crack * uTune.z * 0.7 - smoothstep(0.52, 0.8, stain) * upright * uGrime * 0.5;
      diffuseColor.rgb *= 1.0 - splash * uGrime * 0.6;
      roughnessFactor = clamp(roughnessFactor + (rel.w - 0.5) * uTune.w + splash * 0.15, 0.08, 1.0);
      ${surface === 'facade' ? FACADE : ''}
      normal = normalize(normal + mat3(viewMatrix) * rel.xyz * bump);`)
      .replace('#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
      // The ground hides the sky from the foot of a wall.
      float footing = mix(1.0, 0.45 + 0.55 * smoothstep(-0.02, 0.5, vBuild.y), upright) * (1.0 - crack * 0.4);
      reflectedLight.indirectDiffuse *= footing;
      reflectedLight.indirectSpecular *= footing;`)
      // Haze pools low between far buildings: they sink into it from the foot up.
      .replace('#include <fog_fragment>', /* glsl */ `
      #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.4 * exp(-max(vBuild.y, 0.0) * 0.8) * smoothstep(fogNear * 0.75, fogFar * 0.8, vFogDepth));
      #endif
      #include <fog_fragment>${low ? '' : '\n      gl_FragColor.a = 0.0; // Marks a building for the occlusion pass (buildingOcclusion.ts).'}`);
    if (low) shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `#define SKY_GAIN ${surface === 'textured' ? 'uLift' : '1.0'}\n${ANALYTIC_SKY}`);
  };
  material.customProgramCacheKey = () => `building-1-${kind}-${low ? 'low' : 'high'}`;
  if (!low) {
    material.userData.lifted = surface === 'textured';
    joinSky(material);
  }
  return material;
}

/** What the sky of a look gives as light. The gain keeps every phase's buildings equally readable whatever its sky's own brightness. */
export function setBuildingSky(look: Look): void {
  const night = !!(look as Partial<CampaignLook>).night;
  const key = srgb(look.lights.key.color), ground = srgb(look.ground.sand).multiplyScalar(night ? 0.1 : 0.32);
  sharedSky.uSkyHorizon.value.set(...look.sky.horizon);
  sharedSky.uSkyLow.value.set(...look.sky.low);
  sharedSky.uSkyZenith.value.set(...look.sky.zenith);
  sharedSky.uSkyGround.value.set(ground.r, ground.g, ground.b);
  const mean = luminance(sharedSky.uSkyHorizon.value) * 0.3 + luminance(sharedSky.uSkyLow.value) * 0.3 + luminance(sharedSky.uSkyZenith.value) * 0.4;
  const strength = Math.max(0.05, mean) * 6;
  sharedSky.uSkyKey.value.set(key.r, key.g, key.b).multiplyScalar(strength);
  sharedSky.uSkyKeyDir.value.set(...look.lights.key.pos).normalize();
  // The base and the landmarks are dark metal: at night they need more of the sky to read against the ground.
  sharedSky.uLift.value = night ? 2.2 : 1.1;
  sharedSky.uSkyGain.value = THREE.MathUtils.clamp((night ? 0.17 : 0.34) / Math.max(1e-3, mean), 0.4, 8);
}

/** Desktop: draws the sky, the ground and the glow of the key light once and prefilters them into the buildings' environment map. */
export function bakeBuildingSky(renderer: THREE.WebGLRenderer, backdrop: THREE.Object3D): THREE.WebGLRenderTarget {
  const room = new THREE.Scene(), holder = backdrop.parent;
  const colour = (v: THREE.Vector3) => new THREE.Color(v.x, v.y, v.z);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(300, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colour(sharedSky.uSkyGround.value) }));
  ground.position.y = -1.5;
  const glow = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: colour(sharedSky.uSkyKey.value).multiplyScalar(3) }));
  glow.position.copy(sharedSky.uSkyKeyDir.value).multiplyScalar(80);
  room.add(backdrop, ground, glow);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02, 0.1, 420);
  pmrem.dispose();
  room.remove(backdrop);
  holder?.add(backdrop);
  for (const mesh of [ground, glow]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  sky = target.texture;
  for (const material of lit) { material.envMap = sky; material.envMapIntensity = envIntensity(material); }
  return target;
}

export interface Footprint { x: number; z: number; w: number; d: number; yaw?: number; y?: number; soft?: number }

/** Soft dark ground where buildings meet it: one draw call for all of them. `soft` is how far the shade reaches out. */
export class ContactShade {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly box: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor(capacity: number, strength = 0.62) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.box = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    geometry.setAttribute('aBox', this.box);
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uStrength: { value: strength } },
      vertexShader: 'attribute vec4 aBox; varying vec2 vAt; varying vec4 vBox; void main() { vBox = aBox; vAt = position.xz * (aBox.xy + abs(aBox.zw)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uStrength; varying vec2 vAt; varying vec4 vBox; void main() { vec2 d = max(abs(vAt) - vBox.xy, 0.0) / max(abs(vBox.zw), vec2(1e-3)); bool open = vBox.z < 0.0; float k = max(0.0, 1.0 - (open ? d.y : length(d))); gl_FragColor = vec4(vec3(0.0), uStrength * k * k * (open ? max(0.0, 1.0 - d.x) : 1.0)); }',
    }), capacity);
    this.mesh.name = 'building-contact';
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin(): void { this.mesh.count = 0; }

  /** `openEnds`: a wall that goes on. Its short ends fade across the joint, so two neighbours add up to one even shade. */
  add({ x, z, w, d, yaw = 0, y = 0.022, soft = 0.4 }: Footprint, openEnds = false): void {
    const i = this.mesh.count;
    if (i >= this.mesh.instanceMatrix.count) return;
    const along = openEnds ? 0.1 : soft;
    if (openEnds) w -= along;
    this.box.setXYZW(i, w / 2, d / 2, openEnds ? -along : along, soft);
    this.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(ContactShade.UP, yaw), this.s.set(w / 2 + along, 1, d / 2 + soft)));
    this.mesh.count = i + 1;
  }

  end(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.box.needsUpdate = true;
  }
}
