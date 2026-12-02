# Campaign Part 1A Implementation Plan: foundation, journey and phases 1–2

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable campaign skeleton: stages as data in both modes, a scenery "look" per stage, journey map, briefing, medals and saved progress, with phase 1 (Lane, Aurora Road) and phase 2 (Siege, Salt Flats) finished. Free play stays exactly as it is.

**Architecture:** `src/sim/stage.ts` defines `LaneStage`/`SiegeStage` plus `StageRules` (arsenal, strike, economy). `LaneMap` and `SiegeMap` classes replace the module-level constants *inside* the simulations; the old `map.ts` exports stay as aliases of the default (free-play) map so every existing import and test keeps working. `src/render/looks.ts` holds one `Look` per scenery (sky, fog, three lights, ground, backdrop, landmark, weather, ambience) and `Environment`/`View`/`Audio` read it. `src/game/campaign.ts` holds the phase list and progress rules; `Game.ts` wires screens and runs.

**Tech Stack:** TypeScript, Three.js 0.184, Vite, Playwright (installed Chrome), Node 24 for scripts. No new dependency, no Meshy credits in this plan.

**Spec:** `docs/superpowers/specs/2026-12-01-campanha-design.md` (journey, per-phase table, progress, camera, art). Builds on the camera plan `2026-12-01-camera.md` (already built). Phase 3 and the Aríete are Plan 1B (`2026-12-01-campanha-1b-fase3-ariete.md`).

## Global Constraints
- Free play is untouched: `tests/lane-regression.spec.ts` passes unchanged (45 recorded games), `tests/difficulty.spec.ts` and `tests/siege-difficulty.spec.ts` pass unchanged, and every existing test keeps its expectations (setups may change).
- Default stages reproduce today's numbers bit for bit: lane map 18×11, waypoints `[0,2] [4,2] [4,8] [8,8] [8,2] [13,2] [13,7] [17,7]`; siege map 25×19, perimeter 11×11, burrows N (12,0) E (24,9) S (12,18) W (0,9).
- Board sizes stay fixed (`LANE_BOARD` 18×11, `SIEGE_BOARD` 25×19); stages vary what is on them, not their size.
- Save key stays `aegis-line:v1`; old saves load unchanged (`campaign` is added with a default).
- Progress: phase *n* is open when *n* = 1 or phase *n−1* was won on any difficulty; medal per phase and difficulty: 1 win, 2 with integrity ≥ 50%, 3 with ≥ 80%; best kept.
- Campaign arsenal is cumulative per the spec table (phase 1: Sentinel + strike; phase 2: wall + repair, no soldiers); a replayed phase uses that phase's arsenal.
- UI text in English, olive-green panel, no film names or emblems, physical projectiles only, simulation deterministic and free of rendering imports.
- Camera: campaign Siege phases use the siege camera as built; campaign Lane phases use elevation 38°, straight on, whole field, no auto-follow; free-play Lane keeps its current angle.
- Budgets: Siege 200 bugs ≤ 600k triangles / 300 calls desktop and ≤ 300k / 160 phone (`tests/siege-perf.spec.ts`); Lane/stress ≤ 750k / 300 and ≤ 300k / 160, textures ≤ 60 / 40 (`tests/visual.spec.ts`). A look replaces the desert; it must not cost more than it.
- No git repository: copy `src`, `tests`, `scripts`, `tools` to the scratchpad (`backup-before-campaign-1a/`) before Task 1 and keep a ledger `docs/campaign-1a-ledger.md`.
- Visual quality gate: each new look is scored with the ten-category scorecard (`threejs-aaa-graphics-builder/references/visual-scorecard.md`) on the three test screens; no category below 2, average ≥ 2.3; otherwise redo before moving on.

## Review Focus
- A campaign run started after a free-play run (or the other way round), a restart, the menu, a mode switch → no stage, arsenal, look, camera or ambience left over (Tasks 1, 2, 4, 6).
- A save written before this change, an empty save, a save with an unknown phase key, storage unavailable → loads, plays, never throws (Task 5).
- A locked tower reached by keyboard shortcut, by a stale selection or by a test hook → refused by the simulation, not only hidden (Task 1).
- Winning with exactly 50% / 80% integrity, losing, winning the same phase again on a harder level → the medal only ever rises and the right one is shown (Task 5).
- Siege stage with no soldiers: the Soldier card, key 7, repair-all and every squad code path with an empty squad → nothing breaks, nothing is charged (Task 2).
- Siege stage with two burrows only: waves, nav field, alerts of the camera and the `focus` planner never look for a missing side (Task 2).
- A lane stage wider than the old path (new waypoints) → `PATH`, bots, environment, picking and the camera all read the stage's map, none the default (Tasks 1, 3).

