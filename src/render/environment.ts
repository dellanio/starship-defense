import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLS, ROWS, tileX, tileZ } from '../sim/map.ts';
import { FREE_LANE_MAP, type LaneMap, type PathPoint } from '../sim/laneMap.ts';
import { TERRAIN } from '../sim/dynamics.ts';
import * as siege from '../sim/siege/map.ts';
import { FREE_SIEGE_MAP, type SiegeMap } from '../sim/siege/siegeMap.ts';
import { LOOKS, type Look } from './looks.ts';
import type { CampaignLook, Night } from './campaignLooks.ts';
import { LANE_BOARD, SIEGE_BOARD, type Board } from './board.ts';
import { Builder, createGearMaterial, type Materials, type ModelPart } from './kit.ts';
import type { LandmarkArt } from './landmarks.ts';
import { groundHeight, noise2, outside, smoothstep } from './terrain.ts';
import { BIOMES, type BiomeHandle } from './biomes/index.ts';
import { asBuilding, ContactShade, STOREY, type Footprint } from './buildings.ts';
import { asScenery, shadeAround, smoothNormals, uFlow } from './sceneryLight.ts';
import { playable } from './scenery/scatter.ts';
import { windTime } from './scenery/wind.ts';

/** The frontier outpost: night desert, then either the trench lane with its base or the open siege field. See docs/art-direction.md. */

const PI = Math.PI;

/** Dusty horizon, shared by the sky and the distance fog so the terrain edge melts into it. */
export const HORIZON = new THREE.Color(0.062, 0.031, 0.022);

const CONCRETE = 0x716a5f;
const CONCRETE_DARK = 0x4a453e;
const OLIVE = 0x62663f;
const GUNMETAL = 0x34353a;
const BRASS = 0xb98f43;
const SANDBAG = 0x9a7c4e;
const CHITIN = 0x2c1a14;
const BONE = 0xa8946f;
const LAMP = 0xffc27a;
const WARNING = 0xffb02e;

/** A lumpy boulder: each corner of a coarse sphere pushed in or out, the same way for every face that shares it. */
function stone(size: number, seed: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(size, 1);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / size, y = position.getY(i) / size, z = position.getZ(i) / size;
    const push = 0.68 + 0.62 * noise2(x * 2.3 + y * 1.7 + seed, z * 2.3 - y * 1.1 + seed * 0.37);
    position.setXYZ(i, x * size * push, y * size * push, z * size * push);
  }
  return smoothNormals(geometry);
}

/** A prop split by surface: dull earth and concrete, painted metal, and lamps. */
interface Prop { matte: ModelPart; metal: ModelPart }

export class Environment {
  readonly group = new THREE.Group();
  /** Sky and far mesas, rendered once into a cube map by bakeBackdrop(). */
  private readonly backdrop = new THREE.Scene();
  private cube: THREE.WebGLCubeRenderTarget | null = null;
  private readonly time = { value: 0 };
  private readonly danger = { value: 0 };
  private readonly burrowPulse = { value: 0 };
  private readonly ampMarkers: THREE.Object3D[] = [];
  private readonly matte: THREE.MeshStandardMaterial;
  /** Stones big enough to shade the ground they stand on. */
  private readonly stones: { x: number; z: number; r: number }[] = [];
  private terrain: THREE.BufferGeometry | null = null;
  /** Concrete and painted metal of the constructions, lit and weathered as buildings (buildings.ts); made when first asked for. */
  private masonry: THREE.MeshStandardMaterial | null = null;
  private steelwork: THREE.MeshStandardMaterial | null = null;
  private readonly footprints: Footprint[] = [];
  private readonly beacon = new THREE.MeshBasicMaterial({ color: 0xff2a14 });
  private lamp: THREE.PointLight | null = null;
  readonly corePosition: THREE.Vector3;
  readonly portalPosition: THREE.Vector3;
  private readonly board: Board;
  private readonly look: Look;
  private readonly laneMap: LaneMap;
  private readonly siegeMap: SiegeMap;
  private readonly rock: number;
  private readonly rockDark: number;
  /** What the field holds, for the diagnostics and the tests. */
  readonly info: { burrows: number; rocks: number; landmark: string; [extra: string]: number | string } = { burrows: 0, rocks: 0, landmark: 'bunker' };
  /** The campaign look's own scenery (src/render/biomes/), if it has one. */
  private biome: BiomeHandle | null = null;
  /** The campaign landmark: its block stand-in until the Meshy model arrives (setLandmark). */
  private landmark: { group: THREE.Group; art: LandmarkArt | null; material: THREE.Material | null } | null = null;
  private disposed = false;
  /** Set for the campaign's looks: floodlit pools, relief in the ground, a rocky trench. */
  private readonly night: Night | null;
  /** Where the floodlights stand and what they light (view.ts owns the lights); empty in free play. */
  readonly floodSpots: { x: number; z: number; from: [number, number, number]; angle: number; power: number; color?: number }[] = [];
  /** The burrows as the massed horde sees them: where it goes in and which way it trails off. Lane: one per road; siege: N, E, S, W. */
  readonly mouths: { x: number; z: number; dx: number; dz: number }[] = [];
  /** Length of the lane route this field draws (0 for the siege field), for the diagnostics. */
  readonly drawnPath: number;
  private heat: { points: THREE.Points; base: Float32Array; drifting: boolean } | null = null;
  private bossStrip: THREE.Mesh | null = null;
  private readonly strip = { uFrom: { value: 0 }, uTo: { value: 0 }, uAmount: { value: 0 }, uPulse: { value: 1 } };
  /** How many points of the route are lit by the Ram's warning, 0 while it is off: for the diagnostics. */
  bossStripLit = 0;

