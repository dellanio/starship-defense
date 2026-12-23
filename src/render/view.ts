import * as THREE from 'three';
import './spotSkip.ts';
import { ENEMIES, STRIKE, TOWERS, type TowerKind } from '../sim/config.ts';
import * as lane from '../sim/map.ts';
import type { CombatSim, SimEvent, Tower } from '../sim/combat.ts';
import { WALL } from '../sim/siege/config.ts';
import * as siegeMap from '../sim/siege/map.ts';
import type { SiegeSim } from '../sim/siege/siege.ts';
import type { Sim } from '../sim/sim.ts';
import type { Commander } from '../sim/commander.ts';
import { ARCING, COMMANDER, TERRAIN } from '../sim/dynamics.ts';
import { LANE_BOARD, LANE_CAMPAIGN_BOARD, SIEGE_BOARD } from './board.ts';
import { SoldierView } from './soldiers.ts';
import { Structures } from './structures.ts';
import { SiegeFx } from './siegeFx.ts';
import { createSeededRandom } from '../utils/random.ts';
import type { Art } from './towerModels.ts';
import { TacticalCamera, type Insets } from './camera.ts';
import { Environment } from './environment.ts';
import { FREE_LANE_MAP, type LaneMap } from '../sim/laneMap.ts';
import { FREE_SIEGE_MAP, type SiegeMap } from '../sim/siege/siegeMap.ts';
import type { LandmarkArt } from './landmarks.ts';
import { LOOKS, type Look } from './looks.ts';
import type { CampaignLook } from './campaignLooks.ts';
import { Horde } from './horde.ts';
import { CrateView } from './crates.ts';
import { createMaterials, SHELL_RIM, shellLook, type Materials } from './kit.ts';
import { PostPipeline, type Quality } from './post.ts';
import { bakeBuildingSky, setBuildingSky } from './buildings.ts';
import { setSceneryDust } from './sceneryLight.ts';
import { Units } from './units.ts';
import { Vfx } from './vfx.ts';
import { Airframes } from './aircraft.ts';
import { MineField } from './mines.ts';
import { MiniTurrets } from './minis.ts';

export interface Cursor {
  /** Tile under the pointer or pending touch confirmation. */
  tile: { col: number; row: number } | null;
  build: TowerKind | 'wall' | null;
  selected: Tower | null;
  strike: { x: number; z: number } | null;
  /** Siege: the wall run being drawn. */
  row?: readonly { col: number; row: number }[] | null;
  /** Siege: the wall piece picked for repair or sale. */
  picked?: { col: number; row: number } | null;
}

