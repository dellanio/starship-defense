# Campaign Part 1B Implementation Plan: phase 3, the Ram and the end of Act I

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Phase 3 (Lane, Echo Canyon) with its own map, look and the first boss, the Ram (Aríete), plus the Act I closing; the whole of Part 1 ends here with a stop for the user's playtest.

**Architecture:** The boss is a new enemy kind with a small phase machine kept in the simulation (`Enemy.boss`), driven by path distance so it needs no new map data; the renderer reads the machine to draw the warning and the pose. The canyon is a third `Look`. Everything else reuses Plan 1A (stages, looks, journey, medals).

**Tech Stack:** As Plan 1A; Blender 5.2 headless (`tools/blender`) and the Meshy CLI for the final model.

**Spec:** `docs/superpowers/specs/2026-12-01-campanha-design.md` (phase 3 row, Ram row, "Regras das lutas", art and credits rules). **Requires Plan 1A built** (`docs/superpowers/plans/2026-12-01-campanha-1a-fundacao.md`): `LaneStage`, `LaneMap`, `Look`, `PHASES`, `Phase.playable`, screens, medals, the campaign test hooks.

## Global Constraints
- Everything in Plan 1A's Global Constraints still holds, in particular: free play untouched (`lane-regression` unchanged: no boss code runs unless a stage lists the Ram), budgets, olive-green UI in English, physical projectiles only, no film names or emblems, ledger and backup (`backup-before-campaign-1b/`).
- The Ram can be beaten with what the player owns in phase 3: Sentinel, Cryo and the strike; no new tower or common insect is introduced, only the Hatchling is first met here (already in `ENEMIES`).
- The fight rules (spec): warning of 2 s with the stretch to the next bend lit on the ground, then a charge much faster than walking; at the bend wall it is stunned and **loses its armor** for the counter-attack window; below half health the charges come at half the interval; on the last straight it charges the base, deals damage, is stunned there (the last window) and afterwards keeps hitting the base without charging; **it never leaves**: the phase is won only with the Ram dead; a leaking boss does not disappear like a common bug.
- Credits: the Meshy model costs credits (estimate 15–30 each, balance noted 1612). **Nothing paid is submitted without the user's explicit yes**, the cost stated first. Reference image: the user sends one, or it is generated in Meshy (cost stated, user approves the image before the model). Until the user approves the model, the phase plays with the code-built stand-in; the part counts as done only with the final model.
- Triangles of the boss model: at most 6,000 (lane budget keeps ≥ 40k spare); one 512 px texture set; animation in code (no skeleton required).

## Review Focus
- The Ram dies mid-warning, mid-charge, mid-stun, in the last stretch and while hitting the base → no stale glow on the ground, no leftover stun or speed, the wave clears, the run is won (Task 2).
- Strike or Cryo during the warning and the stun (slow must not stretch the 2 s warning past the rules nor freeze the stun forever) (Task 2).
- Saves and slow-downs at frame boundaries: speed 2×, hit-stop, pause during the warning → timers advance with simulation time only (Task 2).
- The base falls while the Ram is charging → the run ends once, no later event touches a finished run (Task 2).
- Free play with the Queen and every other enemy kind behaves exactly as before: nothing in the new code path reads `Enemy.boss` for other kinds (Task 2).
- Phase 3 played after phase 2 or after a free run → no stale look, boss state, arsenal or glow (Tasks 1, 4).

## Shared interfaces

```ts
// src/sim/config.ts: EnemyKind gains 'ram'
// ENEMIES.ram  { name: 'Ram', trait: 'Boss', … }   numbers are the builder's (spec: beatable with Sentinel + Cryo + strike)
// SIEGE_ENEMIES.ram, FOCUS.weight.ram, bug-model tables: entries required by their Record types (Siege never spawns it)

// src/sim/combat.ts
export type BossPhase = 'walk' | 'warn' | 'charge' | 'stun' | 'base';
export interface BossState {
  phase: BossPhase; timer: number;           // seconds left in warn / stun, seconds since the last charge in walk
  from: number; to: number;                  // path distances of the stretch being warned or charged
  armorOff: boolean; enraged: boolean;       // enraged: health below half
  charges: number;
}
// Enemy gains: boss?: BossState
// SimEvent gains: { type: 'boss'; op: 'warn' | 'charge' | 'impact' | 'stun' | 'recover' | 'rage' | 'base'; x: number; z: number }
export const RAM = { warn: 2, charge: 3.4 /* speed multiple */, interval: 9, enragedInterval: 4.5, stun: 3, baseDamage: number, baseDps: number, armor: number };

// src/sim/laneMap.ts: LaneMap gains bends(): { distance: number; x: number; z: number }[]   // path distance of each bend
// src/game/stages/phase3.ts   export const PHASE3: LaneStage   // tight bends, 7 waves, arsenal ['pulse','cryo'], the Ram in wave 7
```