## Shared interfaces

```ts
// src/sim/stage.ts
export interface Economy { credits: number; lives: number }
export interface StageRules {
  arsenal: readonly TowerKind[];                 // towers that may be built
  strike: boolean;
  economy: Record<Difficulty, Economy>;          // starting credits and base integrity
}
export interface LaneStage extends StageRules {
  id: string;
  waypoints: [number, number][]; amps: [number, number][]; blocked: [number, number][];
  waves: WaveGroup[][];
}
export interface SiegeStage extends StageRules {
  id: string;
  burrows: readonly Side[];                      // sides that have a burrow
  rocks: [number, number][]; amps: [number, number][];
  waves: SiegeGroup[][]; swell: readonly number[];   // swell[i] belongs to wave i + 1
  soldiers: boolean;                             // no free soldier, none to hire
}
export const FREE_LANE_STAGE: LaneStage;         // today's lane: 15 waves, whole arsenal, DIFFICULTY economy
export const FREE_SIEGE_STAGE: SiegeStage;       // today's siege: 10 waves, SWELL, four burrows, soldiers

// src/sim/laneMap.ts
export class LaneMap {
  readonly cols: 18; readonly rows: 11;
  constructor(stage: Pick<LaneStage, 'waypoints' | 'amps' | 'blocked'>);
  readonly path: PathPoint[]; readonly pathLength: number;
  tileType(col: number, row: number): TileType | null;
  samplePath(distance: number, out: { x: number; z: number; dx: number; dz: number }): void;
  tileX(col: number): number; tileZ(row: number): number;
}
export const FREE_LANE_MAP: LaneMap;

// src/sim/siege/siegeMap.ts   (same names as today's module functions, as methods)
export class SiegeMap {
  constructor(stage: Pick<SiegeStage, 'burrows' | 'rocks' | 'amps'>);
  readonly burrows: Partial<Record<Side, Tile>>; readonly start: (Tile & { kind: StartKind })[];
  readonly gates: Record<Side, Tile[]>;          // was GATES in soldiers.ts
  buildable(col: number, row: number): boolean; isRock(col: number, row: number): boolean;
  isAmp(col: number, row: number): boolean; isBase(col: number, row: number): boolean;
  tileX(col: number): number; tileZ(row: number): number; colAt(x: number): number; rowAt(z: number): number;
}
export const FREE_SIEGE_MAP: SiegeMap;

// Simulations
new Sim(difficulty?, seed?, stage?: LaneStage)          // sim.map: LaneMap, sim.stage, sim.arsenal
new SiegeSim(difficulty?, seed?, stage?: SiegeStage)    // sim.map: SiegeMap, sim.stage
CombatSim.canUse(kind: TowerKind): boolean              // arsenal check; place() refuses a locked kind

// src/render/looks.ts
export interface Look {
  id: 'aurora' | 'salt' | 'canyon';
  sky: { horizon: number; low: number; zenith: number; stars: number;
         sun: { dir: [number, number, number]; color: number; size: number } | null;
         moons: { dir: [number, number, number]; size: number; tone: number }[] };
  fog: { color: number; nearScale: number };     // far = near + 44; near = max(30, distance * nearScale)
  lights: { hemiSky: number; hemiGround: number; hemi: number;
            key: { color: number; intensity: number; pos: [number, number, number] };
            rim: { color: number; intensity: number; pos: [number, number, number] } };
  ground: { sand: number; trodden: number; speck: number };
  rocks: { tone: number; dark: number };
  backdrop: 'mesas' | 'salt' | 'canyon';
  landmark: 'bunker' | 'pump' | 'bridge';
  weather: 'none' | 'dust' | 'heat';
  ambience: { wind: number; hum: number };       // 0..1 gains of the synthesized bed
}
export const LOOKS: Record<Look['id'], Look>;     // 'aurora' reproduces today's night desert

// src/game/campaign.ts
export interface Phase {
  n: number; id: string; name: string; act: 1 | 2 | 3 | 4; mode: 'lane' | 'siege'; look: Look['id'];
  story: string[];                               // two or three lines, English
  stage: LaneStage | SiegeStage;
  playable: boolean;                             // false: shown on the journey as "ahead", cannot start
}
export const PHASES: Phase[];                    // all ten, in order
export type Medal = 0 | 1 | 2 | 3;
export function isOpen(progress: CampaignProgress, n: number): boolean;
export function medalFor(lives: number, maxLives: number, won: boolean): Medal;
export function recordResult(progress: CampaignProgress, phase: Phase, difficulty: Difficulty, medal: Medal): void;
export type CampaignProgress = Record<string, Medal>;   // key `${phase.id}:${difficulty}`
// Save gains: campaign: CampaignProgress  (default {})
```
Texts, wave compositions, economy and numbers of phases 1–2 are the builder's, within the spec table and the done criteria of Task 7.

