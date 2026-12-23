import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIFT, SWING } from './bugModels.ts';

type V3 = [number, number, number];

export interface ModelPart {
  hull: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
}

/**
 * Collects bevelled primitives into two merged geometries (lit hull + unlit HDR glow)
 * so an entire authored model costs at most two draw calls per animated part.
 */
export class Builder {
  private hulls: THREE.BufferGeometry[] = [];
  private glows: THREE.BufferGeometry[] = [];

  /** `bevels` false: plain boxes at a ninth of the triangles, for scenery seen too small to show a rounded edge. */
  constructor(private readonly bevels = true) {}

  add(geometry: THREE.BufferGeometry, color: number, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], glow = 0, scale: V3 = [1, 1, 1]): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    if (glow > 0) c.multiplyScalar(glow);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (glow > 0 ? this.glows : this.hulls).push(g);
    return this;
  }

  box(size: V3, color: number, pos?: V3, rot?: V3, bevel = 0.025, glow = 0): this {
    const radius = Math.min(bevel, Math.min(...size) * 0.45);
    const geometry = this.bevels && radius > 0.004 ? new RoundedBoxGeometry(size[0], size[1], size[2], 1, radius) : new THREE.BoxGeometry(...size);
    return this.add(geometry, color, pos, rot, glow);
  }

  cyl(rTop: number, rBottom: number, height: number, sides: number, color: number, pos?: V3, rot?: V3, glow = 0, open = false): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, height, sides, 1, open), color, pos, rot, glow);
  }

  torus(radius: number, tube: number, color: number, pos?: V3, rot: V3 = [Math.PI / 2, 0, 0], glow = 0, arc = Math.PI * 2, seg = 32): this {
    return this.add(new THREE.TorusGeometry(radius, tube, 6, seg, arc), color, pos, rot, glow);
  }

  orb(radius: number, color: number, pos?: V3, glow = 0, detail = 1, scale?: V3, rot?: V3): this {
    return this.add(new THREE.IcosahedronGeometry(radius, detail), color, pos, rot, glow, scale);
  }

  cone(radius: number, height: number, sides: number, color: number, pos?: V3, rot?: V3, glow = 0): this {
    return this.add(new THREE.ConeGeometry(radius, height, sides), color, pos, rot, glow);
  }

  /** Extruded side profile in the Z/Y plane, centred on X: used for angled armour plates. */
  wedge(profile: [number, number][], width: number, color: number, pos?: V3, rot?: V3, bevel = 0.015): this {
    const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, bevelOffset: -bevel,
    });
    geometry.translate(0, 0, -width / 2);
    geometry.rotateY(-Math.PI / 2);
    return this.add(geometry, color, pos, rot);
  }

  /** Repeats a callback around the Y axis. */
  radial(count: number, radius: number, fn: (x: number, z: number, angle: number) => void, offset = 0): this {
    for (let i = 0; i < count; i++) {
      const angle = offset + (i / count) * Math.PI * 2;
      fn(Math.sin(angle) * radius, Math.cos(angle) * radius, angle);
    }
    return this;
  }

  build(): ModelPart {
    const merge = (list: THREE.BufferGeometry[]) => {
      if (!list.length) return null;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      merged?.computeBoundingSphere();
      return merged;
    };
    const part = { hull: merge(this.hulls), glow: merge(this.glows) };
    this.hulls = [];
    this.glows = [];
    return part;
  }
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, srgb = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Panel lines, rivets and wear, used as roughness and bump variation. */
export function createPanelTexture(rng: () => number, srgb = false): THREE.CanvasTexture {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = srgb ? '#e8e8e8' : '#9a9a9a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const v = Math.floor((srgb ? 200 : 110) + rng() * (srgb ? 55 : 110));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      const w = 16 + rng() * 80, h = 8 + rng() * 52;
      const x = Math.floor(rng() * 16) * 16, y = Math.floor(rng() * 16) * 16;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = srgb ? 'rgba(30,34,44,0.45)' : 'rgba(20,20,20,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 220; i++) {
      const x = rng() * s, y = rng() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 18, y + (rng() - 0.5) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,40,40,0.7)';
    for (let i = 0; i < 90; i++) ctx.fillRect(Math.floor(rng() * 32) * 8 + 2, Math.floor(rng() * 32) * 8 + 2, 2, 2);
  }, srgb);
}

export interface Materials {
  hull: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
}

export function createMaterials(rng: () => number): Materials {
  const rough = createPanelTexture(rng);
  const albedo = createPanelTexture(rng, true);
  const hull = new THREE.MeshStandardMaterial({
    vertexColors: true, map: albedo, roughnessMap: rough, roughness: 0.72, metalness: 0.68,
  });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
  return { hull, glow, textures: [rough, albedo] };
}