---

### Task 1: Phase 3 stage and the canyon look

**Files:** Create `src/game/stages/phase3.ts`, `tests/stage-phase3.spec.ts`; modify `src/sim/laneMap.ts` (`bends`), `src/render/looks.ts`, `src/render/environment.ts`.

- [ ] Write the failing spec: `the phase 3 map has at least four bends and a straight of four or more tiles before each`; `every pad is reachable and no pad blocks the path`; `bends() lists a distance per interior waypoint, increasing, inside pathLength`; `the canyon look is complete` (all fields, `backdrop 'canyon'`, `landmark 'bridge'`); a page spec through `startStage('canyon')`: `diagnostics.look === 'canyon'`, warm low light (key light colour redder than `aurora`), the landmark present, the path drawn from the stage's waypoints, and triangles/calls inside the Lane budget on desktop and phone.
- [ ] Run `npx playwright test stage-phase3`; expect FAIL.
- [ ] Implement: waypoints with closed bends (suggestion: a zig-zag across the 18×11 board), two amp tiles, a few blocked tiles placed where the canyon wall would stand; `bends()` from the path polyline. Canyon look: late-afternoon low sun, long shadows, rust-red cliff silhouettes for the backdrop, a collapsed bridge as the landmark across the far side, dust drifting, wind bed. Trench and base colours follow the look. Score with the ten-category scorecard on the three screens (empty, mid-fight, boss on screen) and redo until no category is below 2 and the average is ≥ 2.3; ledger the scores.
- [ ] Run the spec plus `visual terrain`; expect PASS.

### Task 2: The Ram in the simulation

**Files:** Modify `src/sim/config.ts`, `src/sim/combat.ts`, `src/sim/sim.ts` (end of path for the Ram), `src/sim/siege/config.ts` and the Record tables listed above; create `tests/boss-ram.spec.ts`.

**Interfaces:** Produces `RAM`, `BossState`, the `boss` event, `Enemy.boss`.

- [ ] Write the failing spec (pure, stage = a straight-bend lane with one wave holding only the Ram, no towers unless stated; step the sim with `dt = 1/60`):
  - `the Ram walks until its interval, then warns for two seconds without moving`: position unchanged during `warn`; `boss` event `warn` once; `from`/`to` are the current distance and the next bend.
  - `the charge is several times faster than walking and ends at the bend`: speed ≥ `RAM.charge × walking speed`; at the bend an `impact` event, then `stun`.
  - `a stunned Ram has no armor and does not move`; after `RAM.stun` seconds it recovers (`recover` event), armor and speed return.
  - `Cryo slows the walk but not the warning or the stun` (timers run on simulation time).
  - `below half health the interval is halved` and a `rage` event fires once.
  - `the last straight is a charge at the base`: damage `RAM.baseDamage` to lives once, stun there (`stun` window), then `phase 'base'`: no more charges, `RAM.baseDps` per second to lives; the enemy is still in `sim.enemies`.
  - `the wave is not cleared while the Ram lives, and the run is won when it dies at the base`; `the run is lost when its damage empties the base`.
  - `dying in any phase leaves no timers or events behind` (loop over the five phases).
  - `a free-play run with the Queen is unchanged` (`lane-regression` also covers it).
- [ ] Run `npx playwright test boss-ram --project=desktop-chrome`; expect FAIL.
- [ ] Implement the machine in `Sim.stepEnemies` for `kind === 'ram'` only (walk, warn, charge, stun; in the last straight `base`). Damage of a stunned Ram uses armor 0 through one `armorOf(e)` helper used by the shared damage code (all other kinds return their spec armor). Numbers: choose so the bots of Task 4 meet the done criteria; ledger them.
- [ ] Run the new spec plus `lane-regression difficulty sim towers shields`; expect PASS.

### Task 3: Telegraph, pose, effects and the stand-in model

**Files:** Create `src/render/ramModel.ts`, `tests/ram-render.spec.ts`; modify `src/render/units.ts`, `src/render/bugModels.ts`, `src/render/vfx.ts`, `src/render/environment.ts` (ground strip), `src/audio/audio.ts`, `src/ui/ui.ts` (boss bar label).

- [ ] Write the failing spec (page, `startStage('canyon')` with the Ram forced early through the dev hook `spawnBoss('ram')`): the ground strip for the warned stretch is visible during `warn` (`diagnostics.boss.phase === 'warn'` and a strip instance count > 0) and gone after the charge; the boss bar shows "Ram" with its health; a `boss` event raises the camera shake once at `impact`; the model's draw calls and triangles stay inside budget; no console errors over a full fight.
- [ ] Run; expect FAIL.
- [ ] Implement the stand-in as a code-built armored beetle (hull plates, head, legs) with code-driven pose: head down in `warn`, stretched in `charge`, wobble in `stun`, plates visibly lifted while armor is off. Ground strip: a lit stripe along the path between `from` and `to`, amber, pulsing, not neon, readable on the canyon floor. Sound: synthesized low rumble for the warning, a crash at the impact, a lower roar on rage; reduced motion removes the pulse and the shake.
- [ ] Capture motion (warn, charge, impact, stun, recover, base attack) on the three screens and inspect each frame set; fix before moving on.
- [ ] Run the spec plus `bugs visual`; expect PASS.

