import * as THREE from 'three';
import type { Look } from './looks.ts';
import { ANALYTIC_SKY, RELIEF_NOISE, RELIEF_TEXTURE, joinSky, reliefMap, sharedSky } from './buildings.ts';

/**
 * The scenery's side of the building light (buildings.ts): rock, ground and pools take the same sky and the same relief.
 * Rock carries strata and wears the dust or snow of the phase on its top and round its foot, so it belongs to the ground it stands on.
 * Relief stays finer than the swarm: the ground must never look busier than what walks on it.
 */
const uDust = { value: new THREE.Color() };

/** The colour that settles on rock: the open ground of the phase. */
export function setSceneryDust(look: Look): void {
  uDust.value.set(look.ground.rust).lerp(new THREE.Color(look.ground.sand), 0.55);
}

type Kind = 'rock' | 'ground' | 'pool';
export interface SceneryOptions {
  low: boolean;
  /** Rock: how much of the hard facet is kept, how much dust settles, how strong the strata are. */
  facet?: number; dust?: number; strata?: number;
  /** Rock: where the ground meets it, from -1 (its foot) to 1 (its top), 0 its own origin. */
  base?: number;
  /** Rock: share of the dust that lies on top; the rest is only round the foot. */
  cap?: number;
  bump?: number;
  /** Share of the sky's light, next to a building's 1. */
  sky?: number;
}

const DEFAULTS: Record<Kind, Required<Omit<SceneryOptions, 'low'>>> = {
  rock: { facet: 0.72, dust: 0.75, strata: 0.8, base: -1, cap: 0.8, bump: 1.35, sky: 1.1 },
  ground: { facet: 0, dust: 0, strata: 0, base: 0, cap: 0, bump: 0.42, sky: 1.5 },
  pool: { facet: 0, dust: 0, strata: 0, base: 0, cap: 0, bump: 0.07, sky: 1.6 },
};

const ROCK = /* glsl */ `
  normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), uScene.x));
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  float crack, ignored;
  vec4 rel = relief(vBuild * 0.95, wn, crack);
  float upright = 1.0 - smoothstep(0.4, 0.85, abs(wn.y));
  // Beds of stone: the same noise pressed flat.
  float bed = relief(vec3(vBuild.x * 0.16, vBuild.y * 1.5, vBuild.z * 0.16) + 5.1, wn, ignored).w;
  diffuseColor.rgb *= 1.0 + (rel.w - 0.5) * 1.05 - crack * 0.6 + (bed - 0.5) * upright * uScene.z * 1.3;
  float top = smoothstep(0.42, 0.88, wn.y + (rel.w - 0.5) * 0.6);
  float foot = 1.0 - smoothstep(uBase.x + 0.05, uBase.x + 0.6, vRise + (rel.w - 0.5) * 0.6);
  float settled = max(top * uBase.y, foot * 0.9) * uScene.y;
  diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (0.8 + rel.w * 0.35), settled);
  roughnessFactor = clamp(roughnessFactor + (rel.w - 0.6) * 0.3 * (1.0 - settled), 0.3, 1.0);
  normal = normalize(normal + mat3(viewMatrix) * rel.xyz * uScene.w * (1.0 - settled * 0.6));
  // Where it sinks into the ground it takes the ground's light too, so the outline melts away.
  normal = normalize(mix(normal, viewMatrix[1].xyz, foot * uScene.y * 0.85));
  float hollow = (1.0 - crack * 0.4) * mix(1.0, 0.5 + 0.5 * smoothstep(uBase.x, uBase.x + 0.8, vRise), upright);`;

/** Flat ground needs one projection only: two scales of the texture on desktop, one of the noise on phones. */
const flat = (low: boolean, drift: string) => (low
  ? `float crack = 0.0; vec4 rel = slope(vec3(vBuild.xz * ${drift ? '1.3' : '4.3'}, ${drift ? 'uFlow * 6.0' : '0.5'})); rel.xyz = vec3(-rel.x, 0.0, -rel.y) * 0.22;`
  : `vec4 fine = texture2D(uRelief, vBuild.xz * 0.83${drift}), wide = texture2D(uRelief, mat2(0.8, 0.6, -0.6, 0.8) * vBuild.xz * 0.31${drift ? ' - vec2(uFlow * 0.5)' : ''});
  float crack = fine.a * 0.6;
  vec4 rel = vec4((fine.x + wide.x) * 2.0 - 2.0, 0.0, (fine.y + wide.y) * 2.0 - 2.0, fine.b * 0.5 + wide.b * 0.5);`);

const GROUND = (low: boolean) => /* glsl */ `
  ${flat(low, '')}
  diffuseColor.rgb *= 1.0 + (rel.w - 0.5) * 0.34 - crack * 0.22;
  roughnessFactor = clamp(roughnessFactor + (rel.w - 0.6) * 0.3, 0.1, 1.0);
  normal = normalize(normal + mat3(viewMatrix) * rel.xyz * uScene.w * smoothstep(0.1, 0.5, roughnessFactor));
  float hollow = 1.0 - crack * 0.3;`;

