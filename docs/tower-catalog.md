# Tower catalog (from the user, 2026-12-06) and balance rules

Source: "Catálogo Tático de Torres". Damage types: ballistic (armor reduces it), explosive (AoE, breaks armor), thermal/chemical (DoT), energy/plasma (high penetration), cryo/EMP (control).
Current game armor: flat reduction per hit with a floor of 20% of the damage (`Math.max(remaining*0.2, remaining-armor)`, src/sim/combat.ts).

| # | Tower | Div | Cost | Range | Rate | Core mechanic |
|---|---|---|---|---|---|---|
| 1 | Sentinel HMG | 1 | low | short/med | high | twin tracer, first-in-path, weak vs armor |
| 2 | Flak 360 | 1 | low | very short | med | 8 radial shrapnel per burst, best on U-bends |
| 3 | Magnetic disc launcher | 1 | low/med | med | med | elliptical arc, pierces on the way out and back |
| 4 | Polymer / acid cannon | 1 | low/med | med | med | sticky foam: 40-60% slow, later corrosive DoT |
| 5 | Cryo emitter | 1 | med | short | slow | radial freeze 1.5-2 s, brittle shell +20-30% explosive/energy |
| 6 | Howitzer | 2 | med | med | slow | AoE, armor-breaker, anti-tank |
| 7 | Sniper railgun .50 | 2 | med | global | very slow | hitscan, ignores light/medium armor, priority "strongest" |
| 8 | Mortar battery | 2 | med | global (fixed zone) | slow | player-set reticle, big AoE, retargetable |
| 9 | Vulcan gatling | 2 | med/high | long, straight | extreme | 6 barrels, spread at range, saturates straights |
| 10 | Drone fighter-bomber | 2 | med/high | global air route | med | airstrip, flight pattern, strafes and drops bombs |
| 11 | Gunship | 2 | high | global mobile | high | follow cursor / lock / auto-chase, missiles |
| 12 | Incinerator | 3 | med | short/med | continuous | cone, burning 3 s |
| 13 | Plasma laser | 3 | very high | long | continuous | ignores 100% armor, ramp-up on same target |
| 14 | Optical turret | 3 | med | med | very high | native detection of camouflaged/burrowed, crits |
| 15 | Tesla / EMP | 3 | med/high | med | med | chain lightning up to 4, periodic EMP stun |
| 16 | Overclock / chemical | 3 | med | med | med | acid clouds on enemies, +15% rate / +1 dmg buff on nearby towers |
| 17 | Ore extractor | 4 | med | - | - | passive credits per wave |
| 18 | Mine seeder | 4 | med | short (route only) | med | mines planted on the path, last line of defense |
| 19 | Radar | 4 | med/high | med/long | - | aura: +15% range, later thermal vision, rate, ignore immunities |
| 20 | Combat engineer | 4 | med | med | med | carbine + auto-deployed 20 s mini-turrets |

## Balance rules proposed by the user

1. Wave budget: credits earned up to wave N must allow buying the counter to a new enemy 1-2 waves before it arrives in mass.
2. Cost-benefit: cheap towers (HMG, Flak) have high DPS per credit early but lose efficiency vs armor; expensive ones (plasma, gunship) have lower DPS per credit at level 1, scale exponentially with upgrades and ignore armor.
3. Sawtooth pacing: alternate 2 pressure waves with 1 breather wave (fewer enemies, good credits), so the player can reorganize or invest in the extractor.

## Review (assistant, 2026-12-06)

- Rule 1: adopt, as a test. It is checkable with the bots (credits at wave N-2 vs counter cost) and fits `StageRules.arsenal`, which already gates what exists per phase.
- Rule 2: adopt the direction, not "exponential". Flat armor with a 20% floor already punishes cheap high-rate towers, so that half is real. Exponential upgrade scaling plus armor-ignore on the late towers would trivialize phases 8-10; use diminishing returns and verify with a DPS-per-credit table (swarm / armored / boss) and the bot survey, not by feel.
- Rule 3: adopt for new phases (4-10). Today phase 3 climbs without a breather (waves 1-6 rise steadily, wave 7 is the Ram). Do not retrofit phases 1-2 (validated, free play pinned by lane-regression). Without breathers the extractor (17) is a trap.
- Gap: the catalog assumes enemies the game may not have yet (flying, camouflaged/burrowing, "Plasma Bugs", "Tanker Bugs"). Check and spec them before building towers 10, 11, 14, 15.
