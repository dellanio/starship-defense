import * as THREE from 'three';
import { AudioEngine } from '../audio/audio.ts';
import { Loop } from '../core/Loop.ts';
import type { Art } from '../render/towerModels.ts';
import type { Quality } from '../render/post.ts';
import { FOCUS, FocusPlanner, sideCenter, sidePressure, type Focus, type FocusBug, type FocusInput } from '../render/focus.ts';
import { BLOWS } from '../sim/blows.ts';
import { PHASES, challengesMet, endingOf, isOpen, medalFor, newRunLog, noteEvent, recordChallenges, recordResult, watchRun, type Challenge, type Phase, carryOn, freshCarry, skillPoints } from './campaign.ts';
import { speakPortuguese } from '../ui/i18n.ts';
import { buyRank, pointsSpent, type SkillRanks } from '../sim/skills.ts';
import type { Difficulty } from '../sim/config.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE, type LaneStage, type SiegeStage, type Carry } from '../sim/stage.ts';
import { FREE_LANE_CATALOG, FREE_SIEGE_CATALOG } from '../sim/catalog.ts';
import { PIECE_HALF, PIECE_HEIGHT, pickPiece, type PieceBox } from '../render/picking.ts';
import { View } from '../render/view.ts';
import { AIMED, TOWERS, type Division, type EnemyKind, type TargetMode, type TowerKind, type TowerSpec } from '../sim/config.ts';
import { MUTATORS, SQUAD } from '../sim/dynamics.ts';
import { activeOf, digitKind, dockOf, neighbour } from '../ui/arsenal.ts';
import * as lane from '../sim/map.ts';
import { RAM, type CombatSim, type Side, type SimEvent } from '../sim/combat.ts';
import * as siegeMap from '../sim/siege/map.ts';
import { SiegeSim } from '../sim/siege/siege.ts';
import { Sim } from '../sim/sim.ts';
import { Ui, type AlertView, type BuildKind, type Screen, type UiAction } from '../ui/ui.ts';
import { Input } from './input.ts';
import { bestKey, loadSave, writeSave, heldSkills } from './storage.ts';
import { armStage, buildScenario, crowd, faceBoss, laneCrowd, TEST_STATES } from './scenarios.ts';
import { LOOKS, type Look, type LookId } from '../render/looks.ts';
import { CAMPAIGN_LOOKS } from '../render/campaignLooks.ts';
import { loadLandmark } from '../render/landmarks.ts';
import type { LaneMap } from '../sim/laneMap.ts';
import type { SiegeMap } from '../sim/siege/siegeMap.ts';

const STEP = 1 / 60;
const MODES: TargetMode[] = ['first', 'strong', 'close'];
type Tile = { col: number; row: number };
const SIDE_NAMES: Record<Side, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };

/** How long the Field Orders screen refuses picks after it appears, in ms (its fade-in is 0.35 s). */
const OFFER_GRACE_MS = 400;