/** Textured painted steel for the turrets. */
/**
 * `colourOnly` leaves the normal and ORM atlases out (the low tier's catalog divisions: four 3072x2048 sets would otherwise take about 160 MB of a
 * phone's GPU and eight more textures than the siege budget allows); the flat roughness and metalness stand in for the ORM map.
 */
export function createGearMaterial(maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }, colourOnly = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    // Lifted above 1 so olive paint stays readable on the dark pads.
    color: new THREE.Color(1.7, 1.66, 1.5), map: maps.color, normalMap: colourOnly ? null : maps.normal,
    roughnessMap: colourOnly ? null : maps.orm, metalnessMap: colourOnly ? null : maps.orm,
    roughness: colourOnly ? 0.75 : 0.9, metalness: colourOnly ? 0.25 : 0.28,
  });
}

/** Textured chitin for the bugs. A warm rim keeps dark shells readable against the dark lane. */
/** How every bug shell is lit, shared by their materials: free play keeps the painted shells and the ember rim; the campaign sets its own (campaignLooks.ts). */
export const SHELL_RIM = [0.18, 0.0612, 0.0108] as const;
export const shellLook = { uShell: { value: 1 }, uShellRim: { value: new THREE.Vector3(...SHELL_RIM) } };

const glsl = (n: number) => n.toFixed(4);
/** limbPose (bugModels.ts) in the vertex shader, for the jointed bugs. aGait: stride, wingbeat angle, and how far a dead bug has curled its legs in. */
const JOINTS = /* glsl */ `
attribute vec3 aHinge; attribute vec4 aLimb; attribute vec3 aGait; varying vec3 vEye;
vec3 jointTurn(vec3 v) {
  if (aLimb.w < 0.5) return v;
  float yaw = aLimb.x, lift, s = aGait.x + aLimb.y;
  if (aGait.z > 0.0) lift = aLimb.w > 1.5 && aLimb.w < 2.5 ? 0.05 : -0.75 * aGait.z;
  else if (aLimb.w < 1.5) { yaw += aLimb.z * sin(s) * ${glsl(SWING)}; lift = max(0.0, -cos(s)) * ${glsl(LIFT)}; }
  else if (aLimb.w < 2.5) lift = 0.22 + sin(aGait.y + aLimb.y) * 0.5;
  else { float up = max(0.0, sin(aGait.x * 0.5 + aLimb.y)); lift = up * up * up * 0.35; }
  float cl = cos(lift), sl = sin(lift), cy = cos(yaw), sy = sin(yaw);
  v = vec3(cl * v.x - sl * v.y, sl * v.x + cl * v.y, v.z);
  return vec3(cy * v.x + sy * v.z, v.y, cy * v.z - sy * v.x);
}`;

/** `joints`: for geometry made by bugModels.ts jointed(), whose legs move in the shader. */
export function createShellMaterial(
  maps: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; glow?: THREE.Texture },
  twoSided: boolean,
  joints = false,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: maps.color, normalMap: maps.normal, roughnessMap: maps.orm, metalnessMap: maps.orm,
    roughness: 0.85, metalness: 0.6, side: twoSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (maps.glow) {
    material.emissiveMap = maps.glow;
    material.emissive.setScalar(1);
    material.emissiveIntensity = 0.75;
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shellLook);
    if (joints) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${JOINTS}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = jointTurn(objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = aLimb.w < 0.0 ? aHinge : vec3(0.0);\nif (aLimb.w > 0.5) transformed = aHinge + jointTurn(transformed);');
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${joints ? 'varying vec3 vEye;' : ''} uniform float uShell; uniform vec3 uShellRim;`)
      // The campaign's night: the painted shell turns to near-black chitin that keeps only a trace of its own colour.
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      float paint = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      diffuseColor.rgb = mix(vec3(0.011, 0.010, 0.012) + paint * vec3(0.085, 0.078, 0.083), diffuseColor.rgb, uShell);`)
      // Chitin, not chrome: at night the shell keeps a dull sheen.
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= mix(0.12, 1.0, uShell); roughnessFactor = mix(clamp(roughnessFactor, 0.5, 0.85), roughnessFactor, uShell);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      float rimTerm = pow(max(0.0001, 1.0 - abs(dot(normal, normalize(vViewPosition + vec3(1e-5))))), 3.0);
      vec3 rimTint = vec3(1.0);
      #ifdef USE_INSTANCING_COLOR
        rimTint = vColor;
      #endif
      totalEmissiveRadiance += uShellRim * rimTint * rimTerm;
      ${joints ? 'if (vEye.r + vEye.g + vEye.b > 0.0) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vEye * rimTint; }' : ''}`);
  };
  material.customProgramCacheKey = () => joints ? 'bug-shell-2-joints' : 'bug-shell-2';
  return material;
}