---

### Task 1: Lane stage layer

**Files:** Create `src/sim/stage.ts`, `src/sim/laneMap.ts`, `tests/stage-lane.spec.ts`; modify `src/sim/map.ts` (aliases), `src/sim/sim.ts`, `src/sim/combat.ts` (`arsenal`, `canUse`, `provision(economy?)`), `scripts/bots.ts` (take the map from the sim).

**Interfaces:** Produces `LaneStage`, `StageRules`, `FREE_LANE_STAGE`, `LaneMap`, `FREE_LANE_MAP`, `Sim(…, stage?)`, `sim.map`, `sim.canUse`.

- [ ] Write the failing spec (pure, `desktop-chrome` only):
  - `the default lane map is today's`: `FREE_LANE_MAP.pathLength` equals `PATH_LENGTH` from `map.ts`, same first and last point, `tileType` equal on all 198 tiles, `FREE_LANE_STAGE.waves` is `WAVES`.
  - `a stage with other waypoints makes another path`: waypoints `[0,5] [17,5]` → `pathLength` ≈ 17.6; `tileType(8,5)` is `'path'`, `(8,2)` is `'pad'`.
  - `a sim built from a stage walks that stage's path and fights that stage's waves`: stage with one wave of 3 skitters on the straight map; they reach the base after about `pathLength / 1.75` seconds; the run is won after that wave when `waves.length` is 1.
  - `a locked tower cannot be built`: stage arsenal `['pulse']`; `place('cryo', …)` returns null and charges nothing; `place('pulse', …)` works; `canUse` reports both.
  - `the stage economy replaces the difficulty table`: credits and lives come from `stage.economy[difficulty]`.
  - `no stage means exactly today's`: `new Sim('commander', 1)` and `new Sim('commander', 1, FREE_LANE_STAGE)` step to the same state after 600 steps.
- [ ] Run `npx playwright test stage-lane --project=desktop-chrome`; expect FAIL.
- [ ] Implement. `LaneMap` is the body of today's `map.ts` made per instance, with identical arithmetic (the 45-game fixture guards it). `map.ts` keeps `COLS, ROWS, WAYPOINTS, AMP_TILES, BLOCKED_TILES, PATH, PATH_LENGTH, tileType, tileX, tileZ, samplePath` as aliases of `FREE_LANE_MAP`. `Sim` reads path, tiles and waves from `this.map` / `this.stage`; `CombatSim.place`-style paths call `canUse`; `provision` takes the stage economy. `scripts/bots.ts` ranks tiles with `sim.map` (cache keyed by map and range).
- [ ] Run the new spec plus `lane-regression difficulty sim terrain playtest`; expect PASS.

### Task 2: Siege stage layer

**Files:** Create `src/sim/siege/siegeMap.ts`, `tests/stage-siege.spec.ts`; modify `src/sim/siege/map.ts` (aliases), `siege.ts`, `soldiers.ts` (`GATES` per map), `orders.ts`, `nav.ts` callers, `config.ts` (`swell*` read the stage), `scripts/siege-bot.ts`.

**Interfaces:** Produces `SiegeStage`, `SiegeMap`, `FREE_SIEGE_MAP`, `FREE_SIEGE_STAGE`, `SiegeSim(…, stage?)`, `sim.map`, `sim.stage`.

- [ ] Write the failing spec:
  - `the default siege map is today's`: rocks, amps, four burrows, 40 start pieces, gates per side equal the module values; `buildable` equal on all 475 tiles.
  - `a stage without rocks and with two burrows`: `isRock` false everywhere; `buildable` true next to where the E burrow used to be; `burrows` has only N and S.
  - `bugs come only from the burrows that exist`: stage with N and S, one wave listing N and S groups; after 20 s no bug lies nearer to the E or W edge than 6 tiles.
  - `a stage's own swell scales its own waves`: `swell` of length 6 is read (bug health and bite change when `swell[2]` changes).
  - `no soldiers`: `soldiers: false` → `squad.soldiers.length` 0 at start, `hireSoldier()` is null, credits unchanged, a full wave plays with no error.
  - `the stage economy and arsenal apply` (as in Task 1).
  - `no stage means exactly today's`: 600 steps equal to `FREE_SIEGE_STAGE`.