export class Game {
  private readonly save = loadSave();
  private readonly view: View;
  private readonly ui: Ui;
  private readonly audio = new AudioEngine();
  private readonly input: Input;
  private readonly loop = new Loop((dt) => this.update(dt), () => this.render());
  private sim: CombatSim;
  private screen: Screen = 'menu';
  /** The campaign phase being played, or null in free play. */
  private campaign: { phase: Phase; difficulty: Difficulty; sector: number; carry: Carry } | null = null;
  /** What the run in progress did, for the challenges of its phase. */
  private runLog = newRunLog();
  /** The challenges the finished run met. */
  private runMet: Challenge['id'][] = [];
  private returnScreen: Screen = 'menu';
  private build: BuildKind | null = null;
  /** The division tab chosen in the build menu; null until one is, then the first with a tower is shown. */
  private division: Division | null = null;
  private selectedId: number | null = null;
  /** Siege: the wall piece picked for repair or sale. */
  private pickedId: number | null = null;
  /** Siege: where the wall run being drawn started, and the run itself. */
  private rowStart: Tile | null = null;
  private row: Tile[] | null = null;
  /** Touch: a drawn run waiting for Deploy. */
  private pendingRow: Tile[] | null = null;
  /** What was on screen when a stroke began, given back if it turns out to be a camera gesture. */
  private beforeStroke: { pendingRow: Tile[] | null; pendingTile: Tile | null; selectedId: number | null; pickedId: number | null } | null = null;
  /** Siege: credits earned since the last floating total, and where the latest kill was. */
  private earned = { credits: 0, x: 0, y: 0, z: 0, wait: 0 };
  /** Seconds since the siege base was last bitten. */
  private quietSinceBite = Infinity;
  private hoverTile: Tile | null = null;
  private pendingTile: Tile | null = null;
  private strikeAim: { x: number; z: number } | null = null;
  private striking = false;
  /** Aiming the Supply Drop (campaign abilities): the pointer works as it does for the Strike. */
  private supplying = false;
  /** The next tap on the field sends the Commander there. */
  private commanding = false;
  private speed = 1;
  private accumulator = 0;
  private seed = 1;
  private frame = 0;
  /** When the Field Orders screen last appeared (performance.now ms); Infinity while it is not on show. */
  private offerShownAt = Infinity;
  private resultDelay = 0;
  private frozen = false;
  private freeCamera = false;
  /** Scene held still from the free camera, to look around a single moment. */
  private held = false;
  private frameDt = 0;
  private readonly frameTimes: number[] = [];
  private touch = window.matchMedia('(pointer: coarse)').matches;
  private readonly scratch = new THREE.Vector3();
  private readonly abort = new AbortController();
  private readonly resizeObserver: ResizeObserver;
  private layoutDirty = true;
  private readonly planner = new FocusPlanner();
  private focus: Focus = { kind: 'base', x: 0, z: 0, zoom: 1, side: null };
  private readonly focusBugs: FocusBug[] = [];
  private readonly focusPool: FocusBug[] = [];
  /** Accumulated real frame time: the clock of the automatic camera. */
  private clock = 0;
  private lastMouseMove = -Infinity;
  private heldNow = false;
  /** Seconds until the camera decision runs again (about 12 times a second is plenty). */
  private decideIn = 0;
  private decisions = 0;
  private alertsShown = false;
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };

  constructor(private readonly canvas: HTMLCanvasElement, uiRoot: HTMLElement, art: Art) {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get('quality');
    const preference = forced === 'high' || forced === 'low' ? forced : this.save.settings.quality;
    const quality: Quality = preference !== 'auto' ? preference
      : this.touch && Math.min(window.innerWidth, window.innerHeight) < 900 ? 'low' : 'high';
    this.view = new View(canvas, quality, art);
    this.ui = new Ui(uiRoot, (action) => this.dispatch(action));
    if (this.save.settings.language === 'pt') speakPortuguese(uiRoot);
    this.sim = this.createAttractSim();
    this.input = new Input(canvas, {
      hover: (x, y) => this.hover(x, y),
      leave: () => { this.hoverTile = null; this.strikeAim = null; },
      tap: (x, y, touch) => this.tap(x, y, touch),
      cancel: () => this.cancelTools(),
      pan: (dx, dy, secondary) => {
        if (this.screen !== 'playing') return;
        if (!this.freeCamera) this.view.rig.panByPixels(dx, dy);
        else if (secondary) this.view.rig.orbitPan(dx, dy);
        else this.view.rig.orbitBy(dx, dy);
      },
      zoom: (f, x, y) => {
        if (this.screen !== 'playing') return;
        if (this.freeCamera) this.view.rig.orbitZoom(f);
        else this.view.rig.zoomBy(f, x, y);
      },
      freeLook: () => this.freeCamera,
      painting: () => this.screen === 'playing' && !this.freeCamera && this.build === 'wall' && !!this.siege,
      paintStart: (x, y, touch) => this.paintStart(x, y, touch),
      paintMove: (x, y) => this.paintMove(x, y),
      paintEnd: (x, y, touch) => this.paintEnd(x, y, touch),
      paintCancel: () => this.paintCancel(),
      key: (code, event) => this.key(code, event),
      hold: (x, y) => this.hold(x, y),
    });
    const signal = this.abort.signal;
    window.addEventListener('pointerdown', () => this.audio.unlock(), { signal, capture: true });
    window.addEventListener('keydown', () => this.audio.unlock(), { signal, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'playing') this.setScreen('paused');
      this.audio.setSuspended(document.hidden);
    }, { signal });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (this.screen === 'playing') this.setScreen('paused'); }, { signal });
    canvas.addEventListener('webglcontextrestored', () => this.view.restore(), { signal });
    this.resizeObserver = new ResizeObserver(() => { this.layoutDirty = true; });
    this.resizeObserver.observe(canvas);
    this.resizeObserver.observe(uiRoot.querySelector('#console')!);

    this.applySettings();
    this.setScreen('menu');
    // Test hooks and the tuning panel exist only in development builds.
    if (import.meta.env.DEV) {
      this.installTestHooks();
      if (params.has('debug')) void this.installDebug();
    }
  }

  start(): void { this.loop.start(); }

  /** Compiles the opening scene's shaders behind the loading screen; call before start(). */
  prepare(): Promise<void> { return this.view.precompile(); }

  /** The menu and the journey play a defended field behind their panels. */
  private get attract(): boolean { return this.screen === 'menu' || this.screen === 'journey' || (this.screen === 'skills' && this.skillsFrom === 'journey'); }

  private get siege(): SiegeSim | null { return this.sim instanceof SiegeSim ? this.sim : null; }
  /** The run's simulation, when it fields the Commander. */
  private get hero(): CombatSim | null { return this.sim.commander ? this.sim : null; }

  /** A defended field that plays itself behind the main menu, in the mode chosen there. */
  private createAttractSim(): CombatSim {
    const sim = buildScenario(this.save.settings.mode === 'siege' ? 'siege-battle' : 'active-play', 'commander', 5);
    sim.events.length = 0;
    return sim;
  }

  private setScreen(screen: Screen): void {
    this.screen = screen;
    if (screen === 'menu') { this.campaign = null; this.clearStage(); }
    if (screen !== 'playing') this.setFreeCamera(false);
    const overMenu = screen === 'menu' || screen === 'journey' || screen === 'briefing' || (screen === 'skills' && this.skillsFrom !== 'advance') || ((screen === 'settings' || screen === 'help') && this.returnScreen === 'menu');
    this.ui.setScreen(screen);
    document.body.classList.toggle('over-menu', overMenu);
    this.view.rig.setCinematic(overMenu);
    this.layoutDirty = true;
    if (screen !== 'playing') { this.hoverTile = null; this.strikeAim = null; }
  }

  /** The phase whose briefing is on screen. */
  private briefing: Phase | null = null;

  /** Skill points earned so far, and the ranks bought with them. */
  private get points(): number { return skillPoints(this.save.campaign, this.save.challenges); }
  private get skills(): SkillRanks { return heldSkills(this.save.skills, this.points); }

  /** The simulation of one sector of a phase: a way in, or (past the last of them) the phase itself. */
  private makeStageSim(phase: Phase, carry?: Carry, sector = phase.sectors.length): CombatSim {
    const difficulty = this.save.settings.difficulty;
    const way = phase.sectors[sector];
    if (way) return new Sim(difficulty, this.seed, way.stage, carry);
    return phase.mode === 'siege' ? new SiegeSim(difficulty, this.seed, phase.stage as SiegeStage, carry) : new Sim(difficulty, this.seed, phase.stage as LaneStage, carry);
  }

  /** Puts the scenery of the phase on show, with the camera angle its mode asks for. */
  private showPhase(phase: Phase, sim: CombatSim, lookId: LookId = phase.look): void {
    const map = sim instanceof SiegeSim ? sim.map : (sim as Sim).map;
    const look = CAMPAIGN_LOOKS[lookId];
    this.view.applyStage(sim.mode, look, map, sim.mode === 'lane');
    this.audio.setAmbience(look.ambience);
    // The landmark model comes when it comes; the view drops it if another stage is on show by then.
    if (look.place) void loadLandmark(look.id).then((art) => this.view.setStageLandmark(look, art));
  }

  /** Where the skills screen was opened from. */
  private skillsFrom: Screen = 'journey';

  private showSkills(): void {
    this.ui.renderSkills(this.skills, this.points);
    if (this.screen !== 'skills') this.setScreen('skills');
  }

  private showJourney(): void {
    this.campaign = null;
    this.briefing = null;
    this.clearStage();
    this.sim = this.createAttractSim();
    this.resetRunState();
    this.ui.renderJourney(this.save.campaign, this.save.settings.difficulty, this.save.challenges, this.points - pointsSpent(this.skills));
    this.setScreen('journey');
  }

  private openBriefing(phase: Phase): void {
    this.campaign = null;
    this.briefing = phase;
    this.seed += 1;
    this.sim = this.makeStageSim(phase);
    this.resetRunState();
    this.showPhase(phase, this.sim);
    this.ui.setBriefing(phase, this.save.challenges, this.save.settings.difficulty);
    this.setScreen('briefing');
    // Compile the phase's shaders while the story is read, so the first frame of play does not stall.
    this.view.warmUp();
  }

  /** Starts a sector of the phase: the first one unless told otherwise, with what the sectors before it left. */
  private startCampaignRun(phase: Phase, sector = 0, carry: Carry = freshCarry(this.skills)): void {
    this.seed += 1;
    this.briefing = null;
    const way = phase.sectors[sector];
    this.campaign = { phase, difficulty: this.save.settings.difficulty, sector, carry };
    this.sim = this.makeStageSim(phase, carry, sector);
    this.resetRunState();
    this.showPhase(phase, this.sim, way?.look);
    this.setScreen('playing');
    if (way) this.ui.banner(way.name, way.line);
    else this.ui.banner(`Phase ${phase.n}`, phase.name);
  }

  /** Whether the run on screen is a way in, with more of the phase after it. */
  private get onTheWay(): boolean { return !!this.campaign && this.campaign.sector < this.campaign.phase.sectors.length; }

  /** A won way in: the squad moves up. */
  private advance(): void {
    if (!this.campaign || !this.onTheWay || this.sim.phase !== 'won') return;
    const { phase, sector, carry } = this.campaign;
    this.startCampaignRun(phase, sector + 1, { ...carryOn(phase, this.sim, carry), skills: this.skills });
  }

  /** A won phase earns its medal, kept if it is the best on that difficulty. */
  private recordCampaignResult(): void {
    if (!this.campaign || this.onTheWay || this.sim.phase !== 'won') return;
    recordResult(this.save.campaign, this.campaign.phase, this.campaign.difficulty, medalFor(this.sim.lives, this.sim.maxLives, true));
    watchRun(this.runLog, this.sim);
    this.runMet = challengesMet(this.campaign.phase, this.campaign.difficulty, true, this.runLog);
    recordChallenges(this.save.challenges, this.campaign.phase, this.runMet);
    writeSave(this.save);
  }

  /** Shows the scenery of a stage: its field, haze, lights and the sound bed under the music. */
  private showStage(layout: 'lane' | 'siege', look: Look, map: LaneMap | SiegeMap): void {
    this.view.applyStage(layout, look, map);
    this.audio.setAmbience(look.ambience);
  }

  /** Back to the built-in night desert of free play. */
  private clearStage(): void {
    this.view.clearStage();
    this.audio.setAmbience(LOOKS.aurora.ambience);
  }

  private startRun(): void {
    this.clearStage();
    this.campaign = null;
    this.seed += 1;
    const siege = this.save.settings.mode === 'siege';
    const catalog = this.save.settings.arsenal === 'catalog';
    this.sim = siege
      ? new SiegeSim(this.save.settings.difficulty, this.seed, catalog ? FREE_SIEGE_CATALOG : FREE_SIEGE_STAGE)
      : new Sim(this.save.settings.difficulty, this.seed, catalog ? FREE_LANE_CATALOG : FREE_LANE_STAGE);
    this.resetRunState();
    this.setScreen('playing');
    if (siege) this.ui.banner('Outpost perimeter', 'Reinforce the wall, then start the wave');
    else this.ui.banner('Sector 01', 'Build your defense, then start the wave');
  }

  private setFreeCamera(on: boolean): void {
    if (on === this.freeCamera || (on && (this.screen !== 'playing' || this.sim.over))) return;
    if (on) this.cancelTools();
    this.freeCamera = on;
    this.held = false;
    this.hoverTile = null;
    this.strikeAim = null;
    this.view.setFreeLook(on);
    this.ui.setFreeCamera(on);
    this.layoutDirty = true;
  }

  /** How often each boss's blow has been announced in this run. */
  private readonly blowsTold = new Map<string, number>();

  private resetRunState(): void {
    this.blowsTold.clear();
    this.runLog = newRunLog();
    this.runMet = [];
    this.setFreeCamera(false);
    this.build = null;
    this.division = null;
    this.selectedId = null;
    this.pendingTile = null;
    this.hoverTile = null;
    this.pickedId = null;
    this.row = this.rowStart = this.pendingRow = null;
    this.earned.credits = 0;
    this.striking = false;
    this.supplying = false;
    this.commanding = false;
    this.strikeAim = null;
    this.accumulator = 0;
    this.speed = 1;
    this.resultDelay = 0;
    this.view.reset();
    this.view.rig.resetView();
    this.planner.reset();
    this.focus = { kind: 'base', x: 0, z: 0, zoom: 1, side: null };
    this.ui.clearBanner();
  }

  private cancelTools(): boolean {
    const had = this.build !== null || this.striking || this.supplying || this.commanding || this.selectedId !== null || this.pendingTile !== null || this.pickedId !== null;
    this.pickedId = null;
    this.row = this.rowStart = this.pendingRow = null;
    this.beforeStroke = null;
    this.build = null;
    this.striking = false;
    this.supplying = false;
    this.commanding = false;
    this.strikeAim = null;
    this.selectedId = null;
    this.pendingTile = null;
    return had;
  }

  private get selected() { return this.sim.towers.find((t) => t.id === this.selectedId) ?? null; }

  private get picked() { return this.siege?.structures.find((s) => s.id === this.pickedId) ?? null; }

  private pickTile(x: number, y: number): Tile | null {
    const p = this.view.rig.pick(x, y, this.scratch);
    if (!p) return null;
    if (this.siege) {
      const col = siegeMap.colAt(p.x), row = siegeMap.rowAt(p.z);
      return siegeMap.inside(col, row) ? { col, row } : null;
    }
    // The lane of the stage on show: its own pads and path, not those of free play.
    const map = (this.sim as Sim).map;
    const col = Math.round(p.x + (map.cols - 1) / 2), row = Math.round(p.z + (map.rows - 1) / 2);
    return map.tileType(col, row) ? { col, row } : null;
  }

  private readonly pickRay = new THREE.Ray();

  /** Siege: tells the camera where to look and whether the player is busy with something else. */
  private updateCamera(dt: number): void {
    this.clock += dt;
    const siege = this.siege;
    const rig = this.view.rig;
    this.heldNow = false;
    if ((!siege || this.screen !== 'playing') && this.alertsShown) { this.ui.setAlerts([]); this.alertsShown = false; }
    if (!siege || this.attract || this.screen === 'briefing') return;
    if (this.screen === 'victory' || this.screen === 'defeat') { rig.setFollow(null); return; }
    if (this.screen !== 'playing') { this.heldNow = true; rig.hold(true); return; }
    this.decideIn -= dt;
    if (this.decideIn <= 0) { this.decideIn = 0.08; this.decide(siege); }
    this.heldNow = this.cameraHeld();
    rig.hold(this.heldNow);
  }

  /** Reads the fight and picks the focus and the edge alerts. */
  private decide(siege: SiegeSim): void {
    this.decisions++;
    const bugs = this.focusBugs;
    const enemies = siege.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const b = this.focusPool[i] ??= { x: 0, z: 0, kind: e.kind, attacking: false, atBase: false };
      b.x = e.x; b.z = e.z; b.kind = e.kind; b.attacking = e.attacking; b.atBase = siege.atBase(e);
      bugs[i] = b;
    }
    bugs.length = enemies.length;
    const input: FocusInput = { time: this.clock, calm: siege.phase !== 'running' || enemies.length === 0, bugs, standing: siege.structures };
    this.focus = this.planner.decide(input);
    this.updateAlerts(input);
    this.view.rig.setFollow(this.focus.kind === 'base' ? null : this.focus);
  }

  /** Arrows on the edge of the field toward a side under heavy pressure, or the Queen, when they are out of sight. */
  private updateAlerts(input: FocusInput): void {
    const rig = this.view.rig;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, inset = 30;
    const left = this.insets.left + inset, top = this.insets.top + inset;
    const right = w - this.insets.right - inset, bottom = h - this.insets.bottom - inset;
    const list: AlertView[] = [];
    const add = (id: string, text: string, label: string, x: number, z: number): void => {
      const p = rig.project(x, 0.5, z);
      if (p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) return;
      const cx = (left + right) / 2, cy = (top + bottom) / 2, dx = p.x - cx, dy = p.y - cy;
      const k = Math.min((right - left) / 2 / Math.max(1e-6, Math.abs(dx)), (bottom - top) / 2 / Math.max(1e-6, Math.abs(dy)));
      list.push({ id, text, label, x: cx + dx * k, y: cy + dy * k, angle: (Math.atan2(dx, -dy) * 180) / Math.PI, wx: x, wz: z });
    };
    const pressure = sidePressure(input);
    const NAME = { N: 'north', E: 'east', S: 'south', W: 'west' } as const;
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      if (pressure[side] < FOCUS.sideEnter) continue;
      const c = sideCenter(input, side), n = Math.round(pressure[side]);
      add(side, String(n), `Show the ${NAME[side]} side, ${n} bugs`, c.x, c.z);
    }
    const queen = input.bugs.find((b) => b.kind === 'leviathan');
    if (queen) add('queen', 'Queen', 'Show the Queen', queen.x, queen.z);
    this.ui.setAlerts(list);
    this.alertsShown = list.length > 0;
  }

  /** The player is aiming, building or looking at something: the camera stays exactly where it is. */
  private cameraHeld(): boolean {
    if (this.striking || this.supplying || this.commanding || this.selectedId !== null || this.pickedId !== null || this.row || this.pendingRow || (this.pendingTile && this.build !== null)) return true;
    if (this.input.pressed) return true;
    return this.clock - this.lastMouseMove < (this.build !== null ? 3 : 1);
  }

  /**
   * Siege, empty hands: the tile of the piece whose body is under the pointer, so a tower or wall that hides the
   * ground behind it is what gets selected. With a tool in hand the ground tile is used, as before.
   */
  private bodyTile(x: number, y: number): Tile | null {
    const siege = this.siege;
    if (!siege || this.build !== null) return null;
    const boxes: PieceBox[] = [];
    for (const s of siege.structures) {
      const height = s.kind === 'tower' ? PIECE_HEIGHT.base : PIECE_HEIGHT[s.kind];
      boxes.push({ id: s.id, kind: 'structure', x: s.x, z: s.z, half: PIECE_HALF, height });
    }
    for (const t of siege.towers) boxes.push({ id: t.id, kind: 'tower', x: t.x, z: t.z, half: PIECE_HALF, height: PIECE_HEIGHT.turret });
    const hit = pickPiece(this.view.rig.rayAt(x, y, this.pickRay), boxes);
    return hit ? { col: siegeMap.colAt(hit.x), row: siegeMap.rowAt(hit.z) } : null;
  }

  private paintStart(x: number, y: number, touch: boolean): void {
    this.touch = touch;
    this.beforeStroke = { pendingRow: this.pendingRow, pendingTile: this.pendingTile, selectedId: this.selectedId, pickedId: this.pickedId };
    this.rowStart = this.pickTile(x, y);
    this.row = this.rowStart ? [this.rowStart] : null;
    this.pendingRow = null;
    this.pendingTile = null;
    this.selectedId = null;
    this.pickedId = null;
  }

  /** A second finger turned the stroke into a camera move: forget it, keep what was there before. */
  private paintCancel(): void {
    this.row = this.rowStart = null;
    if (this.beforeStroke) Object.assign(this, this.beforeStroke);
    this.beforeStroke = null;
  }

  private paintMove(x: number, y: number): void {
    const tile = this.pickTile(x, y);
    if (this.rowStart && tile) this.row = SiegeSim.row(this.rowStart, tile);
  }

  /** Mouse users build the run on release; touch users see it and confirm with Deploy. */
  private paintEnd(x: number, y: number, touch: boolean): void {
    this.paintMove(x, y);
    const siege = this.siege, run = this.row;
    this.row = this.rowStart = null;
    this.beforeStroke = null;
    // The wall may have been put away while the button was still down.
    if (!siege || !run || this.screen !== 'playing' || this.build !== 'wall') return;
    if (run.length === 1) {
      // A single tap on something already built picks it instead.
      const there = siege.structureAt(run[0].col, run[0].row);
      if (there && !there.starting) { this.build = null; this.pick(there.id, there.tower); return; }
    }
    if (touch) { this.pendingRow = run; this.audio.ui('tick'); return; }
    this.placeRow(run);
  }

  private placeRow(run: Tile[]): void {
    const siege = this.siege;
    if (!siege) return;
    if (!siege.placeRow(run)) this.audio.ui('deny');
    this.pendingRow = null;
    if (siege.credits < siege.wallCost) this.build = null;
  }

  /** Selects a tower or, in the siege, a wall piece. */
  private pick(structure: number | null, tower: number | null): void {
    const same = tower !== null ? this.selectedId === tower : this.pickedId === structure;
    this.selectedId = same ? null : tower;
    this.pickedId = same || tower !== null ? null : structure;
    this.audio.ui('select');
  }

  private hover(x: number, y: number): void {
    if (this.screen !== 'playing' || this.freeCamera) return;
    this.touch = false;
    this.lastMouseMove = this.clock;
    if (this.striking || this.supplying || this.commanding) {
      const p = this.view.rig.pick(x, y, this.scratch);
      this.strikeAim = p ? { x: p.x, z: p.z } : null;
    } else {
      this.hoverTile = this.pickTile(x, y);
      if (this.build) this.pendingTile = null;
    }
  }

  /**
   * Points the selected Mortar (or Drone) at the ground under the pointer (aiming again at the same spot hands it back to auto / its strip).
   * Returns false when nothing was aimed: no aimed tower in hand, or the pointer is on the map's edge.
   */
  private aimSelected(x: number, y: number): boolean {
    const tower = this.selected;
    if (!tower || !AIMED.includes(tower.kind) || this.build || this.striking || this.supplying || this.commanding) return false;
    const tile = this.bodyTile(x, y) ?? this.pickTile(x, y);
    const p = tile ? this.view.rig.pick(x, y, this.scratch) : null;
    if (!p) return false;
    const same = tower.aim && Math.hypot(tower.aim.x - p.x, tower.aim.z - p.z) < 0.6;
    this.sim.setAim(tower.id, p.x, same ? null : p.z);
    this.audio.ui(same ? 'click' : 'select');
    return true;
  }

  /** A long press on touch: the same aim as a click on the ground with a mouse (a plain tap there still deselects). */
  private hold(x: number, y: number): boolean {
    if (this.screen !== 'playing' || this.freeCamera) return false;
    this.touch = true;
    return this.aimSelected(x, y);
  }

  private tap(x: number, y: number, touch: boolean): void {
    if (this.screen !== 'playing' || this.freeCamera) return;
    this.touch = touch;
    if (this.striking) {
      const p = this.view.rig.pick(x, y, this.scratch);
      if (p && this.sim.strike(p.x, p.z)) { this.striking = false; this.strikeAim = null; }
      return;
    }
    if (this.supplying) {
      const p = this.view.rig.pick(x, y, this.scratch);
      if (p && this.sim.supply(p.x, p.z)) { this.supplying = false; this.strikeAim = null; this.audio.ui('select'); }
      return;
    }
    if (this.commanding) {
      const p = this.view.rig.pick(x, y, this.scratch);
      if (p && this.hero?.commandTo(p.x, p.z)) { this.commanding = false; this.strikeAim = null; this.audio.ui('select'); }
      else this.audio.ui('deny');
      return;
    }
    const tile = this.bodyTile(x, y) ?? this.pickTile(x, y);
    if (!tile) { this.cancelTools(); return; }
    const tower = this.sim.towerAt(tile.col, tile.row);
    // With a mouse and a Mortar in hand, the ground is where it aims; another tower is still picked, and Esc or the right button lets go.
    if (!touch && !tower && this.aimSelected(x, y)) return;
    if (tower) {
      this.build = null;
      this.pendingTile = null;
      this.pendingRow = null;
      this.pick(null, tower.id);
      return;
    }
    const piece = this.siege?.structureAt(tile.col, tile.row);
    // With a tower in hand a starting piece is ground to build on; otherwise it can be picked.
    if (piece && !(this.build && piece.starting)) {
      this.build = null;
      this.pendingTile = null;
      this.pick(piece.id, null);
      return;
    }
    this.selectedId = null;
    this.pickedId = null;
    if (!this.sim.canBuild(tile.col, tile.row)) {
      this.pendingTile = null;
      if (this.build) this.audio.ui('deny');
      return;
    }
    if (touch) {
      // Touch: first tap previews, a second tap on the same pad (or Deploy) confirms.
      const repeat = this.pendingTile?.col === tile.col && this.pendingTile.row === tile.row;
      this.pendingTile = tile;
      this.hoverTile = null;
      if (this.build && repeat) this.placeAt(tile);
      else this.audio.ui('tick');
    } else if (this.build) {
      this.placeAt(tile);
    } else {
      // Mouse with no tower in hand: nothing is remembered, so a later pick can never build on a stale pad.
      this.pendingTile = null;
    }
  }

  private placeAt(tile: Tile): void {
    if (!this.build) return;
    if (this.build === 'wall') { this.placeRow([tile]); this.pendingTile = null; return; }
    if (!this.sim.place(this.build, tile.col, tile.row)) { this.audio.ui('deny'); return; }
    this.pendingTile = null;
    if (this.touch || this.sim.credits < TOWERS[this.build].levels[0].cost || this.sim.atLimit(this.build)) this.build = null;
  }

  /** The division tab on show: the one chosen, or the first that has a tower. */
  private activeDivision(): Division {
    return activeOf(dockOf(this.sim.buildable), this.division);
  }

  /** The tower the digit key picks in the build menu as it stands (the nth card on show). */
  private towerOnDigit(digit: number): TowerKind | undefined {
    return digitKind(dockOf(this.sim.buildable), this.sim.buildable, this.activeDivision(), digit);
  }

  private chooseBuild(kind: BuildKind): void {
    if (kind === 'wall' ? !this.siege : !this.sim.canUse(kind)) return;
    if (kind !== 'wall' && this.sim.atLimit(kind)) { this.audio.ui('deny'); return; }
    this.striking = false;
    this.supplying = false;
    this.commanding = false;
    this.strikeAim = null;
    this.selectedId = null;
    this.pickedId = null;
    this.row = this.rowStart = this.pendingRow = null;
    this.beforeStroke = null;
    if (this.build === kind) { this.build = null; return; }
    this.build = kind;
    this.audio.ui('select');
  }