### Task 4: Phase 3 balance, arsenal and flow

**Files:** Modify `src/game/campaign.ts` (phase 3 `playable: true`, stage `PHASE3`), `scripts/bots.ts` (the Ram is fought like any enemy; bots may use Cryo), `tests/campaign-balance.spec.ts`, `tests/campaign-flow.spec.ts`; create `docs/campaign-1b-ledger.md`.

- [ ] Extend the failing balance spec with phase 3 (Lane, 7 waves, arsenal `['pulse','cryo']`, strike on; the waves bring the Hatchling swarm in for the first time, alongside Scouts and Striders, and the Ram alone closes wave 7): `idle` loses on every difficulty; Commander `expert` ≥ 90% and `casual` between 30% and 80%; Cadet `casual` ≥ 90%; Ace `expert` between 60% and 95% and `casual` ≤ 20%; and the Ram is beaten in every winning run (the phase cannot be won without its death).
- [ ] Extend the flow spec: phase 3 opens only after phase 2 is won; starts with the Sentinel and Cryo cards; the Cryo is locked in phases 1–2; the canyon look and the low straight camera are active; `finishRun` shows medals as in 1A; the Ram appears in wave 7 and the boss bar is visible.
- [ ] Run both; expect FAIL; implement the wiring, tune waves, economy, integrity and the Ram's numbers until the targets hold, recording each round (numbers and win rates) in the ledger. If a target needs a change to a shared rule, stop and report.
- [ ] Run both plus `lane-regression difficulty`; expect PASS.

### Task 5: Act I closing

**Files:** Modify `src/game/Game.ts`, `src/ui/ui.ts`, `src/styles.css`, `src/game/campaign.ts`; extend `tests/campaign-flow.spec.ts`.

- [ ] Write the failing spec: after winning phase 3 the result screen's Next button leads to the Act I closing (title, a short paragraph in English about the silence the squad has just left behind, a Continue button), then to the journey with phase 4 shown as ahead. It is shown after every win of phase 3 (my call: simplest and harmless) and is always skippable (`Esc`/`Enter`); losing, or winning any other phase, never shows it.
- [ ] Run; expect FAIL; implement the screen with the existing modal style (olive-green, notch plates, ≥ 44 px buttons) and the story text; run; expect PASS.

### Task 6: The final Ram model (paid, gated on the user)

**Files:** Create `assets/ram/` (source images, GLB), `tools/blender/ram_cut.py` (if the existing cutting script is not reusable); modify `src/render/ramModel.ts`, `src/render/bugModels.ts`; evidence in `artifacts/ram/`.

- [ ] **Stop and ask the user** for a reference image of the Ram, or offer to generate one in Meshy; state the credit cost before any call (balance first through `meshy auth status`/balance), and wait for an explicit yes. Show the image and wait for approval.
- [ ] Only after approval: generate the model once, with the cost stated and a yes in hand, download it, inspect the preview, report the actual charge. A second attempt is a new question to the user.
- [ ] Optimize in Blender to ≤ 6,000 triangles, one 512 px texture set, separate the head and the plates so the pose code can move them; load it in place of the stand-in with the same pose hooks; keep the stand-in as the low-quality/fallback model.
- [ ] Capture the fight again (motion sets on the three screens), score with the ten-category scorecard (no category below 2, average ≥ 2.3), check triangles and calls with the Ram on screen against the Lane budgets (desktop and phone), and fix.
- [ ] Run `ram-render visual`; expect PASS.

### Task 7: Whole check and hand-over for the playtest

- [ ] Typecheck, `npm run build`, then the full recipe (preview on 4188 in the background and `RELEASE_URL=http://127.0.0.1:4188/ npx playwright test --reporter=line`, about 20 minutes, no edits in `src` meanwhile); expect every test to pass, including `lane-regression`.
- [ ] Capture and inspect on the three screens: journey with phase 3 open, briefing, phase 3 in play, each Ram phase, the Act I closing, the result screen with medals.
- [ ] Update `artifacts/game-progress.md` and the memory note; run the final whole-branch review with a fresh reviewer on the most capable model; fix Critical and Important findings with tests that fail first; list Minor ones.
- [ ] Hand over for the playtest: the playable path (menu → journey → phases 1–3 → Act I closing), what is still ahead (phases 4–10), the credits spent and left, and the user-only checks (fun, real duration, phone, how the Ram feels).

## Not covered by this plan
Phases 4–10, the other three bosses and the final screen (Parts 2–4); any change to free play.