- [ ] Run `npx playwright test stage-siege --project=desktop-chrome`; expect FAIL.
- [ ] Implement `SiegeMap` as the body of today's `map.ts` per instance (`gates` built from `start` as `soldiers.ts` does at module load). Replace direct imports in `siege.ts`, `soldiers.ts`, `orders.ts` with the sim's `map` (mechanical: same names). `SIDES` iterations use `Object.keys(map.burrows)`. Keep `map.ts` aliases for tests, render and bots. The camera's `focus.ts` keeps `inYard` (the perimeter does not vary in 1A).
- [ ] Run the new spec plus the whole siege and soldier family: `siege-battle siege-build siege-nav siege-difficulty siege-swarm soldier-ai soldier-fight soldier-move`; expect PASS.

### Task 3: Looks (render) with today's desert as `aurora`

**Files:** Create `src/render/looks.ts`, `tests/look.spec.ts`; modify `src/render/environment.ts`, `src/render/view.ts`, `src/audio/audio.ts`, `src/game/Game.ts` (look switching only).

**Interfaces:** Produces `Look`, `LOOKS`, `Environment(materials, rng, lowQuality, layout, look, map)`, `View.setLook(look, map)`, `Audio.setAmbience(look.ambience)`.

- [ ] Write the failing spec: `aurora reproduces the constants it replaces` (horizon colour, fog start rule, light intensities and positions equal to the numbers now written in `environment.ts`/`view.ts`); `every look is complete and in range` (all fields present, colours in 0..0xffffff, gains in 0..1, `fog.nearScale` > 0); and a page spec `switching look changes the fog colour and the sky, and switching back restores them` (read through a diagnostics field `look: string` and the canvas centre pixel at the horizon).
- [ ] Run; expect FAIL.
- [ ] Implement. The sky shader takes uniforms from `Look.sky` (a sun disc when `sun` is set, `stars` density, moons list); lights, fog and exposure come from the look; ground and rock tones from `ground`/`rocks`; the backdrop silhouette, landmark and weather particles are builders keyed by `backdrop`/`landmark`/`weather` (only `mesas` + `bunker` + `dust` exist at first). The Environment reads walls, burrows, rocks and amps from the map it is given, not from module constants. `View` keeps the existing `setMode`; `setLook` rebuilds only what depends on the look and must dispose what it replaces (geometries, materials, cube target). `Audio.setAmbience` crossfades a synthesized wind (filtered noise) and hum bed under the music.
- [ ] Visual check: capture free-play Lane and Siege on the three screens before (from `backup-before-campaign-1a` build) and after; they must match except for noise (`inspect:canvas` metrics within 2%); ledger the numbers.
- [ ] Run the new spec plus `visual siege-render terrain`; expect PASS.

### Task 4: Salt Flats look, landmark and phase 2 scenery

**Files:** Modify `src/render/looks.ts`, `src/render/environment.ts`; create `tests/look-salt.spec.ts`; captures in `artifacts/campaign/`.

- [ ] Write the failing spec: page spec that starts the phase 2 stage through the test hook `startStage('salt')` (added here, dev only) and checks `diagnostics.look === 'salt'`, a bright sky (horizon pixel luminance > 0.55), the landmark present (`diagnostics.landmark === 'pump'`), only two burrows drawn (`environment` reports burrow count 2), no rock instances, and triangles/calls within the Siege budget at 200 bugs on desktop and phone.
- [ ] Run; expect FAIL.
- [ ] Implement `salt`: high white sun, pale warm horizon, cracked white-grey ground with a darker salt-crust speck, heat shimmer particles, low far mesas of pale rock as the silhouette, a giant water pump (derrick, pipes, tank) as the landmark standing outside the wall on the N side, two burrows (N, S) drawn as salt-crusted holes, wind bed with a faint hum. Colours stay readable against the bugs (dark chitin on pale ground) and against the olive HUD; no neon. Procedural geometry only, merged and instanced; the whole look costs no more than the desert it replaces.
- [ ] Capture the three screens (empty field, mid-fight, 200 bugs) and score them with the ten-category scorecard; redo until the gate in Global Constraints is met. Ledger the scores.
- [ ] Run the new spec plus `siege-perf siege-render`; expect PASS.