const POOL = (low: boolean) => /* glsl */ `
  ${flat(low, ' + uFlow')}
  // The skin of the pool: scum in drifts, broken up at the shore.
  diffuseColor.rgb *= ${low ? '0.86 + rel.w * 0.28' : '0.74 + rel.w * 0.5'};
  diffuseColor.a *= smoothstep(0.0, 0.3, diffuseColor.a + (rel.w - 0.6) * 0.5);
  roughnessFactor = clamp(roughnessFactor + (rel.w - 0.5) * 0.4, 0.34, 1.0);
  normal = normalize(normal + mat3(viewMatrix) * rel.xyz * uScene.w);
  float hollow = 1.0;`;

/** Gives a standard material the sky and the relief of the phase. Keeps what the material already does to its shader. Returns the same material. */
export function asScenery(material: THREE.MeshStandardMaterial, kind: Kind, options: SceneryOptions): THREE.MeshStandardMaterial {
  const { low } = options, o = { ...DEFAULTS[kind], ...options };
  const own = material.onBeforeCompile, key = material.customProgramCacheKey();
  const uScene = { value: new THREE.Vector4(o.facet, o.dust, o.strata, o.bump) }, uShare = { value: o.sky }, uBase = { value: new THREE.Vector2(o.base, o.cap) };
  if (!low) reliefMap();
  material.onBeforeCompile = (shader, renderer) => {
    own.call(material, shader, renderer);
    Object.assign(shader.uniforms, sharedSky, { uScene, uShare, uBase, uDust, uFlow });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBuild; varying float vRise;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      vec4 buildAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        buildAt = instanceMatrix * buildAt;
      #endif
      vBuild = (modelMatrix * buildAt).xyz;
      #ifdef USE_INSTANCING
        vRise = (vBuild.y - instanceMatrix[3].y) / max(length(instanceMatrix[1].xyz), 1e-3);
      #else
        vRise = vBuild.y * 4.0 - 1.0;
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBuild; varying float vRise; uniform vec4 uScene; uniform vec3 uDust; uniform float uShare, uFlow; uniform vec2 uBase;\n${low ? RELIEF_NOISE : RELIEF_TEXTURE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${kind === 'rock' ? ROCK : kind === 'pool' ? POOL(low) : GROUND(low)}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= hollow; reflectedLight.indirectSpecular *= hollow;');
    // A pool is see-through: its alpha is its own. The rest is marked for the occlusion pass, as buildings are.
    if (!low && kind !== 'pool') shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.a = 0.0;');
    if (low) shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `#define SKY_GAIN uShare\n${ANALYTIC_SKY}`);
  };
  material.customProgramCacheKey = () => `scenery-1-${kind}-${low ? 'low' : 'high'}-${key}`;
  if (!low) joinSky(material, o.sky);
  return material;
}

/** Slow drift of the pools' skin, 0 while motion is reduced to a stop. */
export const uFlow = { value: 0 };

/** One smooth normal per corner where faces meet, for geometry that repeats its corners: the shader decides how much facet to keep. */
export function smoothNormals(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.computeVertexNormals();
  const p = geometry.attributes.position, n = geometry.attributes.normal, sums = new Map<string, THREE.Vector3>();
  const at = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = at(i), sum = sums.get(k) ?? new THREE.Vector3();
    sums.set(k, sum.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))));
  }
  for (const sum of sums.values()) sum.normalize();
  for (let i = 0; i < p.count; i++) { const s = sums.get(at(i))!; n.setXYZ(i, s.x, s.y, s.z); }
  return geometry;
}

/** Darkens the ground's own colours round the stones standing on it: the shade costs nothing per frame. */
export function shadeAround(ground: THREE.BufferGeometry, stones: readonly { x: number; z: number; r: number }[], strength = 0.5): void {
  const p = ground.attributes.position, c = ground.attributes.color as THREE.BufferAttribute, CELL = 3;
  const grid = new Map<string, { x: number; z: number; r: number }[]>();
  for (const s of stones) {
    const reach = s.r * 1.9;
    for (let i = Math.floor((s.x - reach) / CELL); i <= Math.floor((s.x + reach) / CELL); i++) for (let k = Math.floor((s.z - reach) / CELL); k <= Math.floor((s.z + reach) / CELL); k++) {
      const id = `${i},${k}`;
      grid.set(id, [...(grid.get(id) ?? []), s]);
    }
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let open = 1;
    for (const s of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const k = Math.max(0, 1 - Math.max(0, Math.hypot(x - s.x, z - s.z) / s.r - 0.75) / 1.15);
      open = Math.min(open, 1 - strength * k * k);
    }
    if (open < 1) c.setXYZ(i, c.getX(i) * open, c.getY(i) * open, c.getZ(i) * open);
  }
  c.needsUpdate = true;
}

/** A low irregular clump for moss: a coarse ball with its corners pushed about, so its outline is not a hexagon. */
export function clump(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 0), p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.95 + 0.38 * Math.sin(x * 7.3 + z * 4.1 + y * 2.7);
    p.setXYZ(i, x * k, y, z * k);
  }
  return smoothNormals(geometry);
}