/** Takes a Field Orders card from the offer on show; a build tool in hand is put down so the next tap does not build. */
  private takeCard(index: number): void {
    // The first moment of the offer takes nothing: a key or click meant for the build menu must not take a card unread.
    if (performance.now() - this.offerShownAt < OFFER_GRACE_MS) return;
    if (this.screen !== 'playing' || !this.sim.takeCard(index)) { this.audio.ui('deny'); return; }
    this.build = null;
    this.pendingTile = null;
  }

  private dispatch(action: UiAction): void {
    this.audio.unlock();
    switch (action.type) {
      case 'start': this.audio.ui('click'); this.campaign = null; this.startRun(); break;
      case 'restart': this.audio.ui('click'); if (this.campaign) this.startCampaignRun(this.campaign.phase, this.campaign.sector, { ...this.campaign.carry, skills: this.skills }); else this.startRun(); break;
      case 'campaign': case 'journey': this.audio.ui('click'); this.showJourney(); break;
      case 'phase': {
        const phase = PHASES[action.n - 1];
        if (phase?.playable && isOpen(this.save.campaign, phase.n)) { this.audio.ui('click'); this.openBriefing(phase); } else this.audio.ui('deny');
        break;
      }
      case 'deploy': if (this.briefing) { this.audio.ui('click'); this.startCampaignRun(this.briefing); } break;
      case 'direct': if (this.briefing) { this.audio.ui('click'); this.startCampaignRun(this.briefing, this.briefing.sectors.length); } break;
      case 'advance': if (this.screen === 'advance') { this.audio.ui('click'); this.advance(); } break;
      case 'skills': this.audio.ui('click'); this.skillsFrom = this.screen; this.showSkills(); break;
      case 'skillsBack': this.audio.ui('click'); if (this.skillsFrom === 'journey') this.showJourney(); else this.setScreen(this.skillsFrom); break;
      case 'rank': {
        const next = buyRank(this.skills, action.id, this.points);
        if (!next) { this.audio.ui('deny'); break; }
        this.save.skills = next;
        writeSave(this.save);
        this.audio.ui('select');
        this.showSkills();
        break;
      }
      case 'respec': this.save.skills = {}; writeSave(this.save); this.audio.ui('click'); this.showSkills(); break;
      case 'next': {
        // The last phase of an act ends on its closing before the journey goes on.
        const ending = this.campaign && this.sim.phase === 'won' ? endingOf(this.campaign.phase) : undefined;
        if (ending) { this.audio.ui('click'); this.ui.setEnding(this.campaign!.phase, ending); this.setScreen('closing'); break; }
        const next = this.campaign ? PHASES[this.campaign.phase.n] : undefined;
        if (next?.playable && isOpen(this.save.campaign, next.n)) { this.audio.ui('click'); this.openBriefing(next); }
        break;
      }
      case 'continue': if (this.screen === 'closing') { this.audio.ui('click'); this.showJourney(); } break;
      case 'menu': this.audio.ui('click'); this.sim = this.createAttractSim(); this.resetRunState(); this.setScreen('menu'); break;
      case 'pause': if (this.screen === 'playing') { this.audio.ui('click'); this.setScreen('paused'); } break;
      case 'resume': this.audio.ui('click'); this.setScreen('playing'); break;
      case 'settings': case 'help': this.audio.ui('click'); this.returnScreen = this.screen; this.setScreen(action.type); break;
      case 'back': this.audio.ui('click'); this.setScreen(this.returnScreen); break;
      case 'build': if (this.screen === 'playing') this.chooseBuild(action.kind); break;
      case 'card': this.takeCard(action.index); break;
      case 'division': if (this.screen === 'playing' && action.div !== this.activeDivision()) { this.division = action.div; this.audio.ui('tick'); } break;
      case 'upgrade': if (this.selectedId !== null && !this.sim.upgrade(this.selectedId)) this.audio.ui('deny'); break;
      case 'sell':
        if (this.selectedId !== null && this.sim.sell(this.selectedId)) this.selectedId = null;
        else if (this.pickedId !== null && this.siege?.sellStructure(this.pickedId)) this.pickedId = null;
        break;
      case 'hire': if (this.screen === 'playing' && this.siege && !this.siege.hireSoldier()) this.audio.ui('deny'); break;
      case 'repair': {
        if (this.screen !== 'playing' || !this.siege) break;
        const tower = this.selected;
        const piece = this.picked ?? (tower ? this.siege.structureAt(tower.col, tower.row) : null);
        if (piece && !this.siege.repair(piece.id)) this.audio.ui('deny');
        break;
      }
      case 'repairAll': if (this.screen === 'playing' && this.siege && !this.siege.repairAll()) this.audio.ui('deny'); break;
      case 'target': {
        const t = this.selected;
        // The Mortar and the Drone go by reticle, not by mode: the button hands them back to auto aim (the Drone to its strip).
        if (t && AIMED.includes(t.kind)) { if (t.aim) { this.sim.setAim(t.id, 0, null); this.audio.ui('click'); } else this.audio.ui('deny'); }
        else if (t && t.kind !== 'cryo' && t.kind !== 'mines') { t.mode = MODES[(MODES.indexOf(t.mode) + 1) % MODES.length]; this.audio.ui('click'); }
        break;
      }
      case 'deselect': this.selectedId = null; this.pickedId = null; break;
      case 'wave': if (this.screen === 'playing' && !this.sim.callWave()) this.audio.ui('deny'); break;
      case 'strike': {
        if (this.screen !== 'playing') break;
        if (this.sim.phase !== 'running' || this.sim.strikeCooldown > 0) { this.audio.ui('deny'); break; }
        const next = !this.striking;
        this.cancelTools();
        this.striking = next;
        this.audio.ui('select');
        break;
      }
      case 'supply': {
        if (this.screen !== 'playing' || !this.sim.abilitiesEnabled) break;
        if (this.sim.phase !== 'running' || this.sim.supplyCooldown > 0) { this.audio.ui('deny'); break; }
        const next = !this.supplying;
        this.cancelTools();
        this.supplying = next;
        this.audio.ui('select');
        break;
      }
      case 'command': {
        if (this.screen !== 'playing' || !this.hero) break;
        if (this.hero.over || this.hero.commander!.stance === 'down') { this.audio.ui('deny'); break; }
        const next = !this.commanding;
        this.cancelTools();
        this.commanding = next;
        this.audio.ui('select');
        break;
      }
      case 'emp':
        if (this.screen !== 'playing' || !this.sim.abilitiesEnabled) break;
        if (!this.sim.emp()) this.audio.ui('deny');
        break;
      case 'mutator':
        if (this.screen === 'playing' && !this.sim.takeMutator(action.index)) this.audio.ui('deny');
        break;
      case 'speed': this.speed = this.speed >= 3 ? 1 : this.speed + 1; this.audio.ui('click'); break;
      case 'mute': this.save.settings.muted = !this.save.settings.muted; this.applySettings(); break;
      case 'follow': this.audio.ui('click'); this.view.rig.follow(); break;
      case 'alert': this.audio.ui('click'); this.view.rig.glideTo(action.x, action.z, FOCUS.zoom.side); break;
      case 'freecam': this.audio.ui('click'); this.setFreeCamera(!this.freeCamera); break;
      case 'freeze': if (this.freeCamera) { this.audio.ui('click'); this.held = !this.held; } break;
      case 'recenter': if (this.freeCamera) { this.audio.ui('click'); this.view.rig.orbitReset(); } break;
      case 'confirm':
        if (this.pendingRow) this.placeRow(this.pendingRow);
        else if (this.pendingTile) this.placeAt(this.pendingTile);
        break;
      case 'cancel': this.cancelTools(); break;
      case 'setting': {
        const previousQuality = this.save.settings.quality, previousLanguage = this.save.settings.language;
        (this.save.settings as unknown as Record<string, unknown>)[action.key] = action.value;
        this.applySettings();
        if ((action.key === 'quality' && previousQuality !== action.value) || (action.key === 'language' && previousLanguage !== action.value)) window.location.reload();
        break;
      }
    }
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.audio.setVolumes(s.sfx, s.music, s.muted);
    this.view.rig.shakeScale = s.shake ? 1 : 0;
    this.view.rig.autoEnabled = s.autoCamera;
    this.view.setReducedMotion(!s.shake);
    document.body.classList.toggle('reduced-motion', !s.shake);
    this.ui.syncSettings(s);
    writeSave(this.save);
    // The menu backdrop follows the chosen mode.
    if (this.screen === 'menu' && this.sim.mode !== s.mode) { this.sim = this.createAttractSim(); this.resetRunState(); }
  }

  /** Keys while looking around: camera only, so nothing is built or sold by accident. */
  private freeCameraKey(code: string, event: KeyboardEvent): void {
    if ((code === 'Space' || code === 'Enter') && event.target instanceof HTMLButtonElement) return;
    const rig = this.view.rig;
    if (code === 'Escape' || code === 'KeyC') this.dispatch({ type: 'freecam' });
    else if (code === 'KeyP' || code === 'Space') this.dispatch({ type: 'freeze' });
    else if (code === 'KeyR') this.dispatch({ type: 'recenter' });
    else if (code === 'KeyF') this.dispatch({ type: 'speed' });
    else if (code === 'KeyW') rig.orbitPan(0, 50);
    else if (code === 'KeyS') rig.orbitPan(0, -50);
    else if (code === 'KeyA') rig.orbitPan(50, 0);
    else if (code === 'KeyD') rig.orbitPan(-50, 0);
    else if (code === 'ArrowLeft') rig.orbitBy(30, 0);
    else if (code === 'ArrowRight') rig.orbitBy(-30, 0);
    else if (code === 'ArrowUp') rig.orbitBy(0, 24);
    else if (code === 'ArrowDown') rig.orbitBy(0, -24);
    else if (code === 'Equal' || code === 'NumpadAdd') rig.orbitZoom(1.15);
    else if (code === 'Minus' || code === 'NumpadSubtract') rig.orbitZoom(1 / 1.15);
    else return;
    event.preventDefault();
  }

  private key(code: string, event: KeyboardEvent): void {
    if (this.freeCamera) { this.freeCameraKey(code, event); return; }
    if (this.screen === 'briefing') {
      if (code === 'Enter' && !(event.target instanceof HTMLButtonElement)) this.dispatch({ type: 'deploy' });
      else if (code === 'Escape') this.dispatch({ type: 'journey' });
      return;
    }
    if (this.screen === 'closing') {
      // Always skippable; a key held down from the result screen must not skip it in the same breath.
      if (code === 'Escape' || (code === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement))) this.dispatch({ type: 'continue' });
      return;
    }
    if (this.screen === 'journey') { if (code === 'Escape') this.dispatch({ type: 'menu' }); return; }
    if (this.screen === 'skills') { if (code === 'Escape') this.dispatch({ type: 'skillsBack' }); return; }
    if (this.screen === 'advance') { if (code === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) this.dispatch({ type: 'advance' }); return; }
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      if (this.screen === 'playing') { if (code === 'KeyP' || !this.cancelTools()) this.setScreen('paused'); }
      else if (this.screen === 'paused') this.setScreen('playing');
      else if (this.screen === 'settings' || this.screen === 'help') this.setScreen(this.returnScreen);
      return;
    }
    if (this.screen !== 'playing') return;
    // Let a focused button handle its own activation keys.
    if ((code === 'Space' || code === 'Enter') && event.target instanceof HTMLButtonElement) return;
    // While Field Orders are on offer, 1-3 pick a card and nothing else reaches the build menu.
    if (this.sim.offer) {
      const pick = /^(?:Digit|Numpad)([1-9])$/.exec(code);
      if (pick) { event.preventDefault(); if (!event.repeat && Number(pick[1]) <= this.sim.offer.length) this.takeCard(Number(pick[1]) - 1); }
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(code);
    if (code === 'Digit7' || code === 'Numpad7') this.dispatch({ type: 'hire' });
    else if (digit) {
      // 1-5 are the cards on show (the whole arsenal in one row, or the active division); 6 is the wall in a siege as ever.
      const kind = digit[1] === '6' ? 'wall' : this.towerOnDigit(Number(digit[1]));
      if (kind) this.chooseBuild(kind);
    } else if (code === 'BracketLeft' || code === 'BracketRight') {
      const dock = dockOf(this.sim.buildable);
      if (dock.tabbed) this.dispatch({ type: 'division', div: neighbour(dock, this.activeDivision(), code === 'BracketRight' ? 1 : -1) });
    }
    else if (code === 'KeyE') this.dispatch({ type: this.selectedId !== null || this.pickedId !== null ? 'repair' : 'repairAll' });
    else if (code === 'KeyU') this.dispatch({ type: 'upgrade' });
    else if (code === 'KeyX') this.dispatch({ type: 'sell' });
    else if (code === 'KeyT') this.dispatch({ type: 'target' });
    else if (code === 'KeyQ') this.dispatch({ type: 'strike' });
    else if (code === 'KeyG') this.dispatch({ type: 'supply' });
    else if (code === 'KeyV') this.dispatch({ type: 'emp' });
    else if (code === 'KeyH') this.dispatch({ type: 'command' });
    else if (code === 'KeyF') this.dispatch({ type: 'speed' });
    else if (code === 'KeyC') this.dispatch({ type: 'freecam' });
    else if (code === 'Space' || code === 'KeyN') { event.preventDefault(); this.dispatch({ type: 'wave' }); }
    else if (code === 'KeyR') { if (this.siege) this.view.rig.follow(); else this.view.rig.resetView(); }
    else if (code === 'KeyW' || code === 'ArrowUp') this.view.rig.panByPixels(0, 60);
    else if (code === 'KeyS' || code === 'ArrowDown') this.view.rig.panByPixels(0, -60);
    else if (code === 'KeyA' || code === 'ArrowLeft') this.view.rig.panByPixels(60, 0);
    else if (code === 'KeyD' || code === 'ArrowRight') this.view.rig.panByPixels(-60, 0);
  }

  private react(event: SimEvent): void {
    this.view.handle(event);
    if (this.attract) return;
    if (this.campaign) noteEvent(this.runLog, event);
    this.audio.handle(event);
    // Leave free look so the outcome is seen with the HUD back.
    if (event.type === 'end') this.setFreeCamera(false);
    switch (event.type) {
      case 'kill': {
        if (this.freeCamera || event.reward <= 0) break;
        // In a swarm the gains are shown summed, not one per bug.
        if (this.siege) {
          this.earned = { credits: this.earned.credits + event.reward, x: event.x, y: event.y, z: event.z, wait: this.earned.wait };
          break;
        }
        const p = this.view.rig.project(event.x, event.y + 0.5, event.z);
        this.ui.floater(p.x, p.y, `+${event.reward}`);
        break;
      }
      case 'leak': {
        if (this.freeCamera) break;
        const p = this.view.rig.project(event.x, 1.4, event.z);
        this.ui.floater(p.x, p.y, `−${event.damage} base`, 'loss');
        this.ui.pulse('core');
        // The siege base is bitten every second; the phone only buzzes when an attack begins.
        if (!this.siege || this.quietSinceBite > 5) navigator.vibrate?.(60);
        this.quietSinceBite = 0;
        break;
      }
      case 'waveStart': {
        const sides = [...new Set(this.sim.preview(event.wave - 1).flatMap((p) => (p.side ? [SIDE_NAMES[p.side]] : [])))];
        const from = sides.length ? `From the ${sides.join(', ')}` : '';
        const bonus = event.bonus ? `Early call +${event.bonus}` : '';
        this.ui.banner(event.champion && (event.boss || !event.bossKind) ? `${event.champion.name} inbound` : event.boss ? `${event.bossKind === 'ram' ? 'Ram' : 'Queen'} inbound` : `Wave ${event.wave}`, [from, bonus].filter(Boolean).join(' · '), event.boss || event.champion ? 'danger' : 'info');
        break;
      }
      case 'waveClear':
        if (event.wave < this.sim.totalWaves) { this.ui.banner('Wave cleared', event.income ? `+${event.bonus} credits · +${event.income} mined` : `+${event.bonus} credits`, 'good'); this.ui.pulse('credits'); }
        break;
      case 'lastStand': this.ui.banner('Last stand', 'Every gun at full rate · strike ready', 'danger'); this.ui.pulse('core'); navigator.vibrate?.([80, 40, 80]); break;
      case 'cache':
        this.ui.banner('Supplies recovered', event.kind === 'credits' ? `+${event.value} credits` : event.kind === 'repair' ? `+${event.value} integrity` : 'Abilities recharged', 'good');
        this.ui.pulse(event.kind === 'repair' ? 'core' : 'credits');
        break;
      case 'blow':
        if (event.op === 'warn') {
          // Said in full twice; after that the marks, the sound and the boss bar are enough, and the letters stay off the fight.
          const told = this.blowsTold.get(event.name) ?? 0;
          this.blowsTold.set(event.name, told + 1);
          if (told < 2) this.ui.banner(`${event.name}: ${BLOWS[event.name].title}`, this.sim.dynamics?.abilities ? 'Strike or EMP breaks it' : 'A Strike breaks it', 'danger');
        }
        else if (event.op === 'broken') { this.ui.banner('Blow broken', 'Its guard is down', 'good'); navigator.vibrate?.(40); }
        break;
      case 'bossPhase': this.ui.banner('Brood released', '', 'danger'); break;
      case 'escort':
        if (event.op === 'out') this.ui.banner('Survivors on the road', 'Keep the swarm off the transport', 'info');
        else if (event.op === 'saved') { this.ui.banner('Survivors are in', `+${event.pay} credits`, 'good'); this.ui.pulse('credits'); }
        else this.ui.banner('Transport lost', this.siege && this.siege.lost < (this.siege.stage.ground?.escort?.lose ?? 2) ? 'One more and the mission fails' : '', 'danger');
        break;
      case 'squad': if (event.on) this.ui.banner(SQUAD[event.div].label.split(':')[0] + ' online', SQUAD[event.div].label.split(': ')[1], 'good'); break;
      case 'mutator': this.ui.banner(`${MUTATORS[event.id].name} wave`, `${MUTATORS[event.id].risk} · +${MUTATORS[event.id].reward} credits`, 'danger'); this.ui.pulse('credits'); break;
      case 'emp': this.ui.banner('EMP pulse', 'The swarm is down for a moment', 'good'); break;
      case 'sell': if (event.tower.id === this.selectedId) this.selectedId = null; break;
      case 'end': {
        // A won phase earns its medal at once: pausing and leaving before the result appears must not lose it.
        this.recordCampaignResult();
        const key = bestKey(this.siege ? 'siege' : 'lane', (this.sim as Sim | SiegeSim).stage.id.endsWith('-catalog') ? 'catalog' : 'classic', this.sim.difficulty);
        const best = this.save.best[key] ?? 0;
        if (!this.campaign && this.sim.score > best) { this.save.best[key] = this.sim.score; writeSave(this.save); }
        this.cancelTools();
        this.resultDelay = 1.6;
        const title = this.onTheWay && event.victory ? 'Sector clear' : this.siege ? (event.victory ? 'Outpost holds' : 'Base overrun') : (event.victory ? 'Nests sealed' : 'Base breached');
        this.ui.banner(title, '', event.victory ? 'good' : 'danger');
        break;
      }
    }
  }

  private drainEvents(): void {
    if (!this.sim.events.length) return;
    const events = this.sim.events.splice(0);
    for (const event of events) this.react(event);
  }

  private update(dt: number): void {
    this.frame += 1;
    this.quietSinceBite += dt;
    this.earned.wait -= dt;
    if (this.earned.credits > 0 && this.earned.wait <= 0 && this.screen === 'playing' && !this.freeCamera) {
      const p = this.view.rig.project(this.earned.x, this.earned.y + 0.5, this.earned.z);
      this.ui.floater(p.x, p.y, `+${this.earned.credits}`);
      this.earned.credits = 0;
      this.earned.wait = 0.7;
    }
    if (this.layoutDirty) {
      const root = document.documentElement;
      const consoleEl = document.querySelector('#console')!.getBoundingClientRect();
      const column = consoleEl.left > window.innerWidth / 2;
      root.style.setProperty('--console-h', `${column ? 8 : Math.round(window.innerHeight - consoleEl.top)}px`);
    }
    // The inspector must not re-frame the board, so insets are only sampled without a selection.
    const inspecting = this.selectedId !== null || this.pickedId !== null;
    if (!inspecting) this.insets = this.ui.insets();
    this.view.resize(this.insets, this.layoutDirty && this.screen === 'playing' && !inspecting && !this.freeCamera);
    // A piece destroyed or sold while selected closes its panel.
    if (this.pickedId !== null && !this.picked) this.pickedId = null;
    if (this.selectedId !== null && !this.selected) this.selectedId = null;
    this.layoutDirty = false;
    this.updateCamera(dt);
    if (this.frozen) { this.frameDt = 0; return; }
    const live = this.screen === 'playing' || this.attract;
    let effectDt = live || this.screen === 'victory' || this.screen === 'defeat' || this.screen === 'advance' ? dt : 0;
    if (this.held) effectDt = 0;
    if (this.view.hitStop > 0) {
      this.view.hitStop -= dt;
      effectDt *= 0.12;
    }
    if (live) {
      const speed = this.attract ? 1 : this.speed;
      this.accumulator += effectDt * speed;
      let steps = 0;
      while (this.accumulator >= STEP && steps++ < 12) {
        this.sim.step(STEP);
        this.accumulator -= STEP;
        if (this.campaign) watchRun(this.runLog, this.sim);
        this.drainEvents();
      }
      this.drainEvents();
      if (this.accumulator >= STEP) this.accumulator = 0;
      if (this.attract && (this.sim.over || this.sim.enemies.length === 0)) this.sim = this.createAttractSim();
      effectDt *= speed;
    }
    if (this.sim.over && this.screen === 'playing') {
      this.resultDelay -= dt;
      if (this.resultDelay <= 0) {
        if (this.sim.phase === 'won' && this.onTheWay) {
          const { phase, sector, carry } = this.campaign!;
          this.ui.setAdvance(phase, sector, this.sim, carryOn(phase, this.sim, carry));
          this.setScreen('advance');
        } else this.setScreen(this.sim.phase === 'won' ? 'victory' : 'defeat');
      }
    }
    this.frameDt = effectDt;
    this.view.adapt(dt);
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    this.audio.setIntensity(this.screen === 'playing' && this.sim.enemies.length ? (this.sim.enemies.some((e) => e.kind === 'leviathan' || e.elite?.rank === 'boss' || e.boss) || this.sim.standing > 0 ? 2 : 1) : 0);
  }

  private render(): void {
    const playing = this.screen === 'playing';
    // The offer's grace counts from each time the offer screen appears (again after a pause).
    if (!(playing && this.sim.offer && !this.sim.over)) this.offerShownAt = Infinity;
    else if (this.offerShownAt === Infinity) this.offerShownAt = performance.now();
    const run = this.row ?? this.pendingRow;
    // While a run is drawn or pending, the single-tile cursor stays out of the way.
    const tile = run ? null : this.pendingTile ?? this.hoverTile;
    this.view.render(this.sim, {
      tile: playing ? tile : null,
      build: playing ? this.build : null,
      selected: playing ? this.selected : null,
      strike: playing && (this.striking || this.supplying || this.commanding) ? this.strikeAim : null,
      row: playing ? run : null,
      picked: playing ? this.picked : null,
    }, this.frameDt);
    const settings = this.save.settings;
    this.ui.update({
      sim: this.sim, screen: this.screen, build: this.build, division: this.activeDivision(), selected: this.selected, striking: this.striking, supplying: this.supplying, commanding: this.commanding,
      speed: this.speed, held: this.held, pendingTile: !!this.pendingTile && !!this.build, touch: this.touch,
      picked: this.picked, pendingRow: this.build === 'wall' ? this.pendingRow : null,
      best: this.save.best[bestKey(settings.mode, settings.arsenal, settings.difficulty)] ?? 0,
      menuMode: settings.mode,
      cameraManual: !!this.siege && this.view.rig.manual,
      campaign: this.campaign ? { medal: medalFor(this.sim.lives, this.sim.maxLives, this.sim.phase === 'won'), phase: this.campaign.phase, difficulty: this.campaign.difficulty, met: this.runMet, hasNext: !!PHASES[this.campaign.phase.n]?.playable || !!endingOf(this.campaign.phase) } : null,
    });
    this.publishDiagnostics();
  }

  /**
   * The diagnostics are one object whose fields are read live, when something reads them (tests, the inspector, the debug panel),
   * not a snapshot rebuilt and thrown away every frame: that cost a few per cent of the frame and fed the garbage collector.
   */
  private diagnostics: NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']> | null = null;

  private publishDiagnostics(): void {
    this.diagnostics ??= this.createDiagnostics();
    window.__THREE_GAME_DIAGNOSTICS__ = this.diagnostics;
  }

  private createDiagnostics(): NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']> {
    const game = this;
    const info = () => this.view.renderer.info;
    const siege = () => this.siege;
    const live: { [K in keyof NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']>]: () => NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']>[K] } = {
      frame: () => game.frame,
      screen: () => game.screen,
      mode: () => game.sim.mode,
      structures: () => siege()?.structures.map((s) => ({ kind: s.kind, col: s.col, row: s.row, hp: s.hp, maxHp: s.maxHp })) ?? [],
      soldiers: () => siege()?.squad.soldiers.map((s) => ({ x: s.x, z: s.z, hp: s.hp, stance: s.stance })) ?? [],
      commander: () => { const c = game.sim.commander; return c ? { x: c.x, z: c.z, hp: c.hp, stance: c.stance, goal: c.goal } : null; },
      phase: () => game.sim.phase,
      wave: () => game.sim.wave,
      lives: () => game.sim.lives,
      credits: () => game.sim.credits,
      score: () => game.sim.score,
      kills: () => game.sim.kills,
      enemies: () => game.sim.enemies.length,
      towers: () => game.sim.towers.map((t) => ({ kind: t.kind, level: t.level, col: t.col, row: t.row, mode: t.mode, aim: t.aim ? { x: t.aim.x, z: t.aim.z } : null })),
      strikeCooldown: () => game.sim.strikeCooldown,
      speed: () => game.speed,
      simTime: () => game.sim.time,
      freeCamera: () => game.freeCamera,
      look: () => game.view.lookId,
      campaign: () => game.campaign?.phase.n ?? 0,
      sector: () => (game.campaign ? game.campaign.sector : -1),
      pressure: () => ({ pressIn: Number.isFinite(game.sim.pressIn) ? game.sim.pressIn : null, stood: game.sim.stood, champions: game.sim.enemies.flatMap((e) => (e.elite ? [e.elite.name] : [])), crates: game.sim.crates.map((c) => ({ x: c.x, z: c.z, wave: c.wave, kind: c.kind, open: c.open })), skills: { ...game.sim.skills } }),
      challenges: () => ({ met: [...game.runMet], saved: Object.keys(game.save.challenges).sort() }),
      orders: () => ({ offer: game.sim.offer?.map((c) => c.id) ?? null, cards: [...game.sim.cards], prototypes: [...game.sim.prototypes] }),
      stageBuilds: () => game.view.stageBuilds,
      fieldPath: () => game.view.fieldPath,
      boss: () => game.view.bossInfo,
      shakes: () => game.view.shakes,
      field: () => game.view.fieldInfo,
      buildingLight: () => game.view.buildingLight,
      siegeFx: () => game.view.siegeFxInfo,
      siegeGround: () => (game.siege ? { outpost: game.siege.outpost ? { hp: game.siege.outpost.hp, maxHp: game.siege.outpost.maxHp } : null, holes: game.siege.holes.length, holeNext: game.siege.holeNext, convoy: game.siege.convoy ? { x: game.siege.convoy.x, z: game.siege.convoy.z, hp: game.siege.convoy.hp } : null, saved: game.siege.saved, lost: game.siege.lost } : null),
      camera: () => ({ mode: game.view.rig.manual ? 'manual' : 'auto', focus: game.focus.kind, zoom: game.view.rig.zoom, distance: game.view.rig.currentDistance, held: game.heldNow, decisions: game.decisions, elevation: game.view.rig.elevation }),
      quality: () => game.view.quality,
      resolutionScale: () => game.view.resolutionScale,
      frameMs: () => {
        const sorted = [...game.frameTimes].sort((a, b) => a - b);
        return { median: (sorted[sorted.length >> 1] ?? 0) * 1000, p95: (sorted[Math.floor(sorted.length * 0.95)] ?? 0) * 1000 };
      },
      aircraft: () => game.view.aircraftInfo,
      renderer: () => ({ calls: info().render.calls, triangles: info().render.triangles, geometries: info().memory.geometries, textures: info().memory.textures, programs: info().programs?.length ?? 0 }),
      canvas: () => ({ clientWidth: game.canvas.clientWidth, clientHeight: game.canvas.clientHeight, width: game.canvas.width, height: game.canvas.height, dpr: game.view.renderer.getPixelRatio() }),
    };
    const diagnostics = {} as NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']>;
    for (const [key, read] of Object.entries(live)) Object.defineProperty(diagnostics, key, { enumerable: true, get: read });
    return diagnostics;
  }

  /** Deterministic hooks for visual tests, bot playtests and the canvas inspector. */
  private installTestHooks(): void {
    if (!import.meta.env.DEV) return;
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => { this.seed = value; },
      setState: (name: string) => {
        if (!(TEST_STATES as readonly string[]).includes(name)) throw new Error(`Unknown test state: ${name}`);
        this.clearStage();
        this.sim = name === 'menu' ? this.createAttractSim() : buildScenario(name as Exclude<(typeof TEST_STATES)[number], 'menu'>, this.save.settings.difficulty, this.seed);
        this.resetRunState();
        const screen: Screen = name === 'menu' ? 'menu' : name === 'victory' ? 'victory' : name === 'defeat' ? 'defeat' : name === 'paused' ? 'paused' : 'playing';
        this.setScreen(screen);
        if (name === 'tower-selected') this.selectedId = this.sim.towers.find((t) => t.kind === 'arc')?.id ?? null;
        if (name === 'building') { this.build = 'rail'; this.pendingTile = { col: 11, row: 5 }; }
        if (name.startsWith('siege') || name === 'catalog-swarm') this.view.render(this.sim, { tile: null, build: null, selected: null, strike: null }, 0);
        this.view.rig.snap();
        // Let in-flight effects populate before freezing.
        for (let i = 0; i < 20; i++) {
          if (screen === 'playing' || screen === 'menu') this.sim.step(STEP);
          this.drainEvents();
          this.view.resize(this.ui.insets());
          this.view.render(this.sim, { tile: this.pendingTile, build: this.build, selected: this.selected, strike: null }, STEP);
        }
        this.ui.clearBanner();
        this.frameDt = 0;
        this.render();
        return { state: name };
      },
      /** Starts a stage of the campaign by id, as a run in progress (development builds only). */
      startStage: (id: string, crowded = false, look?: LookId, armed = false, way = 0) => {
        const phase = PHASES.find((p) => p.look === id);
        if (!phase) throw new Error(`Unknown stage: ${id}`);
        this.seed += 1;
        // `way` 1 or 2: one of the sectors on the way in, in its own look.
        const sector = phase.sectors[way - 1];
        const sim = this.makeStageSim(phase, undefined, sector ? way - 1 : undefined);
        if (armed) armStage(sim);
        if (crowded) { if (sim instanceof SiegeSim) crowd(sim); else laneCrowd(sim as Sim); }
        this.campaign = null;
        this.sim = sim;
        this.resetRunState();
        // Each stage in the scenery of its phase (or the look asked for: a look is designed on its phase's field before the phase wears it).
        this.showPhase(phase, sim, look ?? sector?.look);
        this.setScreen('playing');
        this.view.render(this.sim, { tile: null, build: null, selected: null, strike: null }, 0);
        this.view.rig.snap();
        this.ui.clearBanner();
        this.frameDt = 0;
        this.render();
        return { state: id };
      },
      /** Puts the boss of the running stage on the field (development builds only). */
      faceBoss: () => faceBoss(this.sim as Sim | SiegeSim),
      /** Where the first boss with a blow is in its cycle, or null. */
      blow: () => this.sim.enemies.find((e) => e.blow)?.blow?.phase ?? null,
      /** Starts a one-wave lane stage with these waypoints (development builds only). */
      startLaneStage: (waypoints: [number, number][]) => {
        this.seed += 1;
        const stage: LaneStage = { ...FREE_LANE_STAGE, id: 'test-lane', waypoints, waves: [[{ kind: 'skitter', count: 3, gap: 1, delay: 0, hpScale: 1 }]] };
        const sim = new Sim(this.save.settings.difficulty, this.seed, stage);
        this.campaign = null;
        this.sim = sim;
        this.resetRunState();
        this.showStage('lane', LOOKS.aurora, sim.map);
        this.setScreen('playing');
        this.view.render(this.sim, { tile: null, build: null, selected: null, strike: null }, 0);
        this.view.rig.snap();
        this.ui.clearBanner();
        this.frameDt = 0;
        this.render();
      },
      /**
       * Starts a free-play stage that offers exactly these towers (development builds only). A name that is not a tower of the game gets a
       * stand-in that copies the Sentinel, spread over the four divisions, so the menu can be proven with the whole catalog before it exists.
       */
      startArsenal: (arsenal: string[], mode: 'lane' | 'siege' = 'lane') => {
        const table = TOWERS as unknown as Record<string, TowerSpec>;
        // The catalog's own divisions (notes C), so a stand-in lands in the tab its real tower will.
        const home: Record<string, Division> = {
          flak: 1, disc: 1, polymer: 1, mortar: 2, vulcan: 2, drone: 2, gunship: 2, incin: 3, plasma: 3, optical: 3, tesla: 3, overclock: 3,
          extractor: 4, mines: 4, radar: 4, engineer: 4,
        };
        arsenal.forEach((name, i) => {
          table[name] ??= { ...TOWERS.pulse, name: name[0].toUpperCase() + name.slice(1), div: home[name] ?? (((i % 4) + 1) as Division) };
        });
        this.seed += 1;
        this.campaign = null;
        if (mode === 'siege') {
          const sim = new SiegeSim(this.save.settings.difficulty, this.seed, { ...FREE_SIEGE_STAGE, id: 'test-arsenal', arsenal: arsenal as TowerKind[] });
          this.sim = sim;
          this.resetRunState();
          this.showStage('siege', LOOKS.salt, sim.map);
        } else {
          const sim = new Sim(this.save.settings.difficulty, this.seed, { ...FREE_LANE_STAGE, id: 'test-arsenal', arsenal: arsenal as TowerKind[] });
          this.sim = sim;
          this.resetRunState();
          this.showStage('lane', LOOKS.aurora, sim.map);
        }
        this.setScreen('playing');
        this.view.render(this.sim, { tile: null, build: null, selected: null, strike: null }, 0);
        this.view.rig.snap();
        this.ui.clearBanner();
        this.frameDt = 0;
        this.render();
      },
      /** Puts a boss on the lane now: the Ram can be made ready to warn at once, and start on the last straight (development builds only). */
      spawnBoss: (kind: 'leviathan' | 'ram', ready = false, at: 'start' | 'last' = 'start') => {
        const sim = this.sim as Sim | SiegeSim;
        if (sim.phase === 'ready') sim.phase = 'running';
        const boss = sim.spawn(kind, 1);
        if (kind === 'ram' && this.sim instanceof Sim) {
          if (at === 'last') boss.dist = this.sim.map.bends().at(-1)!.distance + 0.05;
          if (ready) boss.boss!.timer = RAM.interval;
        }
      },
      /** Puts bugs of one kind on the field now, a little apart (development builds only): to look at a kind the waves do not carry yet. */
      spawnBugs: (kind: string, count = 1, hpScale = 1) => {
        const sim = this.sim as Sim | SiegeSim;
        if (sim.phase === 'ready') sim.phase = 'running';
        for (let i = 0; i < count; i++) {
          if (sim instanceof Sim) sim.spawn(kind as EnemyKind, hpScale, i * 0.7);
          else sim.spawn(kind as EnemyKind, hpScale);
        }
      },
      /** Puts one bug of a kind at a world point of the siege field (development builds only): the campaign looks test their reaction to it. */
      spawnBugAt: (kind: string, x: number, z: number) => {
        if (!(this.sim instanceof SiegeSim)) throw new Error('spawnBugAt is for the siege field');
        if (this.sim.phase === 'ready') this.sim.phase = 'running';
        this.sim.spawn(kind as EnemyKind, 1, { x, z });
      },
      /** Screen position of a world point, for composing the campaign scenery (development builds only). */
      worldToScreen: (x: number, y: number, z: number) => this.view.rig.project(x, y, z),
      /** Screen positions of up to n bugs alive on the field. */
      enemyScreens: (n: number) => this.sim.enemies.filter((e) => e.alive).slice(0, n).map((e) => this.view.enemyScreenPosition(e.kind, e.x, e.z)),
      /** Starts wave n of the stage on show now, skipping the ones before it (development builds only). */
      jumpToWave: (n: number) => { this.sim.wave = n - 1; this.sim.callWave(); },
      /** Strikes down every bug of the wave under way, on the field and still to come, so it clears at the next step (development builds only). */
      wipeWave: () => {
        (this.sim as unknown as { queue: unknown[] }).queue.length = 0;
        for (const e of this.sim.enemies) if (e.alive) this.sim.damage(e, 1e9, null, true);
      },
      /** Puts these cards on offer in place of the drawn ones (development builds only): to show a card the seed did not draw. */
      setOffer: (cards: { id: string; prototype?: string }[]) => { this.sim.offer = cards as typeof this.sim.offer; },
      /** Buys a tower of this kind on the given tile, or on the first free spot, and selects it (development builds only). */
      placeAndSelect: (kind: string, atCol?: number, atRow?: number) => {
        this.sim.credits += TOWERS[kind as TowerKind].levels[0].cost;
        if (atCol !== undefined && atRow !== undefined) {
          const tower = this.sim.place(kind as TowerKind, atCol, atRow);
          if (tower) this.selectedId = tower.id;
          return;
        }
        for (let row = 0; row < 30; row++) for (let col = 0; col < 30; col++) {
          if (!this.sim.canBuild(col, row)) continue;
          const tower = this.sim.place(kind as TowerKind, col, row);
          if (tower) { this.selectedId = tower.id; return; }
        }
      },
      finishRun: (won: boolean, integrity = 1) => {
        if (this.screen !== 'playing' || this.sim.over) return;
        this.sim.lives = Math.max(won ? 1 : 0, Math.round(this.sim.maxLives * integrity));
        (this.sim as unknown as { finish(victory: boolean): void }).finish(won);
      },
      setPausedForScreenshot: (paused: boolean) => { this.frozen = paused; if (paused) this.frameDt = 0; },
      setReducedMotion: (enabled: boolean) => { this.view.setReducedMotion(enabled); this.view.rig.shakeScale = enabled ? 0 : 1; document.body.classList.toggle('reduced-motion', enabled); },
      hideDebugUi: (hidden: boolean) => { document.querySelector<HTMLElement>('.lil-gui')?.style.setProperty('display', hidden ? 'none' : ''); },
      /** Screen position of a board tile, so automated playtests can click through real input. */
      tileToScreen: (col: number, row: number, keepCamera = false) => {
        const map = this.siege ? siegeMap : lane;
        const x = map.tileX(col), z = map.tileZ(row);
        // Tests aim at far tiles the way a player would: take the camera and bring the tile into view first.
        if (!keepCamera) this.view.rig.reveal(x, z);
        return this.view.rig.project(x, 0.05, z);
      },
      /** Screen position of a point a metre above the tile, on the body of whatever stands there. */
      /** Zooms the siege camera as a player's wheel would (it becomes manual). */
      zoomCamera: (factor: number) => this.view.rig.zoomBy(factor),
      bodyToScreen: (col: number, row: number) => this.view.rig.project(siegeMap.tileX(col), 1, siegeMap.tileZ(row)),
      /** Advances the simulation quickly for long playtests; only moves time, never grants anything. */
      fastForward: (seconds: number) => {
        if (this.screen !== 'playing') return;
        for (let i = 0; i < seconds / STEP && !this.sim.over; i++) { this.sim.step(STEP); this.sim.events.length > 40 ? this.sim.events.splice(0, 20) : undefined; this.drainEvents(); }
      },
    };
  }

  private async installDebug(): Promise<void> {
    if (!import.meta.env.DEV) return;
    const { default: GUI } = await import('lil-gui');
    const gui = new GUI({ title: 'Starship debug' });
    gui.domElement.style.top = '70px';
    const actions = {
      credits: () => { this.sim.credits += 1000; },
      wave: () => { this.sim.callWave(); },
      boss: () => { (this.sim as Sim | SiegeSim).spawn('leviathan', 1); },
      heal: () => { this.sim.lives = this.sim.maxLives; },
    };
    gui.add(actions, 'credits').name('+1000 credits');
    gui.add(actions, 'wave').name('call wave');
    gui.add(actions, 'boss').name('spawn queen');
    gui.add(actions, 'heal').name('restore core');
    gui.add(this.view.renderer, 'toneMappingExposure', 0.5, 2, 0.01).name('exposure');
    const stats = { fps: 0, calls: 0, triangles: 0 };
    for (const key of ['fps', 'calls', 'triangles'] as const) gui.add(stats, key).listen().disable();
    window.setInterval(() => {
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      if (!d) return;
      stats.fps = Math.round(1000 / Math.max(1, d.frameMs.median));
      stats.calls = d.renderer.calls;
      stats.triangles = d.renderer.triangles;
    }, 500);
  }

  dispose(): void {
    this.loop.stop();
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.ui.dispose();
    this.audio.dispose();
    this.view.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }
}