### Task 5: Campaign data, progress and save

**Files:** Create `src/game/campaign.ts`, `tests/campaign-progress.spec.ts`; modify `src/game/storage.ts`.

**Interfaces:** Produces `Phase`, `PHASES`, `Medal`, `isOpen`, `medalFor`, `recordResult`, `CampaignProgress`; `Save.campaign`.

- [ ] Write the failing spec (pure): `ten phases in order with the right modes` (odd Lane, even Siege; acts 1,1,1,2,2,3,3,3,4,4; only phases 1–3 `playable` in this part, phase 3 waits for Plan 1B so it is `playable: false` until then); `phase 1 is always open, phase n needs n−1 won on any difficulty`; `medalFor` at 0 lives lost = 3, exactly 80% = 3, 79% = 2, exactly 50% = 2, 49% = 1, lost = 0; `a result only raises a medal` (3 then 1 stays 3; per difficulty keys independent); `old saves load`: `loadSave` on `{settings:{…},best:{}}`, on `null`, on garbage JSON and on `{campaign:{"x:cadet":9,"phase-1:ace":2}}` yields a valid `campaign` (unknown keys kept harmlessly, values outside 0..3 clamped to 0); `writeSave` round-trips; storage that throws does not.
- [ ] Run `npx playwright test campaign-progress --project=desktop-chrome`; expect FAIL.
- [ ] Implement `PHASES` with the journey table of the spec (names, acts, modes, looks `aurora`/`salt`/`canyon` for 1/2/3 and `aurora` as a stand-in for the rest, story lines in English, two or three each, for phases 1–3 written now; phases 4–10 carry name, act, mode and a one-line teaser). Stages for phases 1–2 come from Task 6; until then they reference the free-play stages.
- [ ] Run the spec; expect PASS.

### Task 6: Phases 1 and 2 as stages, with simulated players and balance

**Files:** Create `src/game/stages/phase1.ts`, `phase2.ts`, `tests/campaign-balance.spec.ts`; modify `scripts/bots.ts`, `scripts/siege-bot.ts` (take a stage and its arsenal), `docs/design.md` (targets).

