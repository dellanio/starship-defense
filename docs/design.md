# STARSHIP DEFENSE - design

## Brief
- Player promise: command a frontier outpost in the desert and hold it against the swarm from the burrow.
- Target feeling: calm planning that turns into a loud, readable firefight.
- Primary verb: place towers. Secondary: upgrade, sell, retarget, call wave early, fire orbital strike.
- 5-30 s loop: read the next-wave preview, spend credits, watch the line, patch the leak.
- 1-5 min change: new insect types (swarm, armor, shield, queen) force a mixed defense.
- Lose: core integrity reaches 0. Results show wave and leaks; retry is one tap.
- Reward vs risk: credits per kill; early-call bonus trades safety for money; amp nodes give +30% damage on specific tiles.
- Skill: coverage of path bends, counters (Ricochet vs shields, Piercer vs armor, Cryo to stack splash), strike timing.
- Non-goals: mazing, multiplayer, meta progression.

## Core loop contract
Player places and upgrades towers to stop waves reaching the core while limited credits and escalating enemy types
create risk; kills and clears pay credits (more power), leaks cost integrity, defeat offers instant retry.

## Level plan
18x11 position, one serpentine trench from the burrow (west) to the base (east), long bends.
W1-2 scouts (teach the Sentinel), W3 hatchling swarm (splash), W5 bulwarks (Piercer), W7 shielded flyers (Ricochet), W8 queen at 55% strength,
W9-14 mixed pressure, W15 full queen. Next wave composition is always shown.

## Difficulty
Balanced on 2026-11-30 against simulated players (`scripts/bots.ts`), checked by `tests/difficulty.spec.ts`.

| Level | Bug health | Late growth | Credits | Base | Target |
| --- | --- | --- | --- | --- | --- |
| Cadet | x1.1 | 0.026 | 320 | 25 | a beginner wins and loses a few lives |
| Commander | x1.2 | 0.034 | 260 | 20 | good play wins with losses, casual play wins about half |
| Ace | x1.2 | 0.043 | 260 | 15 | the best play wins narrowly; good play about half; casual rarely |

Health per wave `w`: `1 + 0.1 (w-1) + ramp (w-1)^2`. A Queen that breaks through costs 10 lives, so she never
ends a healthy run by herself, and strong play can still kill the last one (wave 15 strength 0.5).
Rules, towers, rewards and wave composition are unchanged. Re-measure with `npm run balance`.
Open: flawless play still finishes Cadet and Commander untouched; bots are not people.

## Art direction
See `docs/art-direction.md`: infantry ballistics against an insect swarm, no beams, an identity of our own.
Done: insects, turrets, projectiles, desert scenery, base and the olive field panel.

## Architecture
`sim/` pure TypeScript rules (fixed 60 Hz step, seeded RNG, emits typed events; runs headless in Node),
`render/` Three.js view of sim state + VFX driven by events, `ui/` DOM HUD, `audio/` Web Audio synth,
`game/Game.ts` wires input intents to sim commands.