/** How much stronger the shells' outline is on a phone, in the campaign's nights. */
const PHONE_RIM = 1.9;

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly rig = new TacticalCamera();
  private readonly scene = new THREE.Scene();
  private readonly materials: Materials;
  private readonly environment: Environment;
  /** Built the first time the siege mode is shown. */
  private siege: { environment: Environment; structures: Structures; soldiers: SoldierView; fx: SiegeFx } | null = null;
  /** The Commander of the lane campaign phases, built the first time one takes the field; with the marker of where he was sent. */
  private hero: { view: SoldierView; goal: THREE.Mesh } | null = null;
  private mode: 'lane' | 'siege' = 'lane';
  private look: Look = LOOKS.aurora;
  /** The lane board in use: the campaign sees it lower than free play does. */
  private laneBoard = LANE_BOARD;
  /** A stage's own field (its look or its map differ from free play); null while the built-in fields are shown. */
  private stage: { environment: Environment; layout: 'lane' | 'siege'; look: Look; map: LaneMap | SiegeMap } | null = null;
  /** How many stage fields have been built: a stage already on show is not built again. */
  stageBuilds = 0;
  private hemi!: THREE.HemisphereLight;
  private rim!: THREE.DirectionalLight;
  /** The floodlights of the campaign's nights (desktop); they stay in the scene, dark in free play, so no shader is rebuilt. */
  private readonly floods: THREE.SpotLight[] = [];
  private readonly horde: Horde;
  private readonly crates = new CrateView();
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private revision = -1;
  private readonly rowGhost: THREE.InstancedMesh;
  private readonly units: Units;
  /** The towers' planes in the air (the Drone's), drawn from `Tower.craft`. */
  private readonly airframes: Airframes;
  private readonly mineField = new MineField();
  private readonly miniTurrets = new MiniTurrets();
  private readonly vfx: Vfx;
  private readonly post: PostPipeline;
  private readonly sun = new THREE.DirectionalLight(0xffd2a4, 3);
  private readonly marker = new THREE.Group();
  private readonly rangeRing: THREE.Mesh;
  /** In a stage with walls: the road inside the ring, a bright dot where the gun has a line of fire and a dull one where a wall hides it. */
  private readonly sightDots: THREE.InstancedMesh;
  /** The reach of the lava vent that burns this wave (bright) or the next (faint, pulsing). */
  private readonly ventRing: THREE.Mesh;
  private readonly roadSamples = new WeakMap<LaneMap, { x: number; z: number }[]>();
  private readonly rangeMaterial: THREE.ShaderMaterial;
  private readonly aimMaterial: THREE.ShaderMaterial;
  private readonly aimGeometry: THREE.PlaneGeometry;
  private readonly aimMarks: THREE.Mesh[] = [];
  private readonly tileFrame: THREE.Mesh;
  private readonly ghosts = new Map<TowerKind, THREE.Group>();
  private readonly ghostMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
  private envTarget: THREE.WebGLRenderTarget | null = null;
  /** The sky of the look on show, prefiltered to light the buildings (desktop), and the look it was made for. */
  private buildingSky: { target: THREE.WebGLRenderTarget; look: Look } | null = null;
  private time = 0;
  private danger = 0;
  /** When the siege base was last bitten, so a long attack warns once instead of throbbing. */
  private bittenAt = -Infinity;
  private portalPulse = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  hitStop = 0;
  reducedMotion = false;
  /** Clock for scenery motion (wind, weather, biome props): a tenth of the pace under reduced motion. */
  private sceneryTime = 0;
  /** Camera shakes applied so far, for the diagnostics. */
  shakes = 0;
  private stripAmount = 0;
  private stripFrom = 0;
  private stripTo = 0;
  private readonly boss = { on: false, phase: '', strip: 0, charges: 0 };
  /** Dynamic resolution: lowered when frames run long, restored when there is headroom. */
  resolutionScale = 1;
  private slowTime = 0;
  private fastTime = 0;
  private frameAverage = 16;

  constructor(private readonly canvas: HTMLCanvasElement, readonly quality: Quality, private readonly art: Art) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;

    const rng = createSeededRandom(7);
    this.materials = createMaterials(rng);
    this.environment = new Environment(this.materials, rng, quality === 'low');
    // Low tier: enemies rely on contact blobs and the shadow map only re-renders when the board changes.
    this.units = new Units(this.materials, art.bugs, art.towers, quality === 'high');
    // Upload the shared textures while the loading screen is still up, not on first sight.
    for (const map of [...this.units.uploads, ...Object.values(art.bugs.mite.maps!)]) this.renderer.initTexture(map);
    if (quality === 'low') this.renderer.shadowMap.autoUpdate = false;
    this.vfx = new Vfx(createSeededRandom(99), {
      shake: (a) => { if (!this.reducedMotion) { this.shakes += 1; this.rig.addShake(a); } },
      shockwave: (p, s) => this.post.shockwave(p, s),
      flash: (c, a) => { if (!this.reducedMotion) this.post.flash(c, a); },
      hitStop: (s) => { if (!this.reducedMotion) this.hitStop = Math.max(this.hitStop, s); },
    }, quality === 'low');
    this.vfx.setPortal(this.environment.portalPosition);
    this.airframes = new Airframes(art.aircraft ?? null, quality === 'low');
    this.scene.add(this.airframes.group, this.mineField.group, this.miniTurrets.group);
    this.horde = new Horde(art.bugs, this.units.shell, quality);
    this.scene.add(this.environment.group, this.units.group, this.vfx.group, this.horde.group, this.crates.group);
    this.scene.background = this.environment.bakeBackdrop(this.renderer);
    // Distance haze: the desert fades into the same dust that fills the horizon.
    this.scene.fog = new THREE.Fog(new THREE.Color(...LOOKS.aurora.fog.color), 30, 74);
    this.createLights();
    this.createEnvironmentMap();
    this.lightBuildings();
    this.post = new PostPipeline(this.renderer, this.scene, this.rig.camera, quality);

    this.rangeMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uRadius: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime; uniform float uRadius; varying vec2 vUv;
        void main() {
          float r = length(vUv); if (r > 1.0) discard;
          float edge = smoothstep(1.0 - 0.06 / uRadius, 1.0 - 0.025 / uRadius, r);
          float dash = step(0.35, fract(atan(vUv.y, vUv.x + 1e-5) * uRadius * 2.2 - uTime * 0.6));
          float inner = smoothstep(0.4, 1.0, r) * 0.13 + 0.035;
          gl_FragColor = vec4(uColor, max(edge * (0.45 + dash * 0.5), inner));
        }`,
    });
    this.rangeRing = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.rangeMaterial);
    this.rangeRing.renderOrder = 8;
    // The Mortar's reticle: the blast ring where the gun is told to fire, with a cross at the centre. Always shown, selected or not.
    this.aimMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uColor: { value: new THREE.Color(0xffb45a) }, uTime: { value: 0 }, uRadius: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime; uniform float uRadius; varying vec2 vUv;
        void main() {
          float r = length(vUv); if (r > 1.0) discard;
          float w = 0.08 / uRadius;
          float ring = step(1.0 - w, r);
          float dash = step(0.35, fract(atan(vUv.y, vUv.x + 1e-5) * uRadius * 1.6 - uTime * 0.5));
          float bar = max(step(abs(vUv.x), w * 0.5) * step(abs(vUv.y), 0.3), step(abs(vUv.y), w * 0.5) * step(abs(vUv.x), 0.3));
          gl_FragColor = vec4(uColor, max(ring * (0.5 + dash * 0.5), max(bar * 0.9, 0.07)));
        }`,
    });
    this.aimGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const frame = new THREE.RingGeometry(0.6, 0.68, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
    this.tileFrame = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    this.tileFrame.renderOrder = 9;
    this.marker.add(this.rangeRing, this.tileFrame);
    this.scene.add(this.marker);
    this.sightDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.12, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }), 220);
    this.sightDots.renderOrder = 9;
    this.sightDots.frustumCulled = false;
    this.sightDots.count = 0;
    this.scene.add(this.sightDots);
    this.ventRing = new THREE.Mesh(new THREE.RingGeometry(TERRAIN.ventReach + 0.42, TERRAIN.ventReach + 0.52, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe0621e, transparent: true, opacity: 0.8, depthWrite: false }));
    this.ventRing.renderOrder = 8;
    this.ventRing.visible = false;
    this.scene.add(this.ventRing);
    this.rowGhost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.88, 0.5, 0.88).translate(0, 0.25, 0),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false }), 30);
    this.rowGhost.setColorAt(0, new THREE.Color());
    this.rowGhost.count = 0;
    this.rowGhost.frustumCulled = false;
    this.scene.add(this.rowGhost);
  }

  /** Swaps scenery, framing and light rig to the field of this mode. */
  private setMode(mode: 'lane' | 'siege'): void {
    if (mode === 'siege' && !this.siege) {
      const environment = new Environment(this.materials, createSeededRandom(11), this.quality === 'low', 'siege');
      const structures = new Structures(this.materials, this.art.base, this.quality === 'low');
      // Moving shadows only where the shadow map is redrawn every frame.
      const soldiers = new SoldierView(this.art.soldier.parts, this.art.soldier.maps, this.quality === 'high');
      const fx = new SiegeFx(this.materials);
      this.scene.add(environment.group, structures.group, soldiers.group, fx.group);
      this.siege = { environment, structures, soldiers, fx };
    }
    this.mode = mode;
    const siege = mode === 'siege';
    this.environment.group.visible = !siege && !this.stage;
    if (this.siege) { this.siege.environment.group.visible = siege && !this.stage; this.siege.structures.group.visible = siege; this.siege.soldiers.group.visible = siege; this.siege.fx.group.visible = siege; }
    if (this.stage) this.stage.environment.group.visible = this.stage.layout === mode;
    this.vfx.setPortal(siege ? null : (this.stage?.environment ?? this.environment).portalPosition);
    const cam = this.sun.shadow.camera;
    cam.left = siege ? -16 : -12; cam.right = siege ? 16 : 12; cam.top = siege ? 13 : 9; cam.bottom = siege ? -13 : -9;
    cam.far = siege ? 48 : 34;
    this.sun.position.set(...this.look.lights.key.pos).multiplyScalar(siege ? 1.35 : 1);
    cam.updateProjectionMatrix();
    this.rig.setBoard(siege ? SIEGE_BOARD : this.laneBoard);
    if (this.width) this.frame();
    this.occupancyDirty = true;
    this.revision = -1;
    this.shadowRefresh = 1;
  }

  private frame(): void {
    this.rig.setViewport(this.width, this.height, this.insets);
    // The siege camera stands farther back, so the haze starts farther out.
    const near = this.mode === 'siege' ? Math.max(30, this.rig.framingDistance * this.look.fog.nearScale) : 30;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = near;
    fog.far = near + 44;
  }

  private createLights(): void {
    // Night sky above, warm bounce off the sand below, a low warm key and a cold moon rim.
    // Small screens get more fill: dark gun metal must still stand off the plates.
    const phone = this.quality === 'low';
    this.hemi = new THREE.HemisphereLight(0x9aa8d8, 0x8a5a36, phone ? 1.9 : 1.15);
    this.scene.add(this.hemi);
    this.sun.position.set(-8, 11, 7);
    if (phone) this.sun.intensity = 3.7;
    this.sun.castShadow = true;
    const size = this.quality === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    const cam = this.sun.shadow.camera;
    cam.left = -12; cam.right = 12; cam.top = 9; cam.bottom = -9; cam.near = 4; cam.far = 34;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);
    this.rim = new THREE.DirectionalLight(0x7f9dff, 1.5);
    this.rim.position.set(7, 5, -10);
    this.scene.add(this.rim);
    if (!phone) for (let i = 0; i < 4; i++) {
      const flood = new THREE.SpotLight(0xffffff, 0, 16, 0.5, 0.85, 1.3);
      this.scene.add(flood, flood.target);
      this.floods.push(flood);
    }
  }

  /** The scenery of the stage on show: haze, the three lights and the exposure. */
  private applyLook(look: Look): void {
    this.look = look;
    const phone = this.quality === 'low';
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setRGB(...look.fog.color);
    this.renderer.toneMappingExposure = look.exposure;
    this.hemi.color.setHex(look.lights.hemiSky);
    this.hemi.groundColor.setHex(look.lights.hemiGround);
    this.hemi.intensity = look.lights.hemi[phone ? 1 : 0];
    this.sun.color.setHex(look.lights.key.color);
    this.sun.intensity = look.lights.key.intensity[phone ? 1 : 0];
    this.sun.position.set(...look.lights.key.pos).multiplyScalar(this.mode === 'siege' ? 1.35 : 1);
    this.rim.color.setHex(look.lights.rim.color);
    this.rim.intensity = look.lights.rim.intensity;
    this.rim.position.set(...look.lights.rim.pos);
    const night = (look as Partial<CampaignLook>).night ?? null;
    this.post.setGrade(night?.grade ?? null);
    shellLook.uShell.value = night?.shell ?? 1;
    const rim = night?.shellRim ?? SHELL_RIM;
    // A phone has no floodlights and shows a bug a few pixels wide: its outline is what tells one from the next.
    const lift = night && phone ? PHONE_RIM : 1;
    shellLook.uShellRim.value.set(rim[0] * lift, rim[1] * lift, rim[2] * lift);
    this.scene.environmentIntensity = night ? 0.5 : 0.85;
    const spots = night ? (this.stage?.environment ?? this.environment).floodSpots : [];
    this.floods.forEach((flood, i) => {
      const spot = spots[i];
      flood.intensity = spot && night ? night.flood.intensity * spot.power : 0;
      if (!spot || !night) return;
      flood.color.setHex(spot.color ?? night.flood.color);
      flood.position.set(spot.from[0], spot.from[1], spot.from[2]);
      flood.target.position.set(spot.x, 0, spot.z);
      flood.angle = spot.angle;
    });
    this.horde.setMouths(this.stage?.layout ?? this.mode, night ? (this.stage?.environment ?? this.environment).mouths : null);
    this.shadowRefresh = 1;
  }

  get lookId(): string { return this.look.id; }
  get aircraftInfo() { return this.airframes.describe(this.rig.camera); }

  /** The Ram's phase and what is drawn for it, or null while there is none. */
  get bossInfo(): { phase: string; strip: number; charges: number } | null {
    return this.boss.on ? { phase: this.boss.phase, strip: this.boss.strip, charges: this.boss.charges } : null;
  }

  /** Length of the lane route the field on show draws (0 for a siege field). */
  get fieldPath(): number {
    return (this.stage?.environment ?? (this.mode === 'siege' && this.siege ? this.siege.environment : this.environment)).drawnPath;
  }

  /** What the redesigned sieges have on the field right now: holes, the next hole's mark, the transport and its street. */
  get siegeFxInfo(): { holes: number; warning: boolean; convoy: boolean; trail: number } | null { return this.mode === 'siege' && this.siege ? this.siege.fx.info : null; }

  /** What the field on show holds: burrows, rock outcrops and the landmark. */
  get fieldInfo(): { burrows: number; rocks: number; landmark: string } {
    return (this.stage?.environment ?? (this.mode === 'siege' && this.siege ? this.siege.environment : this.environment)).info;
  }

  /**
   * Shows the scenery of a stage. The built-in field is used while the look is `aurora` and the map is the free-play
   * one; otherwise the stage gets a field of its own, built once and thrown away when another stage is shown.
   */
  applyStage(layout: 'lane' | 'siege', look: Look, map: LaneMap | SiegeMap, low = false): void {
    this.laneBoard = low ? LANE_CAMPAIGN_BOARD : LANE_BOARD;
    const builtIn = look === LOOKS.aurora && (map === FREE_LANE_MAP || map === FREE_SIEGE_MAP);
    const same = !!this.stage && this.stage.layout === layout && this.stage.look === look && this.stage.map === map;
    if (this.stage && (builtIn || !same)) {
      this.scene.remove(this.stage.environment.group);
      this.stage.environment.dispose();
      this.stage = null;
    }
    if (!builtIn && !this.stage) {
      const environment = new Environment(this.materials, createSeededRandom(layout === 'lane' ? 7 : 11), this.quality === 'low', layout, look, map);
      this.scene.add(environment.group);
      this.stage = { environment, layout, look, map };
      this.stageBuilds += 1;
    }
    this.applyLook(look);
    this.scene.background = (this.stage?.environment ?? this.environment).bakeBackdrop(this.renderer);
    this.lightBuildings();
    if (this.width) this.frame();
    this.setMode(this.mode);
  }

  /** Puts a landmark model in the stage on show, if that stage still wears this look. */
  setStageLandmark(look: Look, art: LandmarkArt | null): void {
    if (this.stage && this.stage.look === look) this.stage.environment.setLandmark(art);
  }

  /** Compiles the shaders of what is on show without drawing it (the briefing screen is up meanwhile). */
  warmUp(): void {
    void this.precompile();
  }

  /**
   * Compiles every shader of the scene in the background (KHR_parallel_shader_compile) and resolves once they are ready, so the
   * first frame does not stall on dozens of synchronous compiles. Never rejects: a frame drawn without it compiles as before.
   */
  precompile(): Promise<void> {
    // The scene is only ever drawn into the post buffer (linear, no tone mapping). Compiling against the screen would build a second,
    // never-used variant of every lit material, doubling the work instead of saving it.
    const previous = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.post.sceneTarget);
    try {
      return this.renderer.compileAsync(this.scene, this.rig.camera).then(() => undefined, () => undefined);
    } finally {
      this.renderer.setRenderTarget(previous);
    }
  }

  /** Back to the built-in night desert of free play. */
  clearStage(): void {
    if (!this.stage && this.look === LOOKS.aurora && this.laneBoard === LANE_BOARD) return;
    this.applyStage(this.mode, LOOKS.aurora, this.mode === 'lane' ? FREE_LANE_MAP : FREE_SIEGE_MAP);
  }

  /** For the diagnostics: whose sky lights the buildings, through a map or through the shader, and whether their occlusion pass runs. */
  get buildingLight(): { sky: string; map: boolean; occlusion: boolean } {
    return { sky: this.look.id, map: this.buildingSky?.look === this.look, occlusion: this.post.occluding };
  }

  /** Every building is lit by the sky of the look on show. A phone works that sky out in the shader; desktop bakes it into a map. */
  private lightBuildings(force = false): void {
    if (!force && this.buildingSky?.look === this.look) return;
    setBuildingSky(this.look);
    setSceneryDust(this.look);
    if (this.quality === 'low') return;
    const previous = this.buildingSky?.target;
    this.buildingSky = { target: bakeBuildingSky(this.renderer, (this.stage?.environment ?? this.environment).sky), look: this.look };
    previous?.dispose();
  }

  /** Studio-style IBL made from emissive softboxes, so metals have something to reflect. */
  private createEnvironmentMap(): void {
    this.envTarget?.dispose();
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x140e0c);
    const geometry = new THREE.PlaneGeometry(1, 1);
    const panel = (color: number, intensity: number, x: number, y: number, z: number, w: number, h: number) => {
      const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, 1);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    panel(0xb9c8f0, 2.4, 0, 9, 1, 9, 5);
    panel(0xff9a4c, 2.2, 10, 2, -3, 3, 7);
    panel(0x6684ff, 1.2, -10, 1, -2, 3, 5);
    panel(0xffd9a8, 2.4, -6, 5, 8, 5, 3);
    panel(0x6b3a1c, 1.1, 0, -8, 0, 14, 14);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    geometry.dispose();
    room.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose());
  }

  resize(insets: Insets, force = false): void {
    this.insets = insets;
    const width = Math.max(1, this.canvas.clientWidth), height = Math.max(1, this.canvas.clientHeight);
    // Phones are fill-rate bound: 1.25 instead of 1.5 takes a quarter off the GPU frame for detail a phone screen barely shows.
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 1.75 : 1.25) * this.resolutionScale;
    if (!force && width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width; this.height = height; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.post.setSize(width, height, dpr);
    // The first thing to go when the frame rate does not hold.
    this.post.setOcclusion(this.resolutionScale > 0.75);
    this.frame();
  }

  /** Re-renders GPU-only content (baked sky and reflections) after a lost WebGL context. */
  restore(): void {
    this.scene.background = (this.stage?.environment ?? this.environment).bakeBackdrop(this.renderer);
    this.createEnvironmentMap();
    this.lightBuildings(true);
    this.shadowRefresh = 1;
  }

  /** Call once per live frame with the real frame time in seconds. */
  adapt(dt: number): void {
    this.frameAverage += (Math.min(dt * 1000, 60) - this.frameAverage) * 0.05;
    this.slowTime = this.frameAverage > 20.5 ? this.slowTime + dt : 0;
    this.fastTime = this.frameAverage < 14 ? this.fastTime + dt : 0;
    if (this.slowTime > 1.5 && this.resolutionScale > 0.66) { this.resolutionScale = Math.max(0.65, this.resolutionScale - 0.1); this.slowTime = 0; }
    if (this.fastTime > 6 && this.resolutionScale < 1) { this.resolutionScale = Math.min(1, this.resolutionScale + 0.1); this.fastTime = 0; }
  }

  handle(event: SimEvent): void {
    this.vfx.handle(event);
    if (event.type === 'kill') this.units.fell(event.kind, event.x, event.z);
    if (event.type === 'spawn') this.portalPulse = 1;
    if (event.type === 'leak') {
      if (this.mode === 'lane') this.danger = 1;
      else {
        if (this.time - this.bittenAt > 5) this.danger = 0.8;
        this.bittenAt = this.time;
      }
    }
    if (event.type === 'place' || event.type === 'sell') this.occupancyDirty = true;
    const built = event.type === 'place' || event.type === 'sell' || event.type === 'upgrade';
    if (built || (event.type === 'wall' && event.op !== 'hit')) this.shadowRefresh = 0.7;
  }

  private occupancyDirty = true;
  private shadowRefresh = 1;

  /** Translucent blocks along the wall run: amber where it will be built, red where it will not. */
  private updateRow(sim: CombatSim, cursor: Cursor): void {
    let count = 0;
    if (sim.mode === 'siege' && cursor.build === 'wall') {
      const tiles = cursor.row?.length ? cursor.row : cursor.tile ? [cursor.tile] : [];
      let funds = Math.floor(sim.credits / WALL.cost);
      const m = new THREE.Matrix4(), color = new THREE.Color();
      for (const t of tiles.slice(0, 30)) {
        const ok = funds > 0 && sim.canBuild(t.col, t.row);
        if (ok) funds--;
        this.rowGhost.setMatrixAt(count, m.makeTranslation(siegeMap.tileX(t.col), 0, siegeMap.tileZ(t.row)));
        this.rowGhost.setColorAt(count++, color.setHex(ok ? 0xffc457 : 0xff3355));
      }
    }
    this.rowGhost.count = count;
    this.rowGhost.visible = count > 0;
    this.rowGhost.instanceMatrix.needsUpdate = true;
    this.rowGhost.instanceColor!.needsUpdate = true;
  }

  /** One reticle ring per tower that has been told where to fire. */
  private updateAims(sim: CombatSim): void {
    this.aimMaterial.uniforms.uTime.value = this.time;
    let n = 0, widest = 1;
    for (const t of sim.towers) {
      if (!t.aim) continue;
      let mark = this.aimMarks[n];
      if (!mark) {
        mark = new THREE.Mesh(this.aimGeometry, this.aimMaterial);
        mark.renderOrder = 8;
        this.scene.add(mark);
        this.aimMarks.push(mark);
      }
      // A drone's reticle is the circle its plane flies; a gun's is its blast.
      const radius = t.kind === 'drone' ? sim.stats(t).orbit ?? 2.5 : sim.stats(t).splash || 1.5;
      mark.visible = true;
      mark.position.set(t.aim.x, 0.1, t.aim.z);
      mark.scale.setScalar(radius);
      widest = Math.max(widest, radius);
      n++;
    }
    for (; n < this.aimMarks.length; n++) this.aimMarks[n].visible = false;
    // One shared material cannot carry two radii: the dash density follows the largest ring on show, which is only a look.
    this.aimMaterial.uniforms.uRadius.value = widest;
  }

  /** Marks the road a gun on this tile reaches: seen or hidden by a wall. Only stages with walls show it. */
  private updateSight(map: LaneMap, col: number, row: number, radius: number, direct: boolean, color: number): void {
    let road = this.roadSamples.get(map);
    if (!road) {
      road = [];
      const probe = { x: 0, z: 0, dx: 0, dz: 0 };
      map.routes.forEach((r, i) => { for (let d = 0.25; d < (i === 0 ? r.length : r.merge); d += 0.5) { r.samplePath(d, probe); road!.push({ x: probe.x, z: probe.z }); } });
      this.roadSamples.set(map, road);
    }
    const ox = map.tileX(col), oz = map.tileZ(row);
    const m = new THREE.Matrix4(), tint = new THREE.Color();
    let n = 0;
    for (const p of road) {
      if (n >= 220 || Math.hypot(p.x - ox, p.z - oz) > radius) continue;
      const seen = !direct || map.sees(col, row, p.x, p.z);
      this.sightDots.setMatrixAt(n, m.makeScale(seen ? 1 : 0.6, 1, seen ? 1 : 0.6).setPosition(p.x, 0.11, p.z));
      this.sightDots.setColorAt(n, tint.setHex(seen ? color : 0x8a2f24));
      n++;
    }
    this.sightDots.count = n;
    this.sightDots.instanceMatrix.needsUpdate = true;
    if (this.sightDots.instanceColor) this.sightDots.instanceColor.needsUpdate = true;
  }

  /** The ring round the vent that burns now (steady) or wakes next wave (pulsing): every pad inside it is down for that wave. */
  private updateVent(sim: CombatSim): void {
    const lane = sim.mode === 'lane' ? (sim as Sim) : null;
    const now = lane && lane.map.vents.length ? lane.ventNow : -1;
    const next = lane && lane.map.vents.length ? lane.ventNext : -1;
    const vent = now >= 0 ? now : next;
    this.ventRing.visible = vent >= 0 && !sim.over;
    if (!this.ventRing.visible || !lane) return;
    const [c, r] = lane.map.vents[vent];
    this.ventRing.position.set(lane.map.tileX(c), 0.1, lane.map.tileZ(r));
    (this.ventRing.material as THREE.MeshBasicMaterial).opacity = now >= 0 ? 0.85 : 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(this.time * 4));
  }

  private updateCursor(sim: CombatSim, cursor: Cursor): void {
    for (const ghost of this.ghosts.values()) ghost.visible = false;
    this.marker.visible = false;
    this.sightDots.count = 0;
    const walled = sim.mode === 'lane' && (sim as Sim).map.walls ? (sim as Sim).map : null;
    const laneMap = sim.mode === 'lane' ? (sim as Sim).map : null;
    this.updateRow(sim, cursor);
    const { tileX, tileZ } = sim.mode === 'siege' ? siegeMap : lane;
    let x = 0, z = 0, radius = 0, color = 0xffffff, showFrame = false;
    if (cursor.strike) {
      x = cursor.strike.x; z = cursor.strike.z; radius = STRIKE.radius; color = 0xffa63d;
    } else if (cursor.build && cursor.build !== 'wall' && cursor.tile) {
      const { col, row } = cursor.tile;
      const spec = TOWERS[cursor.build];
      const valid = sim.canBuild(col, row);
      const affordable = sim.credits >= spec.levels[0].cost;
      x = tileX(col); z = tileZ(row);
      color = valid && affordable ? spec.color : 0xff3355;
      const high = laneMap?.tileType(col, row) === 'high';
      radius = valid ? spec.levels[0].range * (high ? 1 + TERRAIN.highRange : 1) : 0;
      showFrame = true;
      if (valid && walled) this.updateSight(walled, col, row, radius, !high && !ARCING.includes(cursor.build), spec.color);
      if (valid) {
        let ghost = this.ghosts.get(cursor.build);
        if (!ghost) {
          ghost = this.units.buildGhost(cursor.build, this.ghostMaterial);
          this.ghosts.set(cursor.build, ghost);
          this.scene.add(ghost);
        }
        ghost.visible = true;
        ghost.position.set(x, 0.04 + (high ? TERRAIN.lift : 0), z);
        this.ghostMaterial.color.setHex(color);
      }
    } else if (cursor.selected) {
      x = cursor.selected.x; z = cursor.selected.z;
      radius = sim.stats(cursor.selected).range;
      color = TOWERS[cursor.selected.kind].color;
      if (walled) this.updateSight(walled, cursor.selected.col, cursor.selected.row, radius, !cursor.selected.high && !ARCING.includes(cursor.selected.kind), color);
      showFrame = true;
    } else if (cursor.picked) {
      x = tileX(cursor.picked.col); z = tileZ(cursor.picked.row);
      showFrame = true;
      color = 0xffc457;
    } else if (cursor.tile && cursor.build !== 'wall') {
      if (!sim.canBuild(cursor.tile.col, cursor.tile.row)) return;
      x = tileX(cursor.tile.col); z = tileZ(cursor.tile.row);
      showFrame = true;
      color = 0xe6e2a6;
    } else return;
    this.marker.visible = true;
    this.marker.position.set(x, 0.09, z);
    this.rangeRing.visible = radius > 0;
    this.rangeRing.scale.setScalar(radius || 1);
    this.rangeMaterial.uniforms.uRadius.value = radius || 1;
    this.rangeMaterial.uniforms.uColor.value.setHex(color);
    this.tileFrame.visible = showFrame;
    this.tileFrame.scale.setScalar(1 + Math.sin(this.time * 5) * 0.03);
    (this.tileFrame.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  /** @param dt effect time step; 0 freezes all animation for screenshots. */
  render(sim: CombatSim, cursor: Cursor, dt: number, extraTower: Tower | null = null): void {
    if (sim.mode !== this.mode) this.setMode(sim.mode);
    this.time += dt;
    this.sceneryTime += dt * (this.reducedMotion ? 0.1 : 1);
    this.danger = Math.max(0, this.danger - dt * 1.4);
    this.portalPulse = Math.max(0, this.portalPulse - dt * 2);
    const lowLives = sim.lives > 0 && sim.lives <= sim.maxLives * 0.3 && !sim.over ? 0.25 + Math.sin(this.time * 4) * 0.1 : 0;
    const danger = Math.max(this.danger, sim.phase === 'lost' ? 0.55 : lowLives);
    const field = this.stage?.environment ?? (this.mode === 'siege' ? this.siege!.environment : this.environment);
    const siegeSim = sim.mode === 'siege' ? sim as SiegeSim : null;
    if (this.occupancyDirty || (siegeSim && siegeSim.revision !== this.revision)) {
      const taken = siegeSim ? siegeSim.structures : sim.towers;
      field.setOccupied(new Set(taken.map((t) => `${t.col},${t.row}`)));
      if (siegeSim && siegeSim.revision !== this.revision) { this.revision = siegeSim.revision; this.shadowRefresh = Math.max(this.shadowRefresh, 0.2); }
      this.occupancyDirty = false;
    }
    field.update(this.time, danger, this.portalPulse, sim.enemies, this.rig.camera, this.sceneryTime);
    // The Ram's warning: the stretch it is about to run glows on the lane until it has run it.
    const ram = sim.mode === 'lane' ? sim.enemies.find((e) => e.boss) : undefined;
    const warning = !!ram && (ram.boss!.phase === 'warn' || ram.boss!.phase === 'charge');
    if (warning) {
      this.stripFrom = ram!.boss!.from;
      this.stripTo = ram!.boss!.to;
      this.stripAmount = Math.max(this.stripAmount, 0.15);
    }
    this.stripAmount += ((warning ? 1 : 0) - this.stripAmount) * Math.min(1, dt * (warning ? 8 : 14));
    if (!warning && this.stripAmount < 0.01) this.stripAmount = 0;
    field.setBossStrip(this.stripFrom, this.stripTo, this.stripAmount, !this.reducedMotion);
    this.boss.on = !!ram;
    if (ram) { this.boss.phase = ram.boss!.phase; this.boss.charges = ram.boss!.charges; this.boss.strip = field.bossStripLit; }
    if (siegeSim) {
      this.siege!.structures.update(siegeSim, this.time, danger);
      this.siege!.fx.update(siegeSim, this.time);
      this.siege!.soldiers.update(siegeSim.squad.soldiers, this.time, this.rig.camera.position, this.quality === 'high' ? 9 : 6);
    }
    this.updateHero(sim.commander);
    this.crates.update(sim, this.time);
    this.units.update(sim, this.time, extraTower, this.rig.camera.position);
    this.horde.update(sim, this.time);
    this.airframes.update(sim.towers, dt);
    this.mineField.update(sim.mines, dt);
    this.miniTurrets.update(sim.minis);
    this.rig.update(dt, this.time);
    if (this.mode === 'siege') {
      // The haze follows the distance the camera has now, so zooming out does not wash the picture out
      // and zooming in does not darken it.
      const fog = this.scene.fog as THREE.Fog;
      fog.near = Math.max(30, this.rig.currentDistance * this.look.fog.nearScale);
      fog.far = fog.near + 44;
    }
    this.vfx.update(dt, this.rig.camera, sim.globs.length ? [...sim.projectiles, ...sim.globs] : sim.projectiles, sim.zones);
    this.rangeMaterial.uniforms.uTime.value = this.time;
    this.updateCursor(sim, cursor);
    this.updateVent(sim);
    this.updateAims(sim);
    if (this.shadowRefresh > 0) {
      this.shadowRefresh -= Math.max(dt, 1 / 60);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.info.reset();
    this.post.render(dt, this.rig.camera, danger * 0.6, !this.reducedMotion);
  }

  enemyScreenPosition(kind: keyof typeof ENEMIES, x: number, z: number): { x: number; y: number } {
    return this.rig.project(x, ENEMIES[kind].hover, z);
  }

  /** Draws the Commander, if this run has one, and a ring where he is walking to. */
  private updateHero(c: Commander | null): void {
    if (!c) { if (this.hero) this.hero.view.group.visible = this.hero.goal.visible = false; return; }
    if (!this.hero) {
      const view = new SoldierView(this.art.soldier.parts, this.art.soldier.maps, this.quality === 'high',
        { max: 1, respawn: COMMANDER.respawn, size: 1.75, ring: { inner: 0.34, outer: 0.44, color: 0xffd36b }, name: 'commander' });
      const goal = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.8, depthWrite: false }));
      goal.name = 'commander-goal';
      goal.renderOrder = 6;
      this.scene.add(view.group, goal);
      this.hero = { view, goal };
    }
    this.hero.view.group.visible = true;
    this.hero.view.update([c], this.time, this.rig.camera.position, this.quality === 'high' ? 9 : 6);
    const goal = this.hero.goal;
    goal.visible = !!c.goal;
    if (c.goal) {
      goal.position.set(c.goal.x, 0.03, c.goal.z);
      goal.scale.setScalar(1 + Math.sin(this.time * 6) * 0.12);
    }
  }

  reset(): void {
    this.vfx.clear();
    this.units.clearCorpses();
    this.siege?.soldiers.reset();
    this.hero?.view.reset();
    this.post.clear();
    this.danger = 0;
    this.bittenAt = -Infinity;
    this.hitStop = 0;
    this.occupancyDirty = true;
    this.shadowRefresh = 1;
  }

  /** Free look: the camera orbits and enemy health bars step out of the picture. */
  setFreeLook(on: boolean): void {
    if (on) this.rig.startFreeLook(); else this.rig.endFreeLook();
    this.units.setBarsVisible(!on);
    this.siege?.structures.setBarsVisible(!on);
    this.siege?.fx.setBarsVisible(!on);
    this.siege?.soldiers.setBarsVisible(!on);
    this.hero?.view.setBarsVisible(!on);
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.vfx.reducedMotion = on;
  }

  dispose(): void {
    this.environment.dispose();
    this.siege?.environment.dispose();
    this.stage?.environment.dispose();
    this.siege?.structures.dispose();
    this.siege?.fx.dispose();
    this.siege?.soldiers.dispose();
    if (this.hero) { this.hero.view.dispose(); this.hero.goal.geometry.dispose(); (this.hero.goal.material as THREE.Material).dispose(); }
    this.rowGhost.geometry.dispose();
    (this.rowGhost.material as THREE.Material).dispose();
    this.horde.dispose();
    this.crates.dispose();
    this.units.dispose();
    this.vfx.dispose();
    this.post.dispose();
    this.rangeRing.geometry.dispose();
    this.ventRing.geometry.dispose();
    (this.ventRing.material as THREE.Material).dispose();
    this.sightDots.geometry.dispose();
    (this.sightDots.material as THREE.Material).dispose();
    this.rangeMaterial.dispose();
    this.aimGeometry.dispose();
    this.aimMaterial.dispose();
    this.tileFrame.geometry.dispose();
    (this.tileFrame.material as THREE.Material).dispose();
    this.ghostMaterial.dispose();
    this.materials.hull.dispose();
    this.materials.glow.dispose();
    this.materials.textures.forEach((t) => t.dispose());
    this.buildingSky?.target.dispose();
    this.envTarget?.dispose();
    this.renderer.dispose();
  }
}