  constructor(private readonly materials: Materials, private readonly rng: () => number, private readonly lowQuality: boolean,
    layout: 'lane' | 'siege' = 'lane', look: Look = LOOKS.aurora, map?: LaneMap | SiegeMap) {
    this.board = layout === 'lane' ? LANE_BOARD : SIEGE_BOARD;
    // A landmark placed for the siege's camera would stand before the lane's: there it moves to the far side.
    this.matte = asScenery(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }), 'rock', { low: lowQuality, dust: 0.5 });
    this.look = layout === 'lane' && look.place && look.place.z > 0 ? { ...look, place: { ...look.place, z: -look.place.z - 2.5 } } : look;
    this.night = (look as Partial<CampaignLook>).night ?? null;
    this.rock = look.rocks.tone;
    this.rockDark = look.rocks.dark;
    this.laneMap = layout === 'lane' && map ? map as LaneMap : FREE_LANE_MAP;
    this.siegeMap = layout === 'siege' && map ? map as SiegeMap : FREE_SIEGE_MAP;
    this.drawnPath = layout === 'lane' ? this.laneMap.pathLength : 0;
    const w = this.laneMap.waypoints;
    this.corePosition = new THREE.Vector3(tileX(w[w.length - 1][0]) + 0.75, 0.75, tileZ(w[w.length - 1][1]));
    this.portalPosition = new THREE.Vector3(tileX(0) - 0.75, 0.45, tileZ(w[0][1]));
    this.createSky();
    this.createTerrain();
    if (layout === 'lane') {
      this.createPads();
      this.createLane();
      this.createGroundRules();
      this.createBossStrip();
      this.createStructures();
      this.createBase();
      this.createBurrow(this.portalPosition.x, this.portalPosition.z, 0);
    } else this.createSiegeField();
    this.createRocks();
    if (this.night) { this.placeNight(layout); this.createRelief(layout); }
    this.info.landmark = this.look.landmark;
    if (this.look.place) this.info.landmarkModel = 'block';
    this.createLandmark();
    this.createPonds();
    this.createWeather();
    const biome = BIOMES[look.id];
    if (biome) {
      const map = layout === 'lane' ? this.laneMap : this.siegeMap;
      this.biome = biome({ group: this.group, backdrop: this.backdrop, look, layout, map, board: this.board, rng, low: lowQuality, materials, blocked: playable(layout, map) });
      Object.assign(this.info, this.biome.info);
    }
    this.createContactShade();
    if (this.terrain) shadeAround(this.terrain, this.stones);
  }

  private part(part: ModelPart, hull: THREE.Material = this.materials.hull, shadows = true, parent: THREE.Object3D = this.group): THREE.Group {
    const g = new THREE.Group();
    if (part.hull) {
      const mesh = new THREE.Mesh(part.hull, hull);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    if (part.glow) g.add(new THREE.Mesh(part.glow, this.materials.glow));
    parent.add(g);
    return g;
  }

  private createSky(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(180, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: {
          uHorizon: { value: new THREE.Color(...this.look.sky.horizon) },
          uLow: { value: new THREE.Vector3(...this.look.sky.low) },
          uZenith: { value: new THREE.Vector3(...this.look.sky.zenith) },
          uBand: { value: new THREE.Vector3(...this.look.sky.band) },
          uStars: { value: this.look.sky.stars },
          uSun: { value: new THREE.Vector4(...(this.look.sky.sun?.dir ?? [0, 1, 0]), this.look.sky.sun?.size ?? 0) },
          uSunColor: { value: new THREE.Vector3(...(this.look.sky.sun?.color ?? [0, 0, 0])) },
          uMoonA: { value: new THREE.Vector4(...(this.look.sky.moons[0]?.dir ?? [0, 1, 0]), this.look.sky.moons[0]?.size ?? 0) },
          uMoonAT: { value: new THREE.Vector3(...(this.look.sky.moons[0]?.tone ?? [0, 0, 0])) },
          uMoonB: { value: new THREE.Vector4(...(this.look.sky.moons[1]?.dir ?? [0, 1, 0]), this.look.sky.moons[1]?.size ?? 0) },
          uMoonBT: { value: new THREE.Vector3(...(this.look.sky.moons[1]?.tone ?? [0, 0, 0])) },
        },
        defines: this.lowQuality ? { LOW: 1 } : {},
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uHorizon, uLow, uZenith, uBand, uSunColor, uMoonAT, uMoonBT; uniform vec4 uSun, uMoonA, uMoonB; uniform float uStars; varying vec3 vDir;
          float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float noise(vec3 x) {
            vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
          }
          vec3 moon(vec3 d, vec3 at, float size, vec3 tone) {
            float r = length(d - normalize(at)) / size;
            float disc = 1.0 - smoothstep(0.93, 1.0, r);
            float craters = noise(d * 70.0) * 0.6 + noise(d * 160.0) * 0.4;
            vec3 face = tone * (0.55 + 0.6 * craters) * (1.0 - 0.35 * smoothstep(0.4, 1.0, r));
            return face * disc + tone * 0.09 * exp(-r * 1.6) * (1.0 - disc);
          }
          void main() {
            vec3 d = normalize(vDir);
            float up = max(d.y, 0.0);
            vec3 color = mix(uHorizon, uLow, smoothstep(0.0, 0.22, up));
            color = mix(color, uZenith, smoothstep(0.22, 0.75, up));
            // Wind-blown dust bands near the horizon.
            float band = noise(vec3(d.x * 3.0, d.y * 26.0, d.z * 3.0));
            color += uBand * band * (1.0 - smoothstep(0.02, 0.2, up));
            vec3 cell = floor(d * 190.0);
            float s = hash(cell);
            float starCut = 1.0 - 0.014 * uStars;
            if (uStars > 0.0 && s > starCut) {
              vec3 f = fract(d * 190.0) - 0.5;
              color += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.68), hash(cell + 7.0)) * smoothstep(0.34, 0.0, length(f)) * (s - starCut) * 105.0 * smoothstep(0.04, 0.25, up);
            }
            if (uMoonA.w > 0.0) color += moon(d, uMoonA.xyz, uMoonA.w, uMoonAT);
            if (uMoonB.w > 0.0) color += moon(d, uMoonB.xyz, uMoonB.w, uMoonBT);
            if (uSun.w > 0.0) {
              float r = length(d - normalize(uSun.xyz)) / uSun.w;
              color += uSunColor * ((1.0 - smoothstep(0.9, 1.0, r)) * 2.2 + exp(-r * 0.9) * 0.35);
            }
            gl_FragColor = vec4(color, 1.0);
          }`,
      }),
    );
    sky.renderOrder = -10;
    this.backdrop.add(sky);

    // Flat-topped mesas ringing the basin.
    const mesas = new THREE.CylinderGeometry(120, 120, 1, 360, 1, true);
    const position = mesas.attributes.position;
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const a = Math.atan2(position.getZ(i), position.getX(i));
      const top = position.getY(i) > 0;
      const broad = noise2(Math.cos(a) * 5 + 11, Math.sin(a) * 5 + 4);
      const step = Math.floor(noise2(Math.cos(a) * 17 + 2, Math.sin(a) * 17 + 9) * 4) / 4;
      const rim = this.look.backdrop === 'salt' ? 1.5 + smoothstep(0.4, 0.7, broad) * 4.5 + step * 1.5
        : this.look.backdrop === 'canyon' ? 5 + smoothstep(0.25, 0.6, broad) * 11 + step * 7
        // A campaign biome draws its own horizon on top: the ring stays a low, soft bank.
        : this.look.backdrop === 'biome' ? 0.8 + smoothstep(0.3, 0.7, broad) * 2.2
        : 3 + smoothstep(0.35, 0.65, broad) * 9 + step * 4;
      position.setY(i, top ? rim : -14);
      colors.set(top ? this.look.sky.far : this.look.sky.horizon, i * 3);
    }
    mesas.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.backdrop.add(new THREE.Mesh(mesas, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  }

  /** Sky and horizon, for whoever needs them as light. */
  get sky(): THREE.Object3D { return this.backdrop; }

  private get wall(): THREE.MeshStandardMaterial {
    return this.masonry ??= asBuilding(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), 'concrete', { low: this.lowQuality });
  }

  private get steel(): THREE.MeshStandardMaterial {
    if (this.steelwork) return this.steelwork;
    return this.steelwork = asBuilding(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), 'metal', { low: this.lowQuality });
  }

  /** The shade every building throws on the ground it stands on, in one draw call. */
  private createContactShade(): void {
    if (!this.footprints.length) return;
    const shade = new ContactShade(this.footprints.length);
    for (const foot of this.footprints) shade.add(foot);
    shade.end();
    this.group.add(shade.mesh);
  }

  bakeBackdrop(renderer: THREE.WebGLRenderer): THREE.CubeTexture {
    this.cube ??= new THREE.WebGLCubeRenderTarget(this.lowQuality ? 768 : 1280, { type: THREE.HalfFloatType });
    // Taken from just above the sand, so the horizon sits where the terrain ends.
    const camera = new THREE.CubeCamera(0.5, 420, this.cube);
    camera.position.set(0, 3, 0);
    camera.update(renderer, this.backdrop);
    return this.cube.texture;
  }

  private createTerrain(): void {
    const sx = this.lowQuality ? 96 : 150, sz = this.lowQuality ? 76 : 120;
    const geometry = new THREE.PlaneGeometry(2, 2, sx, sz).rotateX(-PI / 2);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);
    const salt = this.look.backdrop === 'salt';
    const wet = this.look.wet ?? 0;
    const paved = this.look.paved ?? 0;
    const cells = this.look.cells ?? 0;
    const sand = new THREE.Color(this.look.ground.sand), rust = new THREE.Color(this.look.ground.rust), pale = new THREE.Color(this.look.ground.pale), packed = new THREE.Color(this.look.ground.trodden);
    const color = new THREE.Color();
    // Vertices crowd towards the board and spread out into the distance.
    const spread = (u: number, reach: number) => Math.sign(u) * (Math.abs(u) * 0.28 + Math.abs(u) ** 2.4 * 0.72) * reach;
    for (let i = 0; i < position.count; i++) {
      const x = spread(position.getX(i), 85), z = spread(position.getZ(i), 70);
      const h = groundHeight(x, z, this.board);
      position.setXYZ(i, x, h - 0.03, z);
      color.copy(rust).lerp(sand, smoothstep(0.3, 0.7, noise2(x * 0.22 + 5, z * 0.22 + 1) * 0.65 + noise2(x * 0.75, z * 0.75) * 0.35));
      color.lerp(pale, smoothstep(0.9, 3.4, h) * noise2(x * 0.5, z * 0.5) * 0.8);
      // Boots and treads have packed the ground inside the position.
      const worn = 1 - smoothstep(-0.2, 2.4, outside(x, z, this.board) + (noise2(x * 0.8, z * 0.8) - 0.5) * 2);
      color.lerp(packed, worn * (wet ? 0.6 : 0.85)).multiplyScalar(0.9 + noise2(x * 1.7 + 9, z * 1.7 + 3) * 0.22);
      color.toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSand;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          varying vec3 vSand;
          float grit(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
          float soft(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(grit(i), grit(i + vec2(1, 0)), f.x), mix(grit(i + vec2(0, 1)), grit(i + vec2(1, 1)), f.x), f.y);
          }`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          float grain = soft(vSand.xz * 11.0) * 0.55 + soft(vSand.xz * 2.6) * 0.45;
          float ripple = sin((vSand.x + soft(vSand.xz * 0.7) * 2.2) * 6.5 + vSand.z * 2.0);
          diffuseColor.rgb *= 0.8 + grain * 0.42 + ripple * 0.05 * smoothstep(0.05, 0.6, vSand.y);
          ${salt && !this.lowQuality ? 'diffuseColor.rgb *= 1.0 - cracks(vSand.xz * 0.5) * 0.3;' : ''}
          ${cells ? `// Living floor: the swarm's resin set in cells, dark veins between them (the same seams as the salt, closer and darker).
          diffuseColor.rgb *= 1.0 - cracks(vSand.xz * 0.9) * ${(0.5 * cells).toFixed(2)};` : ''}
          ${paved ? `// Plaza paving: slabs of three tiles whose seams run on the tile edges, each a slightly different tone, some torn up to bare earth.
          vec2 slab = (vSand.xz + 0.5) / 3.0;
          vec2 slabId = floor(slab), slabF = fract(slab);
          float seam = 1.0 - smoothstep(0.0, 0.02, min(min(slabF.x, 1.0 - slabF.x), min(slabF.y, 1.0 - slabF.y)));
          float torn = step(0.74, grit(slabId + 17.0));
          float paving = ${paved.toFixed(2)} * (1.0 - torn);
          diffuseColor.rgb *= mix(1.0, (0.9 + grit(slabId) * 0.18) * (1.0 - seam * 0.5), paving);
          diffuseColor.rgb *= 1.0 - torn * ${paved.toFixed(2)} * 0.22;` : ''}
          ${wet ? `float wetness = soft(vSand.xz * 0.3) * 0.7 + soft(vSand.xz * 1.3) * 0.3;
          float puddle = smoothstep(0.615, 0.645, wetness) * ${wet.toFixed(2)};
          // Dark soaked mud rings the water; the water itself, seen from above, is the pale sky.
          diffuseColor.rgb *= 1.0 - (smoothstep(0.53, 0.615, wetness) - puddle) * 0.5 * ${wet.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${this.look.sky.horizon.map((c, i) => (c * (i === 0 ? 0.42 : 0.5)).toFixed(3)).join(', ')}), puddle * 0.9);` : ''}`);
      // Standing water is smooth: it takes the sky where the mud is matte.
      if (wet) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n          roughnessFactor = mix(roughnessFactor, 0.16, puddle);');
      if ((salt && !this.lowQuality) || cells) {
        // Dried salt splits into polygons: the distance between the nearest and second nearest cell point draws the seams.
        shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vSand;', /* glsl */ `varying vec3 vSand;
          vec2 cell(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
          float cracks(vec2 p) {
            vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y));
              float d = length(g + cell(i + g) - f);
              if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            return 1.0 - smoothstep(0.0, 0.09, d2 - d1);
          }`);
      }
    };
    const relief = this.night && !this.lowQuality ? this.night.relief : 0;
    if (relief) {
      const base = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        base.call(material, shader, renderer);
        // Relief from the same noise as the colour: ridges and pits that catch the floodlights, deepest away from the packed ground.
        shader.fragmentShader = shader.fragmentShader
          .replace('float soft(vec2 p) {', 'float ground(vec2 p);\n          float soft(vec2 p) {')
          .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          vec2 at = vSand.xz; float h0 = ground(at);
          vec2 slope = vec2(ground(at + vec2(0.06, 0.0)) - h0, ground(at + vec2(0.0, 0.06)) - h0) / 0.06;
          normal = normalize(normal - ${relief.toFixed(2)} * (slope.x * viewMatrix[0].xyz + slope.y * viewMatrix[2].xyz));`)
          .replace('void main() {', /* glsl */ `float ground(vec2 p) {
            vec2 w = p + vec2(soft(p * 1.7), soft(p * 1.7 + 31.0)) * 0.9;
            return soft(w * 0.8) * 0.30 + soft(w * 2.1 + 7.0) * 0.13 + soft(p * 5.3) * 0.055 + soft(p * 13.0) * 0.03;
          }
          void main() {`)
          .replace('float grain = ', 'diffuseColor.rgb *= 0.6 + 0.62 * smoothstep(0.1, 0.4, ground(vSand.xz));\n          float grain = ');
      };
    }
    material.customProgramCacheKey = () => (relief ? `relief-${relief}-` : '') + (salt ? 'salt-flats' : wet || paved || cells ? `wet-ground-${wet}-paved-${paved}-cells-${cells}` : 'desert-sand');
    asScenery(material, 'ground', { low: this.lowQuality });
    this.terrain = geometry;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Bolted steel plates mark where an emplacement may be built. */
  private createPads(): void {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.materials.textures[1], roughness: 0.74, metalness: 0.42 });
    const plate = (b: Builder) => {
      b.box([0.86, 0.05, 0.86], 0x3f423a, [0, -0.006, 0], [0, 0, 0], 0);
      b.box([0.66, 0.012, 0.66], 0x555a4e, [0, 0.024, 0], [0, 0, 0], 0);
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        b.box([0.17, 0.008, 0.045], 0x9c8748, [x * 0.325, 0.023, z * 0.385], [0, 0, 0], 0);
        b.box([0.045, 0.008, 0.17], 0x9c8748, [x * 0.385, 0.023, z * 0.325], [0, 0, 0], 0);
        b.cyl(0.024, 0.028, 0.016, 6, 0x1c1c18, [x * 0.25, 0.034, z * 0.25]);
      }
      b.box([0.16, 0.006, 0.02], 0x26271f, [0, 0.032, 0], [0, 0, 0], 0);
      b.box([0.02, 0.006, 0.16], 0x26271f, [0, 0.032, 0], [0, 0, 0], 0);
    };
    const pad = new Builder(!this.lowQuality);
    plate(pad);
    const geometry = pad.build().hull!;
    const pads: [number, number][] = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (this.laneMap.tileType(c, r) === 'pad') pads.push([c, r]);
    const mesh = new THREE.InstancedMesh(geometry, material, pads.length);
    const m = new THREE.Matrix4(), color = new THREE.Color();
    pads.forEach(([c, r], i) => {
      mesh.setMatrixAt(i, m.makeRotationY(Math.floor((c * 7 + r * 3) % 4) * (PI / 2)).setPosition(tileX(c), 0, tileZ(r)));
      // Some plates carry more sand than others.
      const dust = ((c * 13 + r * 29) % 7) / 7;
      mesh.setColorAt(i, color.setRGB(0.9 + dust * 0.3, 0.88 + dust * 0.18, 0.86 + dust * 0.06));
    });
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // High ground: a concrete ledge with the plate on top, a ramp up one side and a range mast at a corner.
    if (this.laneMap.high.length) {
      const ledge = new Builder(!this.lowQuality);
      ledge.box([0.98, TERRAIN.lift, 0.98], CONCRETE, [0, TERRAIN.lift / 2, 0], [0, 0, 0], 0.03);
      ledge.box([1.06, 0.05, 1.06], CONCRETE_DARK, [0, 0.025, 0], [0, 0, 0], 0.02);
      for (const s of [-1, 1]) ledge.box([0.98, 0.03, 0.07], WARNING, [0, TERRAIN.lift + 0.005, s * 0.455], [0, 0, 0], 0);
      ledge.box([0.3, 0.03, 0.4], CONCRETE_DARK, [-0.62, TERRAIN.lift * 0.45, 0], [0, 0, 0.42], 0.01);
      ledge.cyl(0.022, 0.028, 0.95, 6, 0x2a2c24, [0.43, TERRAIN.lift + 0.475, -0.43]);
      ledge.box([0.2, 0.11, 0.012], WARNING, [0.33, TERRAIN.lift + 0.87, -0.43], [0, 0, 0], 0);
      const ledgePart = ledge.build();
      const top = new Builder(!this.lowQuality);
      plate(top);
      const topPart = top.build();
      this.part(this.bake(this.laneMap.high.flatMap(([c, r]) => [
        { part: ledgePart, matrix: new THREE.Matrix4().makeTranslation(tileX(c), 0, tileZ(r)) },
        { part: topPart, matrix: new THREE.Matrix4().makeTranslation(tileX(c), TERRAIN.lift, tileZ(r)) },
      ])), material, true);
      for (const part of [ledgePart, topPart]) { part.hull?.dispose(); part.glow?.dispose(); }
    }

    // Damage-boost tiles are ammunition dumps with a hazard ring.
    const amp = new Builder(!this.lowQuality);
    plate(amp);
    amp.torus(0.36, 0.024, WARNING, [0, 0.036, 0], undefined, 1.25, PI * 2, 6);
    const ampPart = amp.build();
    const crates = new Builder(!this.lowQuality);
    for (const [x, y, z, yaw] of [[-0.12, 0.09, -0.06, 0.2], [0.13, 0.09, 0.05, -0.35], [0, 0.23, 0, 0.55]]) {
      crates.box([0.24, 0.13, 0.17], OLIVE, [x, y, z], [0, yaw, 0], 0.012);
      crates.box([0.245, 0.025, 0.175], BRASS, [x, y + 0.025, z], [0, yaw, 0], 0);
    }
    crates.box([0.05, 0.05, 0.05], WARNING, [0, 0.33, 0], [0, 0.55, 0], 0, 2.2);
    const cratePart = crates.build();
    this.part(this.bake(this.laneMap.amps.map(([c, r]) => ({ part: ampPart, matrix: new THREE.Matrix4().makeTranslation(tileX(c), 0, tileZ(r)) }))), material, false);
    ampPart.hull?.dispose();
    ampPart.glow?.dispose();
    for (const [c, r] of this.laneMap.amps) {
      const marker = this.part({ hull: cratePart.hull, glow: cratePart.glow }, this.materials.hull, false);
      marker.position.set(tileX(c), 0, tileZ(r));
      marker.userData.tile = `${c},${r}`;
      this.ampMarkers.push(marker);
    }
  }

  /** Hides ammunition crates under placed towers. */
  setOccupied(occupied: Set<string>): void {
    for (const marker of this.ampMarkers) marker.visible = !occupied.has(marker.userData.tile as string);
  }

  /** A strip following the lane, with one vertex per cross-section point. */
  private ribbon(section: [offset: number, height: number][], PATH: PathPoint[] = this.laneMap.path): THREE.BufferGeometry {
    const positions: number[] = [], uvs: number[] = [], index: number[] = [];
    const n = section.length;
    PATH.forEach((p, i) => {
      const a = PATH[Math.max(0, i - 1)], c = PATH[Math.min(PATH.length - 1, i + 1)];
      const length = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      const nx = -(c.z - a.z) / length, nz = (c.x - a.x) / length;
      section.forEach(([offset, height], k) => {
        // Berm crests wander a little so the trench does not look extruded.
        const wobble = height > 0.02 ? (noise2(p.d * 3.1, offset * 9) - 0.5) * 0.06 : 0;
        positions.push(p.x + nx * (offset + wobble * 0.5), height + wobble * 0.4, p.z + nz * (offset + wobble * 0.5));
        uvs.push(k / (n - 1), p.d);
      });
      if (i) for (let k = 0; k < n - 1; k++) {
        const u = (i - 1) * n + k, v = i * n + k;
        index.push(u, v, u + 1, u + 1, v, v + 1);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Every road of the stage, each stretch once (a second trail is drawn up to where it joins the main one), and a burrow at each extra entry. */
  private createLane(): void {
    this.laneMap.roads.forEach((road, i) => {
      this.createRoad(road);
      // A trail that starts under a roof comes out of its shed, not out of a burrow.
      if (i > 0 && road.length > 1 && !this.laneMap.covered(road[1].x, road[1].z)) this.createBurrow(road[0].x - 0.15, road[0].z, 0);
    });
  }

  private createRoad(road: PathPoint[]): void {
    // The trodden lane is the lightest ground, so the dark shells stand out on it.
    const earth = asScenery(new THREE.MeshStandardMaterial({ color: this.look.road?.bed ?? 0x8c6544, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'ground', { low: this.lowQuality, bump: 0.3 });
    const bed = new THREE.Mesh(this.ribbon([[-0.46, 0.004], [0, 0.002], [0.46, 0.004]], road), earth);
    bed.receiveShadow = true;
    this.group.add(bed);
    const bank = asScenery(new THREE.MeshStandardMaterial({ color: this.look.road?.bank ?? 0x5c3420, roughness: 1, metalness: 0, side: THREE.DoubleSide }), 'ground', { low: this.lowQuality, bump: 0.7 });
    for (const side of [-1, 1]) {
      const berm = new THREE.Mesh(this.ribbon([[side * 0.43, 0.003], [side * 0.495, 0.075], [side * 0.575, -0.02]], road), bank);
      berm.receiveShadow = true;
      this.group.add(berm);
    }
    // Claw scratches in the dirt and faded paint arrows that point the way the swarm walks.
    const marks = new THREE.Mesh(this.ribbon([[-0.42, 0.012], [0.42, 0.012]], road), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.time, uLength: { value: road[road.length - 1].d }, uDanger: this.danger },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uLength; uniform float uDanger; varying vec2 vUv;
        float grit(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          float side = abs(vUv.x - 0.5) * 2.0;
          vec2 cell = vec2(vUv.x * 7.0, vUv.y * 5.0);
          vec2 f = fract(cell) - 0.5;
          float seed = grit(floor(cell));
          float scratch = (1.0 - smoothstep(0.02, 0.09, abs(f.x + f.y * (seed - 0.5) * 1.6))) * step(0.55, seed) * (1.0 - smoothstep(0.25, 0.45, abs(f.y)));
          float chevron = fract(vUv.y * 0.8 - uTime * 0.35 + side * 0.28);
          float arrow = smoothstep(0.0, 0.05, chevron) * (1.0 - smoothstep(0.09, 0.15, chevron)) * (1.0 - smoothstep(0.2, 0.42, side));
          arrow *= 0.65 + 0.35 * grit(floor(vUv * vec2(40.0, 30.0)));
          vec3 paint = mix(vec3(0.82, 0.68, 0.42), vec3(1.0, 0.04, 0.01), uDanger);
          vec3 color = mix(vec3(0.03, 0.014, 0.006), paint, step(0.001, arrow));
          float alpha = max(scratch * 0.6, arrow * (0.5 + uDanger * 0.4));
          alpha = max(alpha, uDanger * 0.12);
          if (uDanger > 0.001 && arrow <= 0.001 && scratch <= 0.001) color = paint;
          gl_FragColor = vec4(color, alpha * smoothstep(0.0, 0.6, vUv.y) * (1.0 - smoothstep(uLength - 0.6, uLength, vUv.y)));
        }`,
    }));
    this.group.add(marks);
  }

  /** The stretch the Ram is about to run, painted on the lane: amber chevrons that pulse and slide towards the bend. */
  private createBossStrip(): void {
    const mesh = new THREE.Mesh(this.ribbon([[-0.5, 0.02], [0.5, 0.02]]), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...this.strip, uTime: this.time },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uFrom, uTo, uAmount, uPulse, uTime; varying vec2 vUv;
        void main() {
          float inside = step(uFrom, vUv.y) * (1.0 - step(uTo, vUv.y));
          float side = abs(vUv.x - 0.5) * 2.0;
          float chevron = fract(vUv.y * 1.6 - uTime * 1.6 * uPulse + side * 0.4);
          float arrow = smoothstep(0.0, 0.08, chevron) * (1.0 - smoothstep(0.3, 0.45, chevron));
          float edge = smoothstep(0.78, 0.9, side);
          float beat = mix(0.85, 0.55 + 0.45 * sin(uTime * 9.0), uPulse);
          vec3 amber = mix(vec3(1.0, 0.5, 0.08), vec3(1.0, 0.8, 0.3), arrow);
          float alpha = inside * uAmount * beat * (0.28 + arrow * 0.5 + edge * 0.35);
          gl_FragColor = vec4(amber, alpha);
        }`,
    }));
    mesh.visible = false;
    mesh.renderOrder = 2;
    this.bossStrip = mesh;
    this.group.add(mesh);
  }

  /** Lights the route from one path distance to another; amount fades it in and out, pulse is off for reduced motion. */
  setBossStrip(from: number, to: number, amount: number, pulse: boolean): void {
    this.strip.uFrom.value = from;
    this.strip.uTo.value = to;
    this.strip.uAmount.value = amount;
    this.strip.uPulse.value = pulse ? 1 : 0;
    const on = !!this.bossStrip && amount > 0.01;
    if (this.bossStrip) this.bossStrip.visible = on;
    let lit = 0;
    if (on) for (const p of this.laneMap.path) if (p.d >= from && p.d <= to) lit++;
    this.bossStripLit = on ? lit + 1 : 0;
  }

  /** What the ground of a redesigned lane phase adds to the road: shed roofs over the covered tiles, a sheet of ice, the lava vents. */
  private createGroundRules(): void {
    const map = this.laneMap;
    if (map.cover.length) {
      // One bay of shed per covered tile: corrugated roof on four posts, open along the road so the bugs walk through and vanish under it.
      const steel = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.materials.textures[1], roughness: 0.8, metalness: 0.35 });
      const bay = new Builder(!this.lowQuality);
      bay.box([1.04, 0.05, 1.3], 0x4a4f3c, [0, 0.74, 0], [0, 0, 0], 0.01);
      for (let i = -3; i <= 3; i++) bay.box([1.04, 0.03, 0.05], 0x3a3e30, [0, 0.78, i * 0.2], [0, 0, 0], 0);
      for (const z of [-0.62, 0.62]) {
        bay.box([1.04, 0.5, 0.05], 0x565a47, [0, 0.49, z], [0, 0, 0], 0);
        for (const x of [-0.47, 0.47]) bay.box([0.07, 0.74, 0.07], 0x2c2e26, [x, 0.37, z], [0, 0, 0], 0);
      }
      bay.box([1.04, 0.035, 0.09], WARNING, [0, 0.725, 0.66], [0, 0, 0], 0);
      const part = bay.build();
      const horizontal = ([c, r]: [number, number]) => map.tileType(c - 1, r) === 'path' || map.tileType(c + 1, r) === 'path';
      this.part(this.bake(map.cover.map(([c, r]) => ({
        part, matrix: new THREE.Matrix4().makeRotationY(horizontal([c, r]) ? 0 : PI / 2).setPosition(tileX(c), 0, tileZ(r)),
      }))), steel, true);
      part.hull?.dispose(); part.glow?.dispose();
    }
    if (map.ice.length) {
      // A pale, glossy sheet over the road: wider than the bed, so the banks are frozen too.
      const ice = new THREE.MeshStandardMaterial({ color: 0xa6cbe4, roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.7, depthWrite: false });
      const sheet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-PI / 2), ice, map.ice.length);
      const m = new THREE.Matrix4();
      map.ice.forEach(([c, r], i) => sheet.setMatrixAt(i, m.makeTranslation(tileX(c), 0.085, tileZ(r))));
      sheet.receiveShadow = true;
      sheet.renderOrder = 1;
      this.group.add(sheet);
    }
    if (map.vents.length) {
      // A cracked cone of dark rock with embers in its throat; the ring that shows its reach is drawn by the view while it burns.
      const rock = this.matte;
      const vent = new Builder(!this.lowQuality);
      vent.cyl(0.2, 0.46, 0.22, 7, 0x2a2420, [0, 0.11, 0]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.4;
        vent.box([0.2, 0.12, 0.16], 0x1e1a17, [Math.cos(a) * 0.38, 0.05, Math.sin(a) * 0.38], [0, a, 0.3], 0.02);
      }
      const part = vent.build();
      this.part(this.bake(map.vents.map(([c, r]) => ({ part, matrix: new THREE.Matrix4().makeTranslation(tileX(c), 0, tileZ(r)) }))), rock, true);
      part.hull?.dispose(); part.glow?.dispose();
      const ember = new THREE.MeshStandardMaterial({ color: 0x3a1408, emissive: 0xd8501a, emissiveIntensity: 0.9, roughness: 0.9 });
      const throat = new THREE.InstancedMesh(new THREE.CircleGeometry(0.19, 10).rotateX(-PI / 2), ember, map.vents.length);
      const m = new THREE.Matrix4();
      map.vents.forEach(([c, r], i) => throat.setMatrixAt(i, m.makeTranslation(tileX(c), 0.225, tileZ(r))));
      this.group.add(throat);
    }
  }

  /** Merges placed copies of static props so each surface costs one draw call. */
  private bake(items: { part: ModelPart; matrix: THREE.Matrix4 }[]): ModelPart {
    const merge = (key: 'hull' | 'glow') => {
      const list = items.flatMap(({ part, matrix }) => (part[key] ? [part[key]!.clone().applyMatrix4(matrix)] : []));
      if (!list.length) return null;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      return merged;
    };
    return { hull: merge('hull'), glow: merge('glow') };
  }

  private placeProps(items: { prop: Prop; matrix: THREE.Matrix4 }[]): void {
    for (const surface of ['matte', 'metal'] as const) {
      const baked = this.bake(items.map(({ prop, matrix }) => ({ part: prop[surface], matrix })));
      this.part(baked, surface === 'matte' ? this.matte : this.materials.hull);
    }
    const parts = new Set(items.flatMap(({ prop }) => [prop.matte.hull, prop.matte.glow, prop.metal.hull, prop.metal.glow]));
    for (const geometry of parts) geometry?.dispose();
  }

  private sandbag(b: Builder, x: number, y: number, z: number, yaw: number): void {
    b.box([0.25, 0.085, 0.13], SANDBAG, [x, y, z], [0, yaw, 0], 0.038);
  }

  private boulder(b: Builder, x: number, y: number, z: number, size: number, tone = this.rock): void {
    b.add(stone(size, this.rng() * 90), tone, [x, y, z], [this.rng() * PI, this.rng() * PI, this.rng() * PI], 0,
      [1, 0.65 + this.rng() * 0.45, 0.8 + this.rng() * 0.4]);
  }

  private createStructures(): void {
    const prop = (build: (matte: Builder, metal: Builder) => void): Prop => {
      const matte = new Builder(!this.lowQuality), metal = new Builder(!this.lowQuality);
      build(matte, metal);
      return { matte: matte.build(), metal: metal.build() };
    };
    const variants: (() => Prop)[] = [
      // Sandbag post with supplies.
      () => prop((matte, metal) => {
        for (let layer = 0; layer < 2; layer++) {
          for (let i = 0; i < 9 - layer; i++) {
            const a = ((i + layer * 0.5) / 10) * PI * 2;
            this.sandbag(matte, Math.sin(a) * 0.32, 0.045 + layer * 0.08, Math.cos(a) * 0.32, a);
          }
        }
        metal.box([0.24, 0.15, 0.18], OLIVE, [-0.05, 0.075, 0.02], [0, 0.4, 0], 0.012);
        metal.cyl(0.07, 0.07, 0.2, 8, GUNMETAL, [0.14, 0.1, -0.08]);
      }),
      // Fuel drums on a pallet.
      () => prop((matte, metal) => {
        matte.box([0.72, 0.05, 0.6], 0x5c4026, [0, 0.025, 0], [0, 0, 0], 0);
        for (const [x, z, tone] of [[-0.17, -0.1, OLIVE], [0.13, -0.12, 0x7a3b22], [-0.04, 0.16, OLIVE]] as const) {
          metal.cyl(0.13, 0.13, 0.36, 10, tone, [x, 0.23, z]);
          for (const y of [0.12, 0.34]) metal.torus(0.133, 0.011, GUNMETAL, [x, y, z]);
        }
        metal.box([0.2, 0.12, 0.14], OLIVE, [0.2, 0.11, 0.17], [0, -0.3, 0], 0.012);
      }),
      // Radio mast.
      () => prop((matte, metal) => {
        matte.box([0.5, 0.12, 0.5], CONCRETE_DARK, [0, 0.06, 0], [0, 0, 0], 0.02);
        for (const [x, z] of [[-0.1, -0.08], [0.1, -0.08], [0, 0.11]]) metal.cyl(0.012, 0.018, 1.15, 5, GUNMETAL, [x * 0.65, 0.68, z * 0.65], [z * 0.14, 0, -x * 0.14]);
        for (let i = 0; i < 4; i++) metal.torus(0.1 - i * 0.017, 0.007, GUNMETAL, [0, 0.35 + i * 0.25, 0], undefined, 0, PI * 2, 3);
        metal.box([0.2, 0.16, 0.12], OLIVE, [0.14, 0.2, 0.16], [0, 0.5, 0], 0.015);
        metal.orb(0.035, 0xff3a1c, [0, 1.28, 0], 3, 0);
      }),
      // Weathered outcrop.
      () => prop((matte) => {
        this.boulder(matte, 0, 0.16, 0, 0.3);
        this.boulder(matte, 0.22, 0.09, 0.14, 0.17, this.rockDark);
        this.boulder(matte, -0.2, 0.08, -0.17, 0.15);
        this.boulder(matte, -0.17, 0.05, 0.22, 0.1, this.rockDark);
      }),
    ];
    // In the canyon the blocked tiles are the walls themselves: stacks of red rock, not outpost clutter.
    const walls = this.look.backdrop === 'canyon';
    // A look that dresses the blocked tiles itself (the lava of the Ash Fields) gets no clutter on them.
    if (this.look.blockedTiles === 'biome') return;
    if (this.look.id === 'city') { this.createHouses(); return; }
    this.placeProps(this.laneMap.blocked.map(([c, r], i) => ({
      prop: walls ? prop((matte) => {
        this.boulder(matte, 0, 0.34, 0, 0.5 + this.rng() * 0.12);
        this.boulder(matte, 0.2, 0.7, 0.1, 0.34 + this.rng() * 0.1, this.rockDark);
        this.boulder(matte, -0.22, 0.2, -0.2, 0.3, this.rockDark);
        this.boulder(matte, -0.1, 0.95, -0.05, 0.22);
      }) : variants[i % variants.length](),
      matrix: new THREE.Matrix4().makeRotationY(this.rng() * PI * 2).setPosition(tileX(c), 0, tileZ(r)),
    })));
  }

  /**
   * The colony's streets: a low prefab house on every blocked tile, two in a row making one longer block. Some still have a lamp on behind the
   * window, some are torn open. The ones south of the road, between it and the camera, are ruins no higher than a bug.
   */
  private createHouses(): void {
    const blocked = new Set(this.laneMap.blocked.map(([c, r]) => `${c},${r}`));
    const road = this.laneMap.roads[0];
    const houses = this.laneMap.blocked.map(([c, r]) => {
      const b = new Builder(false), x = tileX(c), z = tileZ(r);
      const hides = road.some((p) => Math.abs(p.x - x) < 1.2 && p.z < z && z - p.z < 3);
      const ruin = hides || this.rng() < 0.22, h = ruin ? 0.26 + this.rng() * 0.16 : 0.62 + ((c >> 1) % 3) * 0.13 + this.rng() * 0.08;
      const joined = blocked.has(`${c + 1},${r}`), wall = [0x6d675a, 0x5d6259, 0x74695a][((c >> 1) + r) % 3];
      b.box([joined ? 1.02 : 0.88, h, 0.84], wall, [joined ? 0.06 : 0, h / 2, 0], [0, 0, 0], 0.02);
      if (ruin) {
        // Torn open: a dark hollow, one wall left standing and its bricks on the ground.
        b.box([0.7, 0.04, 0.62], 0x17181a, [0, h, 0], [0, 0, 0], 0);
        b.box([0.12, 0.3, 0.8], wall, [-0.36, h + 0.08, 0], [0, 0, 0.06], 0.01);
        for (let i = 0; i < 4; i++) b.box([0.16, 0.1, 0.12], 0x504c43, [(this.rng() - 0.5) * 0.9, 0.05 + (i % 2) * h, 0.3 + this.rng() * 0.25], [0.2, this.rng() * 3, 0.1], 0.01);
      } else {
        b.box([joined ? 1.06 : 0.96, 0.06, 0.94], 0x3b3e3c, [joined ? 0.06 : 0, h + 0.03, 0], [0, 0, 0], 0.01);
        b.box([0.24, 0.13, 0.2], 0x555a55, [(this.rng() - 0.5) * 0.4, h + 0.12, (this.rng() - 0.5) * 0.4], [0, this.rng() * 0.4, 0], 0.01);
        // The front looks south, at the camera: a door and a window, dark or lit.
        b.box([0.18, 0.36, 0.03], 0x2a2c2b, [-0.22, 0.18, 0.425], [0, 0, 0], 0);
        if (this.rng() < 0.4) b.box([0.26, 0.13, 0.03], 0xffb25e, [0.16, h * 0.6, 0.425], [0, 0, 0], 0, 0.8);
        else b.box([0.26, 0.13, 0.03], 0x191c1e, [0.16, h * 0.6, 0.425], [0, 0, 0], 0);
      }
      return { part: b.build(), matrix: new THREE.Matrix4().makeTranslation(x, 0, z) };
    });
    if (!houses.length) return;
    this.part(this.bake(houses), this.wall, true).name = 'houses';
    for (const { part } of houses) { part.hull?.dispose(); part.glow?.dispose(); }
    for (const [c, r] of this.laneMap.blocked) this.footprints.push({ x: tileX(c), z: tileZ(r), w: 0.88, d: 0.84, soft: 0.35 });
    this.info.houses = houses.length;
  }

  /** The outpost the swarm is after: bunker, blast door, wall, floodlights and antenna. */
  private createBase(): void {
    const { x, z } = this.corePosition;
    const matte = new Builder(!this.lowQuality), metal = new Builder(!this.lowQuality);
    // Bunker, facing west down the lane.
    matte.box([1.35, 0.8, 1.7], CONCRETE, [0.45, 0.4, 0], [0, 0, 0], 0.06);
    matte.box([1.05, 0.28, 1.3], CONCRETE_DARK, [0.55, 0.93, 0], [0, 0, 0], 0.08);
    for (const s of [-1, 1]) {
      matte.wedge([[-0.3, 0], [0.3, 0], [0.18, 0.86], [-0.18, 0.86]], 0.34, CONCRETE, [-0.2, 0, s * 0.72], [0, PI / 2, 0], 0.03);
      metal.box([0.05, 0.09, 0.34], 0x0f1410, [-0.235, 0.62, s * 0.42], [0, 0, 0], 0);
      metal.box([0.052, 0.03, 0.3], LAMP, [-0.24, 0.62, s * 0.42], [0, 0, 0], 0, 1.7);
    }
    metal.box([0.08, 0.6, 0.62], OLIVE, [-0.24, 0.3, 0], [0, 0, 0], 0.015);
    for (let i = 0; i < 4; i++) metal.box([0.012, 0.055, 0.6], i % 2 ? GUNMETAL : WARNING, [-0.287, 0.06 + i * 0.055, 0], [0, 0, 0], 0);
    metal.box([0.03, 0.6, 0.025], GUNMETAL, [-0.29, 0.3, 0], [0, 0, 0], 0);
    metal.box([0.18, 0.08, 0.82], GUNMETAL, [-0.2, 0.66, 0], [0, 0, 0], 0.015);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) this.sandbag(matte, -0.42 + (i % 2) * 0.04, 0.045 + (i > 1 ? 0.082 : 0), s * (0.5 + (i % 2) * 0.24), PI / 2);
    // Roof kit: dish, aerials and vents.
    metal.cyl(0.05, 0.07, 0.26, 8, GUNMETAL, [0.75, 1.2, -0.3]);
    metal.add(new THREE.SphereGeometry(0.34, 16, 8, 0, PI * 2, 0, PI * 0.3), CONCRETE, [0.68, 1.62, -0.3], [PI, 0, -0.7]);
    metal.cyl(0.022, 0.03, 0.2, 6, GUNMETAL, [0.25, 1.15, -0.05]);
    for (const [ax, az, h] of [[0.9, 0.35, 0.95], [0.55, 0.5, 0.6]]) metal.cyl(0.008, 0.014, h, 5, GUNMETAL, [ax, 1.07 + h / 2, az]);
    metal.box([0.3, 0.12, 0.26], OLIVE, [0.2, 1.13, 0.3], [0, 0, 0], 0.02);
    // Floodlight masts.
    for (const s of [-1, 1]) {
      metal.cyl(0.025, 0.04, 1.55, 6, GUNMETAL, [0.15, 0.78, s * 1.35]);
      metal.box([0.14, 0.14, 0.24], GUNMETAL, [0.1, 1.6, s * 1.35], [0, 0, 0.35], 0.015);
      metal.box([0.012, 0.1, 0.19], LAMP, [0.025, 1.575, s * 1.35], [0, 0, 0.35], 0, 3);
    }
    // Perimeter wall down the whole eastern edge, with posts, and a watch post at the northern end.
    const wallX = COLS / 2 + 1.45 - x;
    const reach = LANE_BOARD.flatZ;
    for (let wz = -reach + 0.4; wz <= reach - 0.4; wz += 0.96) {
      if (Math.abs(wz - z) < 1.3) continue;
      matte.box([0.26, 0.5, 0.9], CONCRETE, [wallX, 0.25, wz - z], [0, 0, 0], 0.03);
      matte.box([0.34, 0.09, 0.94], CONCRETE_DARK, [wallX, 0.54, wz - z], [0, 0, 0], 0.015);
      metal.box([0.07, 0.34, 0.07], GUNMETAL, [wallX - 0.15, 0.2, wz - z - 0.46], [0, 0, 0], 0);
    }
    const postZ = -reach + 0.5 - z;
    matte.box([0.62, 1.25, 0.62], CONCRETE_DARK, [wallX, 0.62, postZ], [0, 0, 0], 0.04);
    metal.box([0.8, 0.07, 0.8], GUNMETAL, [wallX, 1.3, postZ], [0, 0, 0], 0.02);
    metal.box([0.66, 0.2, 0.66], OLIVE, [wallX, 1.45, postZ], [0, 0, 0], 0.03);
    metal.box([0.03, 0.07, 0.4], LAMP, [wallX - 0.34, 1.47, postZ], [0, 0, 0], 0, 1.8);
    for (const part of [{ p: matte.build(), m: this.wall }, { p: metal.build(), m: this.steel }]) {
      this.part(part.p, part.m as THREE.Material).position.set(x, 0, z);
    }

    this.footprints.push({ x: x + 0.35, z, w: 1.5, d: 1.7, soft: 0.6 }, { x: x + wallX, z: postZ + z, w: 0.62, d: 0.62 });
    for (const s of [-1, 1]) {
      const from = s < 0 ? -reach : z + 1.3, to = s < 0 ? z - 1.3 : reach;
      this.footprints.push({ x: x + wallX, z: (from + to) / 2, w: 0.3, d: Math.max(0.1, to - from), soft: 0.35 });
    }

    // Alarm beacon: dim in peace, bright when something gets through.
    const alarm = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), this.beacon);
    alarm.position.set(x + 0.25, 1.28, z - 0.05);
    this.group.add(alarm);

    // Warm light spilling on the ground in front of the door and under the masts.
    const pool = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDanger: this.danger },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uDanger; varying vec2 vUv; void main() { float f = max(0.0, 1.0 - length(vUv)); vec3 tone = mix(vec3(1.0, 0.52, 0.18), vec3(1.0, 0.05, 0.02), uDanger); gl_FragColor = vec4(tone * f * f * (0.2 + uDanger * 0.25), 1.0); }',
    });
    const disc = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2);
    for (const [px, pz, r] of [[-0.9, 0, 1.5], [-0.6, -1.35, 0.95], [-0.6, 1.35, 0.95]]) {
      const light = new THREE.Mesh(disc, pool);
      light.position.set(x + px, 0.06, z + pz);
      light.scale.setScalar(r);
      light.renderOrder = 7;
      this.group.add(light);
    }
    if (!this.lowQuality) {
      this.lamp = new THREE.PointLight(0xffa050, 5, 7, 1.5);
      this.lamp.position.set(x - 1.1, 1.5, z);
      this.group.add(this.lamp);
    }
  }

  /** Where the swarm digs its way up: a mound at (x, z) whose mouth faces the yaw (0 is east). */
  private createBurrow(x: number, z: number, yaw: number): void {
    this.info.burrows += 1;
    const burrow = new THREE.Group();
    burrow.position.set(x, 0, z);
    this.stones.push({ x: x - Math.cos(yaw) * 0.6, z: z + Math.sin(yaw) * 0.6, r: 1.1 });
    burrow.rotation.y = yaw;
    this.group.add(burrow);
    const matte = new Builder(!this.lowQuality);
    // An arch of broken earth around a mouth that opens east.
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * PI;
      const w = Math.cos(a) * 0.74, h = Math.sin(a) * 0.72;
      this.boulder(matte, -0.12 + (this.rng() - 0.5) * 0.12, h + 0.04, w, 0.24 + this.rng() * 0.08, i % 2 ? this.rock : this.rockDark);
      this.boulder(matte, -0.46, h * 0.75, w * 1.12, 0.3 + this.rng() * 0.14, this.rockDark);
    }
    for (let i = 0; i < 14; i++) {
      this.boulder(matte, -0.7 - this.rng() * 0.7, 0.08 + this.rng() * 0.2, (this.rng() - 0.5) * 2.2, 0.2 + this.rng() * 0.28, i % 3 ? this.rockDark : this.rock);
    }
    for (let i = 0; i < 5; i++) this.boulder(matte, 0.1 + this.rng() * 0.35, 0.03, (i - 2) * 0.42 + (i === 2 ? 0.7 : 0), 0.09 + this.rng() * 0.07);
    // Chitin spines grown into the rim.
    for (const [a, length] of [[0.25, 0.75], [0.75, 0.55], [1.25, 0.95], [1.9, 0.6], [2.35, 0.8], [2.9, 0.6]]) {
      const w = Math.cos(a), h = Math.sin(a);
      matte.cone(0.09, length, 5, CHITIN, [-0.02, h * (0.78 + length * 0.3), w * (0.8 + length * 0.3)], [Math.atan2(w, h), 0, -0.25]);
      matte.cone(0.035, length * 0.35, 5, BONE, [0.03 + length * 0.1, h * (0.78 + length * 0.68), w * (0.8 + length * 0.68)], [Math.atan2(w, h), 0, -0.3]);
    }
    this.part(matte.build(), this.matte, !this.lowQuality, burrow).position.set(-0.05, 0, 0);

    const mouth = new THREE.Mesh(
      new THREE.CircleGeometry(0.66, 32, 0, PI),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { uTime: this.time, uPulse: this.burrowPulse },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 0.66; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uPulse; varying vec2 vP;
          void main() {
            float r = length(vP);
            float veins = 0.5 + 0.5 * sin(atan(vP.y, vP.x + 1e-5) * 11.0 + sin(r * 9.0 - uTime) * 2.0);
            float glow = (1.0 - smoothstep(0.05, 0.75, length(vP - vec2(0.0, 0.18)))) * (0.1 + uPulse * 0.6);
            vec3 color = vec3(0.006, 0.003, 0.002) + vec3(0.16, 0.5, 0.03) * glow * (0.55 + 0.45 * veins);
            gl_FragColor = vec4(color, 1.0);
          }`,
      }),
    );
    mouth.position.set(-0.17, 0.02, 0);
    mouth.rotation.y = PI / 2;
    burrow.add(mouth);
  }

  /** The open field: a faint survey grid to build on, rock outcrops, ammunition dumps and four burrows. */
  private createSiegeField(): void {
    const { COLS: cols, ROWS: rows } = siege;
    // Corner ticks mark the tiles without covering the sand.
    const tick = new Builder(!this.lowQuality);
    // At night they are dots: the picture belongs to the swarm, and the tile lights up under the pointer anyway.
    const long = this.night ? 0.05 : 0.13;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      // Flat on the sand, only their top ever shows: hundreds of tiles as boxes cost more than the whole swarm.
      tick.add(new THREE.PlaneGeometry(long, 0.022), 0x2e2118, [sx * 0.38, 0.006, sz * 0.435], [-PI / 2, 0, 0]);
      tick.add(new THREE.PlaneGeometry(0.022, long), 0x2e2118, [sx * 0.435, 0.006, sz * 0.38], [-PI / 2, 0, 0]);
    }
    const geometry = tick.build().hull!;
    const open: siege.Tile[] = [];
    for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) if (this.siegeMap.buildable(col, row)) open.push({ col, row });
    // Paint marks a player builds by: no dust and no relief on them.
    const ticks = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }), open.length);
    const m = new THREE.Matrix4();
    open.forEach((t, i) => ticks.setMatrixAt(i, m.makeTranslation(siege.tileX(t.col), 0, siege.tileZ(t.row))));
    ticks.name = 'build-marks';
    ticks.receiveShadow = true;
    this.group.add(ticks);
    const rocks = new Builder(!this.lowQuality);
    this.info.rocks = this.siegeMap.rockList.length;
    for (const t of this.siegeMap.rockList) {
      if (this.siegeMap.isTall(t.col, t.row)) continue;
      const x = siege.tileX(t.col), z = siege.tileZ(t.row);
      this.stones.push({ x, z, r: 0.45 });
      this.boulder(rocks, x, 0.22, z, 0.42);
      this.boulder(rocks, x + (this.rng() - 0.5) * 0.4, 0.1, z + (this.rng() - 0.5) * 0.4, 0.22, this.rockDark);
    }
    this.part(rocks.build(), this.matte);
    this.createSiegeGround();
    for (const t of this.siegeMap.ampList) {
      const b = new Builder(!this.lowQuality);
      b.torus(0.4, 0.026, WARNING, [0, 0.02, 0], undefined, 1.25, PI * 2, 6);
      for (const [x, z, a] of [[-0.12, -0.06, 0.2], [0.13, 0.08, -0.35]]) {
        b.box([0.24, 0.13, 0.17], OLIVE, [x, 0.07, z], [0, a, 0], 0.012);
        b.box([0.245, 0.025, 0.175], BRASS, [x, 0.095, z], [0, a, 0], 0);
      }
      const marker = this.part(b.build(), this.materials.hull, false);
      marker.position.set(siege.tileX(t.col), 0, siege.tileZ(t.row));
      marker.userData.tile = `${t.col},${t.row}`;
      this.ampMarkers.push(marker);
    }
    // One burrow just beyond the middle of each edge, mouth towards the base.
    const yaw = { W: 0, N: -PI / 2, E: PI, S: PI / 2 } as const;
    for (const [side, t] of Object.entries(this.siegeMap.burrows) as [keyof typeof yaw, siege.Tile][]) {
      const x = siege.tileX(t.col), z = siege.tileZ(t.row);
      this.createBurrow(x + (side === 'W' ? -0.75 : side === 'E' ? 0.75 : 0), z + (side === 'N' ? -0.75 : side === 'S' ? 0.75 : 0), yaw[side]);
    }
  }

  /** The ground rules of the redesigned sieges: acid, mud, rails and pits, the city's blocks and the pump. */
  private createSiegeGround(): void {
    const map = this.siegeMap, m = new THREE.Matrix4();
    const sheet = (tiles: siege.Tile[], material: THREE.MeshStandardMaterial, y: number, size = 1.02) => {
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size).rotateX(-PI / 2), material, tiles.length);
      tiles.forEach((t, i) => mesh.setMatrixAt(i, m.makeTranslation(siege.tileX(t.col), y, siege.tileZ(t.row))));
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      this.group.add(mesh);
    };
    // A pool: one skin over all its tiles, its shore rounded off and ragged instead of following the squares, a paler rim where it laps the ground.
    const pool = (tiles: siege.Tile[], color: number, rim: number, material: THREE.MeshStandardMaterial, y: number) => {
      const wet = new Set(tiles.map((t) => `${t.col},${t.row}`)), CUT = 3;
      const at = (c: number, r: number) => (wet.has(`${c},${r}`) ? 1 : 0);
      const near = new Set<string>();
      for (const t of tiles) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) near.add(`${t.col + dc},${t.row + dr}`);
      const spots: number[] = [], shades: number[] = [], deep = new THREE.Color(color), pale = new THREE.Color(rim), c = new THREE.Color();
      const vertex = (gx: number, gz: number) => {
        const c0 = Math.floor(gx), r0 = Math.floor(gz), fx = gx - c0, fz = gz - r0;
        const cover = (at(c0, r0) * (1 - fx) + at(c0 + 1, r0) * fx) * (1 - fz) + (at(c0, r0 + 1) * (1 - fx) + at(c0 + 1, r0 + 1) * fx) * fz + (noise2(gx * 2.3 + 7, gz * 2.3 + 3) - 0.5) * 0.34;
        const depth = THREE.MathUtils.smoothstep(cover, 0.4, 0.8);
        c.copy(pale).lerp(deep, depth).multiplyScalar(0.82 + noise2(gx * 0.7, gz * 0.7) * 0.4);
        spots.push(siege.tileX(0) + gx, y, siege.tileZ(0) + gz);
        shades.push(c.r, c.g, c.b, THREE.MathUtils.smoothstep(cover, 0.24, 0.48));
      };
      for (const key of near) {
        const [col, row] = key.split(',').map(Number);
        for (let i = 0; i < CUT; i++) for (let k = 0; k < CUT; k++) {
          const x0 = col - 0.5 + i / CUT, z0 = row - 0.5 + k / CUT, x1 = x0 + 1 / CUT, z1 = z0 + 1 / CUT;
          for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z0], [x0, z1], [x1, z1]]) vertex(x, z);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(spots.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 4));
      material.vertexColors = true;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      this.group.add(mesh);
    };
    this.info.acid = map.acidList.length;
    this.info.mud = map.mudList.length;
    this.info.barren = map.barrenList.length;
    this.info.buildings = map.tallList.length;
    // Acid: a dull yellow-green sheet with a wet shine, no light of its own.
    if (map.acidList.length) pool(map.acidList, 0x36400f, 0x77802f, asScenery(new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, transparent: true, opacity: 0.9, depthWrite: false }), 'pool', { low: this.lowQuality }), 0.05);
    if (map.mudList.length) pool(map.mudList, 0x271c13, 0x3a2c1f, asScenery(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0.92, depthWrite: false }), 'pool', { low: this.lowQuality }), 0.045);
    if (map.barrenList.length) {
      // Ballast with two rails and sleepers along the run of the line; a lone tile is a pit with a plank rim.
      sheet(map.barrenList, new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 1, metalness: 0 }), 0.04, 1);
      const line = new Builder(!this.lowQuality), pit = new Builder(!this.lowQuality);
      for (const z of [-0.2, 0.2]) line.box([1, 0.035, 0.035], 0x6b6258, [0, 0.07, z], [0, 0, 0], 0);
      for (let i = -2; i <= 2; i++) line.box([0.09, 0.03, 0.62], 0x3a2c1e, [i * 0.22, 0.045, 0], [0, 0, 0], 0);
      pit.cyl(0.36, 0.3, 0.05, 8, 0x0c0b0a, [0, 0.045, 0]);
      for (let i = 0; i < 4; i++) pit.box([0.66, 0.05, 0.08], 0x4a3a28, [Math.cos((i * PI) / 2) * 0.4, 0.06, Math.sin((i * PI) / 2) * 0.4], [0, (i * PI) / 2 + PI / 2, 0], 0);
      const linePart = line.build(), pitPart = pit.build();
      const is = (c: number, r: number) => map.isBarren(c, r);
      this.part(this.bake(map.barrenList.map((t) => {
        const across = is(t.col - 1, t.row) || is(t.col + 1, t.row), along = is(t.col, t.row - 1) || is(t.col, t.row + 1);
        return { part: across || along ? linePart : pitPart, matrix: new THREE.Matrix4().makeRotationY(across ? 0 : PI / 2).setPosition(siege.tileX(t.col), 0, siege.tileZ(t.row)) };
      })), this.matte, false);
      for (const p of [linePart, pitPart]) { p.hull?.dispose(); p.glow?.dispose(); }
    }
    if (map.tallList.length) {
      // What is left of a city block: a concrete shell of uneven height, dark window rows, a broken top.
      const blocks = map.tallList.map((t) => {
        const b = new Builder(!this.lowQuality);
        // Whole storeys under a parapet; the windows are drawn by the facade material.
        const h = STOREY * (3 + Math.floor(this.rng() * 3)) + 0.02;
        b.box([0.96, h, 0.96], 0x5b5a52, [0, h / 2, 0], [0, 0, 0], 0.01);
        for (const s of [-1, 1]) { b.box([0.98, 0.12, 0.06], 0x6a685f, [0, h + 0.04, s * 0.46], [0, 0, 0], 0); b.box([0.06, 0.12, 0.86], 0x6a685f, [s * 0.46, h + 0.04, 0], [0, 0, 0], 0); }
        b.box([0.5, 0.22, 0.44], 0x4a4942, [(this.rng() - 0.5) * 0.4, h + 0.09, (this.rng() - 0.5) * 0.4], [0, this.rng(), 0.12], 0.01);
        b.box([0.3, 0.1, 0.6], 0x3c3b36, [(this.rng() - 0.5) * 0.5, h + 0.04, (this.rng() - 0.5) * 0.3], [0.1, this.rng() * 2, 0], 0.01);
        return { part: b.build(), matrix: new THREE.Matrix4().makeTranslation(siege.tileX(t.col), 0, siege.tileZ(t.row)) };
      });
      this.part(this.bake(blocks), asBuilding(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), 'facade',
        { low: this.lowQuality, tile: new THREE.Vector2(siege.tileX(0), siege.tileZ(0)) }), true).name = 'city-blocks';
      for (const t of map.tallList) this.footprints.push({ x: siege.tileX(t.col), z: siege.tileZ(t.row), w: 0.96, d: 0.96, soft: 0.5 });
      for (const { part } of blocks) { part.hull?.dispose(); part.glow?.dispose(); }
    }
    if (map.outpost) {
      // The pump: a tank on a concrete pad, a beam pump beside it and a pipe run towards the base.
      const b = new Builder(!this.lowQuality);
      b.box([0.92, 0.06, 0.92], 0x6a685f, [0, 0.03, 0], [0, 0, 0], 0.01);
      b.cyl(0.26, 0.26, 0.5, 12, OLIVE, [-0.14, 0.31, -0.1]);
      b.cyl(0.27, 0.27, 0.04, 12, BRASS, [-0.14, 0.5, -0.1]);
      b.cyl(0.1, 0.26, 0.1, 12, 0x3d4230, [-0.14, 0.61, -0.1]);
      b.box([0.07, 0.5, 0.07], 0x2c2e26, [0.26, 0.31, 0.18], [0, 0, 0], 0.005);
      b.box([0.5, 0.06, 0.07], 0x3d4230, [0.2, 0.56, 0.18], [0, 0, 0.18], 0.005);
      b.box([0.1, 0.16, 0.1], 0x2c2e26, [0.42, 0.5, 0.18], [0, 0, 0], 0.01);
      b.cyl(0.035, 0.035, 0.6, 6, 0x6b6258, [0.2, 0.1, -0.3], [0, 0, PI / 2]);
      b.torus(0.47, 0.022, WARNING, [0, 0.07, 0], undefined, 0, PI * 2, 4);
      const pump = this.part(b.build(), this.steel, true);
      pump.position.set(siege.tileX(map.outpost.col), 0, siege.tileZ(map.outpost.row));
      this.info.outpost = `${map.outpost.col},${map.outpost.row}`;
    }
  }

  /** Loose stones across the desert and a few tall stacks further out. */
  private createRocks(): void {
    const geometry = stone(1, 5);
    const material = asScenery(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }), 'rock', { low: this.lowQuality, base: -0.33 });
    const count = this.lowQuality ? 110 : 260;
    const stacks = this.lowQuality ? 16 : 34;
    // A phone draws the loose stones, a few pixels each, with the plainest geometry there is.
    const loose = new THREE.InstancedMesh(this.lowQuality ? smoothNormals(new THREE.IcosahedronGeometry(1, 0)) : geometry, material, count);
    const high = new THREE.InstancedMesh(geometry, material, stacks);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const color = new THREE.Color();
    for (let i = 0; i < count + stacks; i++) {
      const tall = i >= count;
      let x = 0, z = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = (this.rng() - 0.5) * (tall ? 70 : 46);
        z = (this.rng() - 0.5) * (tall ? 56 : 32);
        const d = outside(x, z, this.board);
        // Stacks stay far enough out that they never stand between the camera and the board.
        if (tall ? d > 9 : d > 0.45 && (Math.abs(x) > this.board.flatX || Math.abs(z) > this.board.flatZ)) break;
      }
      const size = tall ? 0.7 + this.rng() * 1.2 : 0.06 + this.rng() ** 3 * 0.5;
      if (size > 0.16) this.stones.push({ x, z, r: size });
      p.set(x, groundHeight(x, z, this.board) + size * (tall ? 0.5 : 0.2), z);
      q.setFromEuler(e.set(this.rng() * (tall ? 0.3 : PI), this.rng() * PI, this.rng() * (tall ? 0.3 : PI)));
      s.set(size, size * (tall ? 1.1 + this.rng() : 0.6), size * (0.7 + this.rng() * 0.5));
      const mesh = tall ? high : loose, at = tall ? i - count : i;
      mesh.setMatrixAt(at, m.compose(p, q, s));
      mesh.setColorAt(at, color.set(this.rng() > 0.5 ? this.rock : this.rockDark).multiplyScalar(0.8 + this.rng() * 0.45));
    }
    for (const mesh of [loose, high]) { mesh.receiveShadow = true; this.group.add(mesh); }
  }

  /** Floodlights over the road (or round the wall) and the burrows the horde marches on. */
  private placeNight(layout: 'lane' | 'siege'): void {
    if (layout === 'lane') {
      const at = { x: 0, z: 0, dx: 0, dz: 0 }, route = this.laneMap.routes[0];
      for (const [share, power, angle] of [[0.94, 1, 0.42], [0.66, 0.85, 0.5], [0.36, 0.85, 0.5]] as const) {
        route.samplePath(route.length * share, at);
        this.floodSpots.push({ x: at.x, z: at.z, from: [at.x + 3.2, 6.5, at.z - 3.4], angle, power });
      }
      // The burrow burns low and red.
      this.floodSpots.push({ x: this.portalPosition.x + 0.6, z: this.portalPosition.z, from: [this.portalPosition.x - 1.5, 4.5, this.portalPosition.z - 3], angle: 0.5, power: 0.3, color: 0xff5526 });
      for (const road of this.laneMap.roads) this.mouths.push({ x: road[0].x - 1.1, z: road[0].z, dx: -0.12, dz: road[0].z > 2 ? 0.99 : -0.99 });
      return;
    }
    // One light beyond each stretch of wall, thrown outwards from the base: the swarm arrives into it.
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      this.floodSpots.push({ x: dx * 6.4, z: dz * 6.4, from: [dx * 1.6, 7.5, dz * 1.6], angle: 0.6, power: 1.05 });
    }
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const t = this.siegeMap.burrows[side];
      const [dx, dz] = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[side];
      this.mouths.push(t ? { x: siege.tileX(t.col) + dx * 1.6, z: siege.tileZ(t.row) + dz * 1.6, dx, dz } : { x: dx * 14, z: dz * 12, dx, dz });
    }
  }

  /** Broken rock: a jagged lip along the road, and stratified ledges round the flat ground, tallest where the camera never looks across them. */
  private createRelief(layout: 'lane' | 'siege'): void {
    const material = asScenery(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 }), 'rock', { low: this.lowQuality });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt: number, dark: number) => {
      mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set((this.rng() - 0.5) * tilt, this.rng() * PI * 2, (this.rng() - 0.5) * tilt)), s.set(sx, sy, sz)));
      mesh.setColorAt(i, color.set(this.rng() > 0.45 ? this.rock : this.rockDark).multiplyScalar(dark * (0.75 + this.rng() * 0.5)));
    };
    const show = (mesh: THREE.InstancedMesh, count: number, shadows: boolean, name: string) => {
      mesh.count = count; mesh.name = name; mesh.receiveShadow = true; mesh.castShadow = shadows; this.group.add(mesh);
    };
    if (layout === 'lane') {
      const spots: [number, number][] = [];
      const pad = (x: number, z: number) => { const t = this.laneMap.tileType(Math.round(x + (COLS - 1) / 2), Math.round(z + (ROWS - 1) / 2)); return t === 'pad' || t === 'amp' || t === 'high'; };
      for (const road of this.laneMap.roads) for (let i = 1; i < road.length; i += this.lowQuality ? 2 : 1) {
        const a = road[i - 1], b = road[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        for (const side of [-1, 1]) {
          const off = 0.52 + this.rng() * 0.05, x = b.x - ((b.z - a.z) / l) * off * side, z = b.z + ((b.x - a.x) / l) * off * side;
          if (!pad(x, z) || this.rng() < 0.6) spots.push([x, z]);
        }
      }
      const lip = new THREE.InstancedMesh(smoothNormals(new THREE.IcosahedronGeometry(1, 0)), material, Math.max(1, spots.length));
      spots.forEach(([x, z], i) => { const r = 0.045 + this.rng() ** 2 * 0.085; put(lip, i, x, r * 0.3, z, r, r * (0.7 + this.rng() * 0.8), r, 1.4, 0.8); });
      show(lip, spots.length, false, 'trench-lip');
    }
    // Ledges: flat slabs stacked two or three high.
    const cliffs = this.lowQuality ? 30 : 110;
    // One weathered block: a boulder whose height is pressed into beds, so its sides read as strata.
    const slab = stone(1, 23);
    const bend = slab.attributes.position;
    for (let i = 0; i < bend.count; i++) {
      const y = bend.getY(i), bed = Math.round(y * 2.4) / 2.4, step = 1 + 0.16 * (Math.round(y * 2.4) % 2);
      bend.setXYZ(i, bend.getX(i) * step, (y * 0.3 + bed * 0.7) * 0.62, bend.getZ(i) * step);
    }
    smoothNormals(slab);
    const ledges = new THREE.InstancedMesh(slab, material, cliffs * 3);
    let n = 0;
    const { flatX, flatZ } = this.board;
    const place = this.look.place;
    for (let c = 0; c < cliffs; c++) {
      let x = 0, z = 0, ok = false;
      for (let tries = 0; tries < 12 && !ok; tries++) {
        const t = this.rng() * 4, u = (this.rng() - 0.5) * 2, out = 0.9 + this.rng() ** 1.6 * 5;
        if (t < 1) { x = u * flatX; z = -flatZ - out; } else if (t < 2) { x = u * flatX; z = flatZ + out; }
        else if (t < 3) { x = -flatX - out; z = u * flatZ; } else { x = flatX + out; z = u * flatZ; }
        const mouths = this.mouths.every((o) => Math.hypot(o.x - x, o.z - z) > 2.4 && (((x - o.x) * o.dx + (z - o.z) * o.dz) < 0 || Math.abs((x - o.x) * -o.dz + (z - o.z) * o.dx) > 2.2));
        ok = mouths && (!place || Math.hypot(place.x - x, place.z - z) > 4);
      }
      if (!ok) continue;
      // The camera stands south (lane) or south-east (siege): rock on that side stays low.
      const front = layout === 'lane' ? z > flatZ : x > flatX || z > flatZ;
      const wide = (0.4 + this.rng() * 0.85) * (front ? 0.6 : 1), tall = (front ? 0.34 : 0.7) + this.rng() * (front ? 0.3 : 1.1);
      this.stones.push({ x, z, r: wide });
      let y = groundHeight(x, z, this.board) - 0.1;
      const layers = front ? 1 : 2;
      for (let k = 0; k < layers; k++) {
        const w = wide * (1 - k * 0.34) * (0.85 + this.rng() * 0.3), h = tall * (0.7 + this.rng() * 0.5);
        put(ledges, n++, x + (this.rng() - 0.5) * 0.3, y + h / 2, z + (this.rng() - 0.5) * 0.3, w, h, w * (0.6 + this.rng() * 0.4), 0.3, 1.0 + k * 0.12);
        y += h * 0.92;
      }
    }
    show(ledges, n, !this.lowQuality, 'ledges');
    this.info.ledges = n;
  }

  /** The big thing on the horizon that tells the stage apart; none for the night desert (its bunker is the base). */
  private createLandmark(): void {
    if (this.look.place) { this.createLandmarkBlock(); return; }
    if (this.look.landmark === 'bridge') { this.createBridge(); return; }
    if (this.look.landmark !== 'pump') return;
    const STEEL = 0x8f979a, RUST = 0x8a4a33, DARK = 0x4f504a, SALT = 0xcfc7b6;
    const b = new Builder(!this.lowQuality);
    b.box([3.4, 0.3, 2.2], SALT, [0, 0.15, 0], [0, 0, 0], 0.05);
    // Storage tank with a domed lid.
    b.cyl(1.05, 1.05, 2.1, 20, STEEL, [-2.2, 1.35, 0.2]);
    b.cyl(0.18, 1.05, 0.35, 20, STEEL, [-2.2, 2.57, 0.2]);
    for (const y of [0.7, 1.35, 2.0]) b.torus(1.07, 0.03, DARK, [-2.2, y, 0.2], [PI / 2, 0, 0], 0, PI * 2, 20);
    // A derrick of four leaning legs, braced, with a crown block.
    for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
      b.box([0.12, 4.2, 0.12], DARK, [x * 1.15, 2.2, z * 1.15], [-z * 0.16, 0, x * 0.16], 0.01);
    }
    for (const y of [1.0, 2.0, 3.0]) {
      const k = 1 - y / 4.8;
      b.box([0.9 * k + 0.35, 0.07, 0.07], DARK, [0, y, -0.5 * k - 0.1], [0, 0, 0], 0);
      b.box([0.9 * k + 0.35, 0.07, 0.07], DARK, [0, y, 0.5 * k + 0.1], [0, 0, 0], 0);
    }
    b.box([0.8, 0.22, 0.8], RUST, [0, 4.4, 0], [0, 0, 0], 0.03);
    // A walking beam pumping the well, with its counterweight.
    b.box([0.28, 1.0, 0.28], DARK, [1.5, 0.8, 0], [0, 0, 0], 0.02);
    b.box([3.6, 0.22, 0.34], RUST, [0.7, 1.45, 0], [0, 0, 0.12], 0.03);
    b.box([0.8, 0.8, 0.5], DARK, [-1.15, 1.2, 0], [0, 0, 0.12], 0.03);
    b.wedge([[0, 0], [0.6, 0.05], [0.7, 0.55], [0, 0.4]], 0.34, RUST, [2.25, 1.15, -0.17], [0, 0, 0], 0.01);
    // Pipes across the salt.
    b.cyl(0.11, 0.11, 6, 10, STEEL, [-1.1, 0.42, 1.25], [0, 0, PI / 2]);
    b.cyl(0.11, 0.11, 2.6, 10, STEEL, [1.9, 0.42, 1.25], [PI / 2, 0, 0]);
    const model = this.part(b.build(), this.wall);
    model.position.set(-9.6, 0, -14.4);
    model.rotation.y = 0.5;
    model.scale.setScalar(1.35);
  }

  /**
   * A campaign landmark's stand-in, drawn until its Meshy model is loaded (or for good, if the model never comes): the rough
   * silhouette of the kind, built to a unit height and scaled to the look's.
   */
  private createLandmarkBlock(): void {
    const place = this.look.place!;
    const DARK = 0x4f504a, MID = 0x7d786c, RUST = 0x7a4a33, PALE = 0xb9b2a2;
    const b = new Builder(!this.lowQuality);
    switch (this.look.landmark) {
      case 'headframe':
        for (const x of [-0.18, 0.18]) b.box([0.05, 1, 0.05], DARK, [x, 0.5, 0], [0, 0, x > 0 ? -0.12 : 0.12], 0);
        b.box([0.36, 0.06, 0.12], RUST, [0, 0.95, 0], [0, 0, 0], 0);
        b.torus(0.12, 0.015, DARK, [0, 0.98, 0.07], [0, 0, 0], 0, PI * 2, 16);
        b.box([0.5, 0.12, 0.4], MID, [0.35, 0.06, 0], [0, 0, 0], 0.01);
        break;
      case 'sheds':
        for (const z of [-0.5, 0, 0.5]) b.box([2.4, 0.35, 0.36], z === 0 ? RUST : MID, [0, 0.18, z], [0, 0, z === 0 ? 0.08 : 0], 0.02);
        break;
      case 'station':
        b.box([0.9, 0.35, 0.5], PALE, [0, 0.12, 0], [0.1, 0, 0.18], 0.02);
        b.box([0.5, 0.3, 0.4], MID, [0.55, 0.1, 0.25], [-0.12, 0.3, -0.1], 0.02);
        b.box([0.06, 1, 0.06], DARK, [-0.4, 0.42, -0.1], [0, 0, 0.5], 0);
        break;
      case 'antenna':
        b.cyl(0.03, 0.12, 1, 6, DARK, [0, 0.5, 0]);
        for (const y of [0.3, 0.6, 0.85]) b.box([0.4 - y * 0.25, 0.02, 0.02], MID, [0, y, 0], [0, 0, 0], 0);
        b.box([0.3, 0.12, 0.3], PALE, [0, 0.06, 0], [0, 0, 0], 0.01);
        break;
      case 'plaza':
        b.box([1.2, 0.8, 0.7], MID, [0, 0.4, 0], [0, 0, 0], 0.02);
        b.box([0.5, 1, 0.5], PALE, [-0.4, 0.5, 0.1], [0, 0, 0.06], 0.02);
        b.box([0.6, 0.25, 0.5], DARK, [0.6, 0.12, 0.3], [0.3, 0.2, 0.1], 0.02);
        break;
      case 'chimney-trunk':
        b.cyl(0.16, 0.3, 1, 10, 0x2b2622, [0, 0.5, 0]);
        b.torus(0.34, 0.06, 0x8c9a84, [0, 0.04, 0], [PI / 2, 0, 0], 0, PI * 2, 14);
        break;
      default:
        b.cyl(0.1, 0.32, 1, 9, 0x5a3a26, [0, 0.5, 0]);
        b.cyl(0.2, 0.22, 0.3, 9, 0x6b4529, [0.25, 0.15, 0.1]);
    }
    const group = this.part(b.build(), this.wall);
    group.position.set(place.x, groundHeight(place.x, place.z, this.board) - 0.02, place.z);
    group.rotation.y = place.yaw;
    group.scale.setScalar(place.height);
    this.landmark = { group, art: null, material: null };
  }

  /**
   * Swaps the block for the Meshy model (the phone tier draws its low version in colour only). The model's geometry and textures
   * belong to the landmark cache: disposing the field frees them on the GPU and keeps them for the next visit.
   */
  setLandmark(art: LandmarkArt | null): void {
    if (this.disposed || !art || !this.landmark || this.landmark.art) return;
    const place = this.look.place!;
    const material = asBuilding(createGearMaterial(art.maps, this.lowQuality), 'textured', { low: this.lowQuality });
    const mesh = new THREE.Mesh(this.lowQuality ? art.lod : art.geometry, material);
    // A phone redraws its shadow map every time the board changes: the landmark stands far from it and would be a tenth of that frame.
    mesh.castShadow = !this.lowQuality;
    mesh.receiveShadow = true;
    mesh.userData.shared = true;
    const group = new THREE.Group();
    group.add(mesh);
    group.position.copy(this.landmark.group.position);
    group.rotation.y = place.yaw;
    group.scale.setScalar(place.height / art.index.height);
    this.group.remove(this.landmark.group);
    this.landmark.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.group.add(group);
    this.landmark = { group, art, material };
    this.info.landmarkModel = 'meshy';
    this.info.landmarkArt = art.index.id;
  }

  /** A road bridge that once crossed the canyon, its deck snapped in the middle and one half hanging from the pier. */
  private createBridge(): void {
    const STONE = 0x8a5236, DARK = 0x56301f, STEEL = 0x5a4a42, DECK = 0x7a6a5c;
    const b = new Builder(!this.lowQuality);
    for (const side of [-1, 1]) {
      // Pier and abutment on each side.
      b.box([1.6, 5.2, 1.5], STONE, [side * 9.6, 2.6, 0], [0, 0, 0], 0.05);
      b.box([2.2, 0.5, 1.9], DARK, [side * 9.6, 0.25, 0], [0, 0, 0], 0.04);
      b.box([1.9, 0.35, 1.7], STONE, [side * 9.6, 5.35, 0], [0, 0, 0], 0.04);
      // Railing stubs along the deck.
      for (let i = 0; i < 4; i++) for (const z of [-0.75, 0.75]) b.box([0.09, 0.5, 0.09], STEEL, [side * (8.4 - i * 0.9), 5.78, z], [0, 0, 0], 0.01);
    }
    // The deck: a standing stretch on each side and a long slab dangling from the left one.
    b.box([4.4, 0.34, 1.9], DECK, [-6.6, 5.4, 0], [0, 0, 0], 0.03);
    b.box([3.0, 0.34, 1.9], DECK, [7.9, 5.4, 0], [0, 0, 0], 0.03);
    b.box([5.2, 0.32, 1.8], DECK, [-3.0, 3.2, 0.1], [0, 0, -1.0], 0.03);
    // Girders hanging out of the break, a fallen block, and rubble below.
    for (const [x, y, z, r] of [[-4.2, 5.0, -0.5, 0.5], [-4.6, 4.6, 0.6, 0.7], [5.8, 5.0, -0.4, -0.4]]) b.box([1.8, 0.1, 0.1], STEEL, [x, y, z], [0, 0, r], 0.01);
    b.box([1.3, 0.8, 1.2], STONE, [0.6, 0.4, 0.9], [0.2, 0.4, 0.1], 0.04);
    for (const [x, z, s] of [[-1, -1, 0.5], [1.8, 0.3, 0.4], [-0.4, 1.2, 0.35]]) this.boulder(b, x, s * 0.5, z, s, DARK);
    const model = this.part(b.build(), this.wall);
    model.position.set(0.5, -0.4, -10.4);
    model.rotation.y = 0.12;
    model.scale.setScalar(1.25);
  }

  /** Evaporation ponds beyond the wall: dark water in a pale crust, the only colour on the white ground. */
  private createPonds(): void {
    if (this.look.backdrop !== 'salt') return;
    const spots: [number, number, number, number][] = [
      [-16, -5, 2.6, 1.7], [17.5, 5.5, 3.1, 2.0], [-13, 12.5, 2.2, 1.5], [15, -11, 2.8, 1.8], [-20, 4, 2.0, 1.4], [6, 15.5, 2.4, 1.3], [-4, -16.5, 2.9, 1.6],
    ];
    const disc = new THREE.CircleGeometry(1, 28).rotateX(-PI / 2);
    const crust = new THREE.InstancedMesh(disc, new THREE.MeshStandardMaterial({ color: 0xdcd5c3, roughness: 1, metalness: 0 }), spots.length);
    const water = new THREE.InstancedMesh(disc, new THREE.MeshStandardMaterial({ color: 0x4f6f78, roughness: 0.2, metalness: 0.12 }), spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    spots.forEach(([x, z, rx, rz], i) => {
      // The ground rises and falls out here: stand on the highest point under the pond so none of it sinks.
      let y = groundHeight(x, z, this.board);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, groundHeight(x + dx * rx * 1.22, z + dz * rz * 1.22, this.board));
      q.setFromEuler(e.set(0, (i * 1.7) % PI, 0));
      crust.setMatrixAt(i, m.compose(p.set(x, y + 0.05, z), q, s.set(rx * 1.14, 1, rz * 1.14)));
      water.setMatrixAt(i, m.compose(p.set(x, y + 0.065, z), q, s.set(rx, 1, rz)));
    });
    crust.receiveShadow = true;
    water.receiveShadow = true;
    this.group.add(crust, water);
  }

  /** Heat shimmer: faint motes drifting up from the white ground. */
  private createWeather(): void {
    // The first looks' motes; the campaign looks' weather is a WeatherVolume of their biome.
    if (this.look.weather !== 'heat' && this.look.weather !== 'dust') return;
    const dust = this.look.weather === 'dust';
    const count = this.lowQuality ? 40 : 90;
    const base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) base.set([(this.rng() - 0.5) * 34, this.rng() * 2.4, (this.rng() - 0.5) * 24], i * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: dust ? 0xffc690 : 0xfff6e0, size: dust ? 0.07 : 0.1, transparent: true, opacity: dust ? 0.3 : 0.22, depthWrite: false, fog: false }));
    points.frustumCulled = false;
    this.group.add(points);
    this.heat = { points, base, drifting: dust };
  }

  /** @param scenery clock for scenery motion (wind, weather, biome props); slowed under reduced motion. Defaults to `time`. */
  update(time: number, danger: number, burrow: number, enemies: readonly { x: number; z: number }[] = [], camera: THREE.Camera | null = null, scenery = time): void {
    this.info.sceneryTime = scenery;
    windTime.value = scenery;
    uFlow.value = (scenery * 0.006) % 1000;
    if (this.biome) { this.biome.update(scenery, danger, enemies, camera); Object.assign(this.info, this.biome.info); }
    if (this.heat) {
      const time = scenery;
      const p = this.heat.points.geometry.attributes.position as THREE.BufferAttribute, base = this.heat.base;
      if (this.heat.drifting) {
        // Dust slides across the canyon on the wind, wrapping around the field.
        for (let i = 0; i < p.count; i++) p.setXYZ(i, ((base[i * 3] + time * (0.7 + (i % 5) * 0.12) + 17) % 34) - 17, 0.15 + (base[i * 3 + 1] / 2.4) * 1.4 + Math.sin(time * 0.9 + i) * 0.08, base[i * 3 + 2] + Math.sin(time * 0.4 + i * 1.7) * 0.15);
      } else for (let i = 0; i < p.count; i++) {
        const rise = (base[i * 3 + 1] + time * 0.22 + i * 0.37) % 2.4;
        p.setXYZ(i, base[i * 3] + Math.sin(time * 0.7 + i) * 0.25, rise, base[i * 3 + 2] + Math.cos(time * 0.5 + i * 1.3) * 0.2);
      }
      p.needsUpdate = true;
    }
    this.time.value = time;
    this.danger.value = danger;
    this.burrowPulse.value = burrow;
    const blink = 0.5 + 0.5 * Math.sin(time * (danger > 0.05 ? 18 : 2.4));
    this.beacon.color.setRGB(1, 0.05, 0.02).multiplyScalar(0.25 + blink * (0.45 + danger * 3));
    if (this.lamp) this.lamp.color.setRGB(1, 0.35 - danger * 0.3, 0.09 - danger * 0.08);
  }

  dispose(): void {
    this.disposed = true;
    this.biome?.dispose();
    if (this.landmark?.art) {
      const art = this.landmark.art;
      this.group.remove(this.landmark.group);
      art.geometry.dispose(); art.lod.dispose();
      for (const map of Object.values(art.maps)) map.dispose();
      this.landmark.material?.dispose();
    }
    this.landmark = null;
    this.cube?.dispose();
    for (const root of [this.backdrop, this.group]) root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | undefined;
      if (material && material !== this.materials.hull && material !== this.materials.glow) material.dispose();
    });
    this.matte.dispose();
    this.masonry?.dispose();
    this.steelwork?.dispose();
    this.beacon.dispose();
  }
}