- [ ] Write the failing spec (`desktop-chrome` only, uses the simulated players; each run is deterministic by seed):
  - Phase 1 (Lane, today's map, 6 waves, arsenal `['pulse']`, strike on): `idle` loses on every difficulty; Commander `expert` wins ≥ 90% over 20 seeds and `casual` between 30% and 80%; Cadet `casual` ≥ 90%; Ace `expert` between 60% and 95% and `casual` ≤ 20%.
  - Phase 2 (Siege, no rocks, burrows N and S, 6 waves, arsenal `['pulse']` + wall + repair, no soldiers): the same targets with the siege bot profiles.
  - Both: waves use only insects the spec introduces so far (phase 1: Scout, Strider; phase 2: the same), 5–8 waves each, a stage never lists a tower outside its arsenal.
- [ ] Run; expect FAIL (stages do not exist yet).
- [ ] Implement the two stages and extend the bots so they build only from the arsenal and read the stage's map. Tune wave composition, economy and integrity until the targets hold; record each tuning round (numbers and win rates) in the ledger. Phase 1 is "cover the curves with Sentinel + strike"; phase 2 is "wall, repair and make the funnel on open ground with two attack sides". If a target cannot be met without changing a shared rule, stop and report instead of changing free play.
- [ ] Run the spec plus `lane-regression difficulty siege-difficulty`; expect PASS.

### Task 7: Screens, run wiring, arsenal in the HUD, lane campaign camera

**Files:** Modify `src/game/Game.ts`, `src/ui/ui.ts`, `src/styles.css`, `src/render/board.ts`, `src/render/camera.ts`, `src/game/scenarios.ts` (stage-aware menu backdrop); create `tests/campaign-flow.spec.ts`.

**Interfaces:** Consumes everything above. Produces screens `journey` and `briefing`, UI actions `{ type: 'campaign' } | { type: 'phase'; n: number } | { type: 'deploy' } | { type: 'journey' } | { type: 'next' }`, `Board.low?: { elevation: number }` and `LANE_CAMPAIGN_BOARD`, test hooks `startStage(id)`, `finishRun(won, integrity)`.

- [ ] Write the failing real-input spec (all three projects, development build; progress cleared with `localStorage.clear()` before each test):
  - `the menu offers Campaign first and keeps Lane and Siege as free play`: `[data-act="campaign"]` is the primary button; the Lane/Siege/difficulty controls still start a free run with the whole arsenal and the camera of today.
  - `the journey shows ten phases in four acts; only phase 1 is open at the start`; phases beyond the playable ones read as ahead, not as errors.
  - `a phase opens a briefing with its story and a Skip/Deploy`; the briefing shows the stage's own scenery behind the text.
  - `phase 1 starts with only the Sentinel card, the strike and the stage's credits and integrity`; the keys 2–6 and 7 do nothing; calling `place('cryo')` through the sim returns null.
  - `phase 2 starts as a siege with no Soldier card and no key 7, two burrows, the wall and repair`, and the siege camera is active (`diagnostics.camera` exists, `#follow` appears after a drag).
  - `winning shows medals and the right buttons`: `finishRun(true, 0.9)` shows three stars and Next phase / Journey / Retry; `finishRun(true, 0.6)` after a better run keeps three on the journey; losing shows Retry and Journey only.
  - `progress survives a reload`: win phase 1, reload, phase 2 is open and phase 1 shows its medal.
  - `replaying phase 1 after phase 2 uses phase 1's arsenal`.
  - `leaving to the menu and starting a free run leaves nothing of the campaign`: whole arsenal, default look, default camera, no ambience of the stage.
  - `the lane campaign camera is low and straight and never follows`: phase 1 `diagnostics.camera` has no auto mode (no Follow button), elevation 38°, the whole field inside the safe area on the three screens, size 0.94–1.01 of the free-play lane view.
- [ ] Run `npx playwright test campaign-flow`; expect FAIL.
- [ ] Implement. Screens follow the existing screen pattern (`Screen` gains `journey` and `briefing`; `ui.setScreen`). Journey: ten buttons grouped by act with number, name, state (locked / open / medals), olive-green plates, ≥ 44 px targets, keyboard focus order. Briefing: act and phase name, the story lines, Deploy and Skip (same action: Skip is the key `Enter`/`Esc` shortcut and a visible text button; nothing is mandatory). Result screens reuse `stars-*`, add Next phase (when the next is open and playable), Journey and Retry. `Game` keeps `campaign: { phase: Phase; difficulty: Difficulty } | null`; `startRun` builds `Sim`/`SiegeSim` from the phase's stage when set; arsenal and soldier availability reach `HudState` so the Ui hides locked cards and key handlers ignore them; the menu backdrop for a briefing is `buildScenario`-style attract of that stage. `Game.setScreen` applies the phase's `Look` (and ambience) on entering a run or briefing and restores `aurora` on the menu and on free play. The Lane campaign uses `LANE_CAMPAIGN_BOARD` (`low.elevation` 38°, straight yaw, whole field fit, no `base`); `TacticalCamera.angles()` reads `board.low` when there is no `base`. Medals are recorded on `phase === 'won'` with `medalFor(lives, maxLives, true)` and saved at once.
- [ ] Run the spec on the three projects; expect PASS.

### Task 8: Whole check

**Files:** `artifacts/campaign/` captures; `artifacts/game-progress.md`; ledger.

- [ ] Typecheck (`npx tsc --noEmit`), `npm run build`, then the full recipe: preview on 4188 in the background and `RELEASE_URL=http://127.0.0.1:4188/ npx playwright test --reporter=line` (about 20 minutes, no edits in `src` meanwhile); expect every test to pass, including `lane-regression`.
- [ ] Capture and inspect, on the three screens: menu with Campaign, journey, briefing of phases 1 and 2, phase 1 in play, phase 2 in play (start, mid-fight, 200 bugs), a result screen with medals. Look for text clipping, overlaps with the HUD, olive-green consistency.
- [ ] Measure triangles, calls and median frame time with 200 bugs on phase 2 against the budgets; ledger the numbers.
- [ ] Update `artifacts/game-progress.md` and the memory note; run the final whole-branch review with a fresh reviewer on the most capable model, sorted and fixed as the executing skill says.
- [ ] Hand over: what is playable (menu → journey → phases 1–2 with medals and saved progress), what is not (phase 3 and the Aríete are Plan 1B; phases 4–10 show as ahead), and the checks only the user can do (is it fun, real duration, phone).

## Not covered by this plan
Phase 3, the canyon look, Cryo and the Aríete (Plan 1B); the act closing screen and the final screen (they need a boss and the last phase); the other bosses and phases (Parts 2–4). Real phone, audio and fun are the user's to judge.
