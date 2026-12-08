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

## Final stats, as shipped (2026-12-08)

From `src/sim/config.ts` (TOWERS, CATALOG_ORDER) and the phase arsenals (`src/game/stages/phase*.ts`): the phase where each tower first joins the arsenal. Rate is shots (or bursts, pulses, sorties) per second; range in tiles; costs are build / first upgrade / second upgrade. Damage 0 means the tower works another way (slow and acid, income, aura). Two names changed from the user's list for the no-energy-weapon rule and the dock plate: #13 is the Furnace, #18 the Minelayer, #20 the Engineer. Every tower has its own Blender-cut model except the Drone strip and the Gunship heliport (the Extractor's pad under their aircraft); see docs/torres-ledger.md for every tuning decision.

| # | Kind | Name | Div | Debut | Cost L1/L2/L3 | Damage L1/L3 | Range L1/L3 | Rate L1/L3 | Roles |
|---|---|---|---|---|---|---|---|---|---|
| 1 | pulse | Sentinel | 1 | 1 | 70/80/140 | 11/31 | 2.6/3.1 | 2.8/4.2 | core |
| 2 | flak | Flak 360 | 1 | 4 | 80/80/140 | 12/19 | 1.6/1.8 | 1.2/1.4 | aoe |
| 3 | disc | Disc | 1 | 5 | 100/100/170 | 14/40 | 3/3.4 | 0.7/0.8 | core |
| 4 | polymer | Polymer | 1 | 4 | 100/100/170 | 0/0 | 2.8/3.2 | 0.8/0.9 | control, antiArmor |
| 5 | cryo | Cryo | 1 | 3 | 90/90/150 | 5/16 | 2/2.6 | 0.9/1.1 | control |
| 6 | nova | Artillery | 2 | 4 | 150/140/250 | 46/145 | 4.2/5 | 0.55/0.68 | aoe, antiArmor |
| 7 | rail | Piercer | 2 | 5 | 200/190/320 | 150/560 | 5/6.4 | 0.4/0.52 | antiArmor |
| 8 | mortar | Mortar | 2 | 6 | 170/160/280 | 40/120 | 7/8 | 0.33/0.4 | aoe, global |
| 9 | vulcan | Vulcan | 2 | 7 | 220/200/360 | 8/24 | 4/4.8 | 12/16 | core |
| 10 | drone | Drone | 2 | 8 | 240/220/380 | 10/20 | 1.2/1.2 | 6/8 | aoe, global |
| 11 | gunship | Gunship | 2 | 10 | 320/300/520 | 14/30 | 2.2/2.2 | 6/8 | global |
| 12 | incin | Incinerator | 3 | 7 | 130/120/210 | 2.5/8 | 2.2/2.8 | 5/5 | aoe |
| 13 | plasma | Furnace | 3 | 9 | 380/340/560 | 36/140 | 4.5/5.5 | 1/1 | antiArmor |
| 14 | optical | Optical | 3 | 6 | 140/130/230 | 8/18 | 3/3.5 | 4.5/5.5 | core, detect |
| 15 | tesla | Tesla | 3 | 7 | 190/180/320 | 30/70 | 2.8/3.2 | 0.9/1.1 | core |
| 16 | overclock | Overclock | 3 | 8 | 150/130/230 | 10/26 | 3/3 | 0.5/0.6 | support |
| 17 | extractor | Extractor | 4 | 5 | 120/100/160 | 0/0 | 0/0 | 0/0 | economy |
| 18 | radar | Radar HQ | 4 | 8 | 200/180/300 | 0/0 | 3/3.5 | 0/0 | support |
| 19 | mines | Minelayer | 4 | 9 | 130/120/210 | 60/170 | 2.2/2.2 | 0.4/0.63 | aoe |
| 20 | engineer | Engineer | 4 | 9 | 160/150/260 | 10/20 | 2.8/2.8 | 1.5/1.8 | core |
