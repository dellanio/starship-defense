# 20-tower catalog: implementation, balance and campaign arsenal. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, the chosen method) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax. Ledger: `docs/torres-ledger.md` (first line names this plan; `Task <id>: complete` lines mean DONE, trust the ledger and `git log` over memory).

**Goal:** Implement the 20 catalog towers (model, sound, card, mechanic), make the three balance rules executable tests, tune campaign phases 4-10 and a free-play "Catalog" arsenal with the bots, without changing default free play.

**Architecture:** A shared foundation (single catalog record, pure economics module, statuses, role-aware bots, stage-rule overrides, HUD tabs, Blender pipeline), then three campaign kits (P4-P5, P6-P8, P9-P10) where each tower is a `TowerMechanic` plugged into `CombatSim.stepTowers` through a registry (legacy kinds keep their code path untouched), then cross-phase surveys and a final independent review.

**Tech Stack:** TypeScript 6, Three.js 0.184, Vite 8, Playwright (pure-sim specs run on `desktop-chrome` only), Node 24 (runs `.ts` directly), Blender 5.2 headless, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-06-torres-design.md` (rulings). Numbers and the unlock schedule: `docs/superpowers/specs/2026-12-06-torres-advisor-notes.md` (section letters below refer to it: **C** stat tables, **D** unlocks/enemies, **E** sawtooth, **A** rule assertions, **B** model, **F** order).

## Global Constraints
- Free play is byte-identical by default: `tests/lane-regression.spec.ts` (45 recorded games), `tests/difficulty.spec.ts`, `tests/siege-difficulty.spec.ts` stay green after **every** task. Never edit `tests/fixtures/lane-baseline.json`.
- Legacy numbers frozen: pulse, cryo, arc (Ricochet), nova, rail stats and the 15 free-play waves. Phases 1-3 arsenals frozen (`['pulse']`, `['pulse']`, `['pulse','cryo']`).
- Only physical projectiles, nothing neon; olive-green UI with English text; deterministic simulation separate from rendering; no `Math.random` in `src/sim` (seeded RNG or deterministic cycles); new mechanics add **no RNG draw and no float work** when no tower of that kind exists.
- Save key `aegis-line:v1` untouched. Meshy credits: none may be spent without a fresh yes stating the cost.
- Budgets: Siege 200 bugs <= 600k triangles / 300 draw calls desktop, 300k/160 phone; Lane 750k/300 desktop, 300k/160 phone (`tests/visual.spec.ts`, `tests/siege-perf.spec.ts`); each tower model <= 5,200 triangles, atlas files < 1.1 MB.
- Run pure specs: `npx playwright test tests/<file> --project=desktop-chrome`. The full suite takes 25-40 min: run it in the background and do not edit `src/` while it runs. `npm run build` must pass (tsc strict).
- Tuning protocol (as campaign 1B): fix the shape with PI, then scale one stage `hp` per difficulty; targets: idle never wins; Commander expert >= 90%, casual 30-80%; Cadet casual >= 90%; Ace expert 60-95%, casual <= 20%. Every tuning step is a ledger line `Tune: <what>, old -> new, survey result`.
- Rulings: decide, ledger as `Task <id>: Ruling: <decision> - <why> - <cost if wrong>`, keep going. Only these stop the run: a paid action, an irreversible/destructive operation, something that needs the user's hands (phone, human playtest), or a plan so broken every path is a guess.

## Review Focus (checked by the final reviewer, each with a pinning test in the owning task)
1. **Free-play drift** through shared code (RNG draws, float order in `stats()`, new `Enemy` fields, `pickTarget`): pinned by A1, re-run after every task.
2. **Hidden-enemy stalemate**: a camouflaged/burrowed/untargetable bug that no tower of the phase can hit leaves the wave unfinishable (A8 rule 1.1, plus the sim test in K2.1/K2.10).
3. **Siege behaviour and cost of every mechanic with 200 bugs alive** (flak rays, tracer streams, mines on flow tiles, chain hops).
4. **Touch input**: reticle towers and 20 cards on a 390 px phone (no overflow, 44 px targets) (A9, K2.3).
5. **State cleanup**: selling or replacing a tower mid-effect (engineer's minis, seeder's mines, aura after sale, drone/gunship after sale, napalm pools) leaves no orphan entity or stale buff (each owning task).

## File structure
| File | Responsibility |
|---|---|
| `src/sim/config.ts` | Tower/enemy specs (extended: division, roles, mechanic params), `CATALOG_ORDER`, `TOWER_ART` |
| `src/sim/economics.ts` (new) | Pure model: archetypes, effective DPS, per-credit, coverage, credits available, threat, pressure index |
| `src/sim/mech/<kind>.ts` (new, one per new tower) | `TowerMechanic` step + helpers; registered in `src/sim/mech/index.ts` |
| `src/sim/combat.ts` | Statuses, target filters, mechanic registry hook, aura hook (all inert for legacy) |
| `src/sim/stage.ts` | `StageRules.bonus?`, `breaks?` |
| `src/game/stages/phaseN.ts` (new, N = 4..10) | Stage data per phase |
| `src/game/campaign.ts` | `ARSENAL_BY_PHASE`, phases flagged `playable` when their gates pass |
| `scripts/bots.ts`, `scripts/siege-bot.ts` | Role-aware `kit` profile, greedy extractor profiles |
| `src/render/*`, `src/ui/*`, `src/audio/audio.ts`, `tools/blender/catalog_towers.py` | Models, HUD tabs/cards, sounds, pipeline |
| `tests/balance-rules.spec.ts` (new) | R1/R2/R3 as assertions; `tests/tower-<kind>.spec.ts` per tower |
| `tools/economics-prototype/` | The advisor's scratch model (source for A2) |

## The tower protocol (every new tower, Tasks K1.x-K3.x; the tower's entry lists only what is specific)
1. **Catalog row.** Add the kind to `TowerKind` and `CATALOG_ORDER`; add `TOWERS[kind]` (name, role, color, `div`, `roles`, 3 levels) with the numbers of notes C verbatim; add its `TOWER_ART` row. `npx tsc --noEmit` shows every `Record<TowerKind, ...>` that needs the new key.
2. **RED.** `tests/tower-<kind>.spec.ts` (pure): stats equal notes C; `place`/`upgrade`/`sell` costs and the 70% refund; refused outside the arsenal; the mechanic assertions listed in the entry; works in a `Sim` and a `SiegeSim`; selling mid-effect leaves nothing behind. Run it and see it fail for the right reason.
3. **GREEN.** `src/sim/mech/<kind>.ts`: `export const <kind>: TowerMechanic = { step(sim, tower, stats, dt) {...} }`, registered in `mech/index.ts`; no `Math.random`; deterministic cycles per notes C.
4. **Bots.** Give the kind a role tag and a placement heuristic in `scripts/bots.ts` / `siege-bot.ts` (notes F1 B0); legacy profiles must not change.
5. **Rules.** `tests/balance-rules.spec.ts` already iterates `CATALOG_ORDER`: R2a-R2i must pass for the new kind; if one fails, tune the number (ledger `Tune:` line), not the assertion.
6. **Art and sound.** Blender pass (`tools/blender/catalog_towers.py`, task A10) from `art/towers/models/glb/<NN>-<slug>.glb`; card icon; sound from `art/audio/towers/README.md` copied to `public/sfx/` with `CREDITS.md` entries, synth fallback kept; render/audio tests extended (`tests/towers.spec.ts` triangle and muzzle checks).
7. **Gate.** Pure specs of the task + `lane-regression` + `towers` + `hud` pass; `npm run build`; ledger line; commit `Tower <n>: <name> (...)`.

---

## Part A: foundation (milestone M0)

### Task A1: free-play guard
**Files:** Create `tests/catalog-guard.spec.ts`.
**Produces:** characterization tests every later task keeps green.
- [ ] Write tests (they pass at once; they are characterization tests, ruling): `legacy tower table is frozen` (inline literal of the 15 level rows of pulse/cryo/arc/nova/rail), `free play arsenals are the classic five` (`TOWER_ORDER`, `FREE_LANE_STAGE.arsenal`, `FREE_SIEGE_STAGE.arsenal` equal `['pulse','cryo','arc','nova','rail']`), `legacy enemies and the 15 free waves are frozen` (ENEMIES hp/shield/armor/speed/reward of the 7 kinds; `WAVES` length 15 and a `JSON.stringify` hash literal), `phases 1-3 keep their arsenals`.
- [ ] Run, then break one number locally to prove each test can fail; restore. Commit `Guard: freeze legacy towers, enemies, waves and phase 1-3 arsenals`.

### Task A2: economics module
**Files:** Create `src/sim/economics.ts`, `tests/economics.spec.ts`. Source: `tools/economics-prototype/{econ,cover,phases}.ts` + notes B.
**Interfaces (produces):**
```ts
export type ArchetypeId = 'swarm'|'line'|'armored'|'shielded'|'boss'|'camo'|'burrow';
export interface Archetype { id: ArchetypeId; hp: number; shield: number; armor: number; sigma: number; pack: number; radius: number; camo?: boolean; burrow?: boolean; boss?: boolean }
export const ARCHETYPES: Record<'lane'|'siege', Record<ArchetypeId, Archetype>>;
export function effectiveDps(kind: TowerKind, level: 0|1|2, arch: Archetype, mode: 'lane'|'siege'): number; // saturated model, notes B2
export function perCredit(kind: TowerKind, level: 0|1|2, arch: Archetype, mode: 'lane'|'siege'): number;   // E / cumulative cost
export function coverage(stage: LaneStage | SiegeStage, range: number): number;                              // notes B3, path length within range, mean of the 15 best pads
export function creditsAvailable(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number;       // notes A, C_avail
export function threat(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number;                  // notes A, T(w)
export const PI = { b: 1.55, k: { lane: 0.175, siege: 0.087 } };
export function pressureIndex(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number;
```
Mechanic functions are keyed by `kind` and read the level's mechanic params (`TowerLevel`), so a new tower adds one entry (A3 defines the optional params).
- [ ] RED `tests/economics.spec.ts`: `legacy rows reproduce the advisor table` (lane per-credit within 0.02 for: pulse L1 swarm .42 / line .39 / armored .12; pulse L3 armored .33; nova L2 swarm .96; rail L1 line .52, L3 armored .57; cryo L1 swarm .65 (control equivalent); arc L3 shielded .92), `credits available for free play Commander` (260, 343, 471, 604, 834, 1033, 1265, 1540, 1910, 2189, 2589, 3010, 3364, 3843, 4663), `pressure index of P1 and P3 matches the fit` (P1 .53 .91 1.11 1.09 .89 1.02; P3 .48 1.03 .85 1.24 .90 1.03, +-0.03), `coverage at range 2.6 and 5.0 on the free lane matches 7.4 and 20.0 tiles` (+-5%).
- [ ] Port the prototype into `src/sim/economics.ts` (pure, no I/O, no `Math.random`); GREEN. Commit `Economics: pure per-credit, coverage and pressure-index model`.

### Task A3: one catalog record per tower
**Files:** Modify `src/sim/config.ts`, `src/sim/combat.ts` (`muzzleHeight`/`muzzleReach` delegate), `src/render/models.ts`, `src/render/units.ts`, `src/ui/ui.ts`, `src/audio/audio.ts` only where they hold per-kind maps. Test: `tests/catalog-record.spec.ts`.
**Produces:** `type Role = 'core'|'aoe'|'antiArmor'|'control'|'support'|'economy'|'detect'|'global'`; `type Division = 1|2|3|4`; `TowerSpec` gains `div`, `roles`; `TowerLevel` gains optional params `shards, dot, dotTime, corrode, armorPierce, ramp, income, mines, minis, aura, stun, crit` (typed, one doc line each, filled per tower later); `TOWER_ART: Record<TowerKind,{muzzleHeight:number; muzzleReach:number}>`; `CATALOG_ORDER: TowerKind[]` (catalog order, legacy ids `pulse,cryo,nova,rail` placed at #1,#5,#6,#7, `arc` excluded; grows per tower); `TOWER_ORDER` unchanged.
- [ ] RED `tests/catalog-record.spec.ts`: `every kind has division, roles and art`, `legacy muzzle values unchanged` (the 5 rows of today's maps), `CATALOG_ORDER has no duplicates and excludes arc`. Implement; `tsc` + `towers`/`hud`/`guard` specs green. Commit.

### Task A4: statuses, target filters, mechanic registry, RNG isolation
**Files:** Modify `src/sim/combat.ts`; create `src/sim/mech/index.ts` (`export interface TowerMechanic { step(sim: CombatSim, tower: Tower, stats: TowerLevel, dt: number): void }`, `export const MECHANICS: Partial<Record<TowerKind, TowerMechanic>> = {}`); test `tests/statuses.spec.ts`.
**Interfaces:** `Enemy` gains `burn: {dps:number; time:number}|null`, `coat: {slow:number; dot:number; corrode:number; time:number}|null`, `stun: number`, `reveal: number`, `underground: boolean`, `camo: boolean`; `ENEMIES` specs gain optional `camo?`, `burrow?` flags; `CombatSim.damage(e, amount, source, ignoreArmor, pierce = 0)` (pierce in 0..1 reduces armor by that share, default path identical); `protected canTarget(e: Enemy, t: Tower): boolean` (camo needs `reveal>0` or a tower with role `detect`; underground only detectors/mines); `stepTowers` calls `MECHANICS[t.kind]?.step(...)` first and `continue`s, legacy path untouched.
- [ ] RED: `burn deals true damage per second and refreshes without stacking`, `coat slows, ticks true damage and removes up to 3 armor but never below 0`, `a stunned bug does not move or take base damage for its duration (bosses immune)`, `a camouflaged bug is untargetable until revealed`, `an underground bug is hit only by detectors`, `statuses end and clear on death`, `with no new tower and no status the step is bit-identical` (run 3 recorded lane games and compare `Run` objects with `lane-baseline.json` entries).
- [ ] Implement inert-by-default; `lane-regression` + `sim` + `shields` + `siege-*` green. Commit.

### Task A5: aura hook
**Files:** `src/sim/combat.ts` (`stats()`), `tests/aura.spec.ts`.
**Produces:** `CombatSim.auras: Aura[]` (empty unless a tower registers one) and `stats()` that applies `{rate:+x, damage:+n, range:+x, armorPierce}` only when `auras.length > 0` and the tower is inside an aura; otherwise returns exactly today's object.
- [ ] RED: `stats returns the same numbers when no aura exists`, `an aura raises rate and damage of up to 3 towers in range, highest DPS first`, `selling the aura tower removes the bonus the same step`. GREEN; guard + lane-regression. Commit.

### Task A6: stage-rule overrides and the arsenal schedule
**Files:** `src/sim/stage.ts`, `src/sim/sim.ts`, `src/sim/siege/siege.ts`, `src/game/campaign.ts`, `tests/stage-rules.spec.ts`.
**Produces:** `StageRules.bonus?: readonly number[]` (clear bonus per wave, index = wave-1), `StageRules.breaks?: readonly number[]` (extra seconds of break after wave i+1); `ARSENAL_BY_PHASE: Record<number, readonly TowerKind[]>` exactly per spec table (kinds not implemented yet are filtered by `CATALOG_ORDER` at read time, so the data can be written now).
- [ ] RED: `bonus override replaces the clear bonus of that wave only`, `breaks extend the countdown`, `defaults leave the credit trace of a free game identical`, `ARSENAL_BY_PHASE is cumulative, adds at most 3 per phase, has all 20 by phase 10 and keeps phases 1-3`. GREEN, commit.

### Task A7: role-aware bots
**Files:** `scripts/bots.ts`, `scripts/siege-bot.ts`, `tests/bots-kit.spec.ts`.
**Produces:** `PROFILES.kit` (plan built from the arsenal by roles: core first, then antiArmor/aoe/control as the phase's enemies demand, detect when camo/burrow appear, support only behind a core cluster, economy only on breathers) and `PROFILES.greedyAlways`/`greedyBreather` (extractor at once vs only when `pressureIndex` of the next wave <= 0.65); placement helpers per mechanic class (`bendInterior`, `straightAligned`, `behindCluster`, `anywhere`, `reticleOnDensest`); `survey()` accepts any profile name. Legacy profiles and their random streams unchanged.
- [ ] RED: `legacy profiles still replay the baseline`, `kit on phase 3 builds a cryo by wave 3 and wins Commander at least as often as expert minus 10 points`, `kit with a detector in the arsenal builds one before the first camo wave on a fixture stage`. GREEN, commit.

### Task A8: the three rules as tests
**Files:** Create `tests/balance-rules.spec.ts`.
**Consumes:** economics (A2), catalog (A3), phases (`PHASES`).
- [ ] Implement as pure assertions, data-driven over `CATALOG_ORDER` and over `PHASES.filter(p => p.playable && p.n >= 4)` so they grow with the work: **R2a-R2i** (notes A2 table, thresholds verbatim), **R1** (notes A1.1-A1.3: counter in the arsenal for every enemy kind a phase spawns, taste before mass, counter cost <= 0.35 x `creditsAvailable(mass-1)`), **R3** (notes A3.1-A3.6: opener, pressure pairs, breather PI and income, boss wave, extractor slack >= 220). `R2g` and `R2h` also run on the five legacy kinds now. Start: all green on legacy; each later task makes its own rows real. Commit `Rules: wave budget, cost-benefit and sawtooth as executable tests`.

### Task A9: arsenal-driven HUD with division tabs
**Files:** `src/ui/ui.ts`, `src/game/Game.ts` (digit hotkeys), `src/styles.css`, `tests/arsenal-ui.spec.ts` (+ `hud.spec.ts` kept green); dev hook to start a stage with an arbitrary arsenal.
**Behaviour:** the build cards come from the stage arsenal (not `TOWER_ORDER`), grouped in four division tabs (a tab is hidden while it has no tower); `1-5` choose within the active tab, `Q`/`E` (or `[`/`]`) switch tabs; <= 5 towers keep today's single row and today's hotkeys exactly; phone: horizontally scrollable card row, 44 px targets, no page overflow at 390x844 and landscape.
- [ ] RED (browser): `five towers show one row and Digit1-5 as today`, `twelve towers show division tabs and hotkeys follow the active tab`, `no horizontal overflow at 390x844 with twenty cards`, `cards read the stage arsenal in both modes`. GREEN; `hud`, `siege-ui`, `playtest`, `siege-playtest` green. Commit.

### Task A10: Blender pipeline for catalog towers
**Files:** Create `tools/blender/catalog_towers.py` (pattern of `meshy_towers.py`), `tests/catalog-models.spec.ts`.
**Behaviour:** `blender -b -P tools/blender/catalog_towers.py -- --slug 02-flak-360 --out src/assets/towers/<division>/` copies the raw GLB to a short path, decimates to <= 5,000 triangles, splits base/head/barrel by height/forward axis (like the existing script), bakes color/normal/orm into the division atlas (4 divisions, each atlas webp < 1.1 MB), writes the GLB and an `index.json` of parts. `towerModel(kind, level)` and `parseTowers` read the division GLBs (legacy five keep `towers.glb`).
- [ ] RED `tests/catalog-models.spec.ts`: `a processed tower has base head and barrel, <= 5200 triangles, stands on its pad, barrel forward at muzzle height` (parametrised over processed slugs; start with none). Run the script on slug `02-flak-360` as the proof case; ledger the Blender time and any fallback. Commit script + the first asset.

---

## Kit 1: phases 4-5 (milestone M1). Towers: Flak, Polymer, Disc, Extractor (+ Howitzer/Sniper already exist)

### Task K1.1: Flak 360 (`flak`, #2)
Notes C row 2. **Tests:** `fires only with a bug in range`, `8/12/16 rays evenly spaced, rotated 22.5 degrees per burst (deterministic)`, `each ray hits the first bug it crosses`, `hits air-flagged bugs`, `L3 burn 5 dps for 2 s (true damage)`, `siege: 200 bugs at a wall cost < 1 ms per step` (budget measured, ledger the number). Specific: hitscan with rendered tracer events (`shoot` event carries the ray list); rotation index lives on the tower (no RNG).

### Task K1.2: Polymer cannon (`polymer`, #4)
**Tests:** `coats the most advanced uncoated bug`, `splash coat 0/0.6/0.8 of neighbours`, `slow .45/.50/.55 for 4 s, bosses half (pace())`, `DoT 0/6/14 dps true`, `L3 corrodes 3 armor while coated, not below 0, no stacking with Overclock`, `coat expires and a re-coat refreshes`. Uses A4 coat status.

### Task K1.3: Magnetic disc launcher (`disc`, #3)
**Tests:** `the disc flies straight to max range and back at 8 tiles/s`, `each bug is hit once per leg, max 3/4/6 per leg`, `L3 armorPierce .5`, `a disc whose tower is sold finishes its flight or disappears the same step (ledger the ruling)`. New projectile kind `disc` in `Projectile` (render: a spinning blade mesh).

### Task K1.4: Ore extractor (`extractor`, #17)
**Tests:** `pays +30/+55/+85 credits at every wave clear`, `max 2 per run (third is refused)`, `no income while the wave is running`, `income appears in the card and the HUD ticker`, `sell refunds 70% of spent`, `R3 extractor slack on breathers` (from A8). Mechanic is a `waveClear` hook, not a `step`.

### Task K1.5: bot support for kit 1
Roles: flak `aoe` (placed `bendInterior`), polymer `control`+`antiArmor`, disc `core` (`straightAligned`), extractor `economy`. Add the greedy profiles' first survey: on a fixture stage `greedyBreather` >= expert - 5 points and +15% credits; `greedyAlways` <= expert - 15 points (ledger the numbers; if not punished, raise the pressure of the pressure waves, not the assertion).

### Task K1.6: Phase 4 "Mine Seven" (Siege) stage data
**Files:** `src/game/stages/phase4.ts`, `src/game/campaign.ts`, `tests/stage-phase4.spec.ts`, `tests/campaign-balance.spec.ts` (new rows). Pattern: `phase2.ts`.
Data: 7 waves `O P P B P P F` (notes E), PI targets, start credits 560/480/440 (cadet/commander/ace), arsenal `['pulse','cryo','nova','flak','polymer']`, Bulwark taste w3 / mass w5, `bonus` override from A3.4, 2 sides plus the two-burrow layout of the spec **without** the new-burrow rule (campaign part 2), provisional look `salt`, final wave carries a heavy Bulwark group as the boss stand-in.
- [ ] RED `tests/stage-phase4.spec.ts`: structure (5-8 waves, arsenal, cumulative per schedule), `R1 and R3 rows for phase 4`, ledger targets via `playSiege` (idle 0; cadet casual >= 90; commander expert >= 90 and casual 30-80; ace expert 60-95, casual <= 20) with the seeds of `campaign-balance.spec.ts`.
- [ ] Tune with the protocol until green; flag phase 4 `playable` and extend `campaign-flow` (opens only after phase 3 is won). Commit.

### Task K1.7: Phase 5 "Fungus Grove" (Lane) stage data
Same shape as K1.6: 8 waves `O P P B P P B F`, start 380/320/300, arsenal adds `rail, disc, extractor` (8 towers), first extractor phase (slack >= 220 on w4 and w7), a long trail map (≥ 6 bends), Matriarch stand-in on w8, look `canyon` provisional. Tests as K1.6 (`playLane`/`survey`). Commit.

### Task K1.8: Kit 1 gate
- [ ] Full suite on the dev server, then the production build (`RELEASE_URL=http://127.0.0.1:4188/`); captures of each tower firing in lane and siege (desktop + phone); `artifacts/game-progress.md`; ledger summary with all `Tune:` lines. Commit and tag `kit-1`.

---

## Kit 2: phases 6-8 (milestone M2). Towers: Optical, Mortar, Tesla, Vulcan, Incinerator, Drone, Radar, Overclock; enemies Burrower and Stalker

### Task K2.1: Burrower enemy (`burrower`)
Notes D1. **Tests:** `cycle 2.0 s surfaced / 2.5 s underground`, `speed 1.1 surfaced 1.5 underground`, `underground only detectors and mines can hit it, no slow`, `in siege it must surface to cross any wall and chews like the others`, `a wave of burrowers with only detectors in the arsenal still ends` (stalemate guard), `kill reward and leak`. Model: stand-in from the existing hatchling mesh, darker material, submerge animation (ruling; a real model needs Meshy credits).

### Task K2.2: Optical turret (`optical`, #14)
**Tests:** `crit x2.5/x3/x3 on every 5th / 4th / 3 of every 10 hits (deterministic cycle)`, `detects camouflaged and burrowed bugs`, `L2 a hit reveals the bug to every tower for 3 s`, `range 3.0/3.2/3.5`.

### Task K2.3: Mortar + shared reticle control (`mortar`, #8; B6)
**Interfaces:** `CombatSim.setAim(towerId: number, x: number, z: number | null): void` (null = auto densest cluster); `Tower.aim: {x,z}|null`; Game: desktop click on the field with the mortar selected sets the reticle, **mobile tap-and-hold** sets it, a dashed ring shows the splash; bots use `reticleOnDensest`. **Tests:** `auto aims at the densest cluster in range`, `an explicit reticle is kept until cleared or out of range`, `splash 1.6/1.8/2.0 with nova falloff, flight 1.6 s`, `min range 1.5`, `L3 napalm pool r .6 x splash, 3 s, 10 dps true, ground only`, `touch: hold sets the reticle and a plain tap still selects` (browser), `pool removed when the tower is sold`.

### Tasks K2.4-K2.9 (tower protocol each)
- **K2.4 Tesla `tesla` #15:** `instant chain 5/7/10 targets, hop reach 1.7, x0.8 per hop`, `x1.5 vs shields`, `armorPierce .5`, `EMP stun every 6th/5th/4th discharge, 0.5/0.7/1.0 s radius 1.5, bosses immune`; rendered as fired dart + wire + sparks (not blue). Reuses arc's hop search.
- **K2.5 Vulcan `vulcan` #9:** `spin-up 2 s from 25%, spin-down after 1.5 s idle`, `hit chance 1.0 at <= 2 tiles falling to 0.6 at max range, deterministic cycle`, `misses run into the pack 50%`, `L3 armorPierce .6`, tracer stream within the perf budget (siege-perf).
- **K2.6 Incinerator `incin` #12:** `cone 50 degrees length 2.2/2.4/2.8`, `ticks 5/s with armorPierce .5`, `burn 5/9/14 dps true for 3 s refresh no stack`, `hits ground and hovering bugs, not the Reaper in flight`.
- **K2.7 Drone fighter-bomber `drone` #10 (XL, aircraft B5):** `Aircraft` entity (position, mode, orbit r 2.5 around the reticle or the strip, untargetable, shadow); airstrip structure on a free tile; `bombs 45/70/100 splash 1.0/1.1/1.2 every 1.8/1.6/1.4 s when a bug is under it`, `gun 6/7/8 range 1.2`, `L3 two homing missiles x70 every 2.5 s within 3`; sold tower removes the airframe the same step; reticle control from K2.3. Bots: `anywhere` for the strip.
- **K2.8 Radar HQ `radar` #19:** `aura +15/+15/+20% range`, `L2 towers in the aura target camo and burrowed bugs in their own range`, `L3 +15% rate and armorPierce .25 for ballistic towers`, no effect on economy/support towers, uses A5.
- **K2.9 Overclock rig `overclock` #16:** `flask splash .8/.9/1.0 and acid cloud corrode -2/-3/-3 for 3 s`, `aura on up to 3 towers (highest DPS first): +20/25/30% rate and +1/+2/+3 damage`, `cryo and polymer: rate only`, `no effect on economy or support towers`, `R2i synergy cap <= 1.5x`, uses A5.

### Task K2.10: Stalker enemy (`stalker`)
Notes D1. **Tests:** `invisible to non-detecting single-target towers`, `revealed by optical L2 hit, radar L2 aura, strike, mortar napalm for 3 s`, `AoE, flame, flak, chain hops and mines hit it incidentally`, `stalemate guard: a stalker wave ends with only detectors in the arsenal`. Model: stand-in (desaturated dither on the scout mesh, no shimmer glow).

### Tasks K2.11-K2.13: phases 6, 7, 8 stage data (as K1.6/K1.7)
- **K2.11 P6 "Acid Marsh" (Siege):** 7 waves `O P P B P P F`, start 600/520/480, arsenal + `optical, mortar`, Burrower taste w3 / mass w5, soldiers on (cost 90).
- **K2.12 P7 "Ice Plateau" (Lane, two trails that merge):** 8 waves, start 450/380/350, arsenal + `tesla, vulcan, incin`, Flyer (Warden) taste w3 / mass w5, breathers use one trail, F uses both. Needs a two-path lane map (`LaneStage.waypoints` is one path today: generalize to `paths?: [number, number][][]` with `lane` choosing the path per group; guard: the single-path default is unchanged; test `two paths merge and share the final straight`).
- **K2.13 P8 "Fallen City" (Siege):** 8 waves, start 700/600/560, arsenal + `drone, radar, overclock`, Stalker taste w2 / mass w5, breathers 1-2 sides, Reaper stand-in (heavy escort group) on w8.
Each: rules rows, ledger targets, tuning, `playable`, `campaign-flow`.

### Task K2.14: Kit 2 gate (as K1.8, tag `kit-2`; add the R2j damage-share survey on phases 7 and 8)

---

## Kit 3: phases 9-10 (milestone M3). Towers: Plasma, Engineer, Mines, Gunship

- **K3.1 Plasma lance `plasma` #13:** `damage 36/64/140 true dps`, `ramp to x3/x3.5/x4.5 over 4 s on the same target, reset on retarget with 0.15 s delay`, `default targeting 'strong'`, hits are instant in the sim, rendered as a stream of incandescent slugs (no glow beam).
- **K3.2 Mine seeder `mines` #18 (ground effects B4):** `plants within 2.2 every 2.5/2.0/1.6 s up to 6/8/10 active`, `triggers on ground bugs including camouflaged and burrowed, not the Reaper in flight, not hover >= 0.45`, `60/100/170 damage splash .7/.8/.9`, `L1-2 clear at wave end, L3 persists (cap 10) and ignores armor`, `siege: plants on the tiles with the most flow traffic (nav tests)`, `selling the seeder removes its mines`.
- **K3.3 Combat engineer `engineer` #20 (L):** `carbine 10/14/20 range 2.8`, `a mini-turret every 8/7/5 s on a free tile within 2.5 that covers the path, only while a bug is within 4`, `lifetime 20 s, max alive 2/3/4`, `mini 8/11/15 dmg, 2.5/2.8/3.0 per s, range 2.2`, `building on a mini's tile removes it`, `selling the engineer removes its minis`, `minis never block the path or a wall`.
- **K3.4 Gunship `gunship` #11 (XL, aircraft B5):** `speed 2.4/2.6/2.8`, `auto-chase the lead bug or lock on the reticle (mode toggle on the card)`, `cannons 6/7/8 per s`, `missiles x2 50/90 every 3/2.5 s`, `L3 cannon pierce .4`, `heliport structure`, `sold tower removes the airframe the same step`.
- **K3.5 P9 "Ash Fields" (Lane, short trail):** 6 waves `O P P B P F`, start 560/480/440, arsenal + `plasma, engineer, mines`, a plasma is an opening choice.
- **K3.6 P10 "Mother Nest" (Siege):** 8 waves, start 800/700/650, arsenal + `gunship` (all 20), final wave carries the existing Queen (`leviathan`); the fury rules stay for campaign part 4.
- **K3.7 Kit 3 gate** (tag `kit-3`).

---

## Part C: cross-phase (milestone M4)

### Task C1: free-play "Catalog" arsenal
Menu switch `Arsenal: Classic | Catalog` (Classic default and persisted separately, save key untouched); `FREE_LANE_CATALOG`/`FREE_SIEGE_CATALOG` stages (all 20, no Ricochet; waves = the free waves with Stalker/Burrower folded into waves 9-15 and a breather every third wave); own baseline `tests/fixtures/catalog-baseline.json` and `tests/catalog-difficulty.spec.ts` with the ledger targets. Guard: classic free play unchanged (A1).
### Task C2: surveys and journey
`R2j` damage share (no tower > 45% of damage in a phase with >= 6 kinds), extractor greedy profiles on P5 and P7, rule-1 counter ownership >= 90% (expert) on P4-P10, a **journey bot** that wins phases 1-10 in order through the real UI flow, progress surviving reload.
### Task C3: art, sound and performance audit
Every catalog tower has card, model (or recorded stand-in), sound; `public/sfx/CREDITS.md` lists every file used; budgets: `siege-perf`, `visual` on the heaviest stage with 12+ towers and 200 bugs; release build size note.
### Task C4: final review
`../subagent-driven-development/scripts/review-package` (from the superpowers plugin) -> fresh reviewer on the most capable model with the Review Focus above verbatim and the ledger's `Ruling:` lines; Critical/Important fixed test-first in one pass; Minors listed under "Deferred minors"; update `artifacts/game-progress.md`, the memory notes, `docs/tower-catalog.md` (final stats table), delete the workspace; collect all `Ruling:` lines in the final message.

## Self-review (done at writing)
Spec coverage: goals 1-5 map to K1-K3 (towers), A2/A8 (rules), K*.phase tasks (campaign), C1 (Catalog arsenal), A1 (guard). Interfaces consistent: `TowerMechanic`, `MECHANICS`, `setAim`, `Aircraft`, `StageRules.bonus/breaks` are defined in A4/A6/K2.3/K2.7 before use. Known weak spots recorded as rulings: the model ranks towers but does not predict win rates; every number is a first guess until its phase survey passes.
