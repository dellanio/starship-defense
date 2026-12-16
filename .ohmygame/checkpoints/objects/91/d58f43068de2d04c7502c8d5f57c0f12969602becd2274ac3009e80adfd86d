# Tower catalog: balance advisor notes (2026-12-06)

Scope: balance all 20 catalog towers in free play (as an option) and in the 10-phase campaign. This file is advice only.
Every number marked **[bot]** is a first guess, and the named survey has to tune it. Unmarked numbers are computed: the
model is `econ.ts` (Node 24, imports `src/sim/config.ts`), with path coverage measured on the real lane maps through
`laneMapFor`. The scripts sat in the session scratchpad. Their formulas are written out in B so they can be rebuilt as
`src/sim/economics.ts`.

Sources: docs/tower-catalog.md, the original catalog text (transcript line 20132), campanha-design, config/combat/stage,
siege/config, phase1-3, campaign-1b-ledger, scripts/bots.ts and siege-bot.ts.

---------------------------------------------------------------------------------------------------------------------
## 0. Decisions in one screen

| Topic | Advice |
|---|---|
| Rule 1 (wave budget) | Adopt, as 3 pure assertions plus 1 bot assertion (A1). The current "credits at N-2 >= counter cost" is too weak, because by then every credit is already spent. |
| Rule 2 (cost-benefit) | Adopt, but measure **per credit and per slot**. Absolute DPS already grows geometrically, about x2.0-2.2 per level (pulse 31->61->130, rail 60->130->291), so that part of "exponential" is already true. Per credit it must stay flat to mildly rising: +25-60% from L1 to L3 for the high tier. **I disagree with "diminishing returns"** in your review: the existing towers rise per credit (rail +37%; pulse vs armor x2.75), and diminishing returns would make L3 worse than buying fresh L1s. |
| Rule 3 (sawtooth) | Adopt for P4-P10 only, but measure it with a **pressure index PI = threat / (k*C_avail^1.55)**, not raw HP. In PI terms P3 and free play already dip (P3 w3 0.85, w5 0.90; free play w9 0.79, w11-12 0.73), so "P3 climbs without a breather" is only true in raw HP. A real breather needs PI <= 0.65 **and** a credit bonus. |
| Ricochet (arc) | Keep it as a **legacy 21st tower** in the free-play classic arsenal only: TOWER_ORDER and its numbers stay unchanged, because lane-regression pins them. Drop it from the campaign. The spec's P7 "Ricochet" slot goes to **Tesla #15**, which takes over arc's anti-shield role (x1.5 vs shields) and reuses arc's hop search. Do not merge it into the Disc: different geometry, and changing arc breaks free play. |
| New enemies | Only 2 are needed: **Burrower** (P6) and **Stalker**, camouflaged (P8). No common flying-route enemy: it skips the lane path and makes ground-only towers dead weight. The only true flier is the Reaper boss (P8, `air` flag while flying). The existing Warden stays the "Flyer". Skip "Plasma Bugs" and "Hopper Bugs". |
| Upgrades | Linear L1-L3, one catalog "Direção de Upgrades" per tower (the tables in C say which one). Branching triples the tuning surface: defer it or drop it. |
| No new active abilities | The strike stays the only active. Carpet bombing, Red Alert and the overdrive serum are cut (UI, bots, mobile). |
| Cryo | Unchanged. The catalog's freeze, "brittle +20-30%" and "ballistics ricochet off frozen targets" are rejected: free play pins cryo, and the ricochet penalty hurts P3, whose only gun is the Sentinel. |

---------------------------------------------------------------------------------------------------------------------
## A. The 3 rules as testable assertions

Notation: `C_avail(w)` = credits the player could have had at the start of wave w, which is starting credits plus every
reward and clear bonus of waves < w with all bugs killed (pure, from the stage data). For the free-play Commander that
is 260, 343, 471, 604, 834, 1033, 1265, 1540, 1910, 2189, 2589, 3010, 3364, 3843, 4663 (matches your numbers).
Threat of a wave `T(w) = Σ count*hpScale*stageHp*diffHp*waveHpScale(w) * (hp*(1+0.06*armor) + shield) * kindWeight`,
with kindWeight 1, except Stalker 1.3 and Burrower 1.2 **[bot]**. Note: your pool numbers leave out the difficulty
x1.2 and shields. Mine include them, so free-play w15 = 85,818 and not 55,834.

### A1 Rule 1, wave budget
Definitions per phase p and enemy kind k: `taste(k)` = the first wave of p where k appears. `mass(k)` = the first wave
where `T_k(w)/T(w) >= 0.25`. `Counter(k)` = towers with E_k/credit >= 0.9 x the best tower of the phase arsenal on
archetype k (table C2). For camo and burrow it is detectors or sources of detection (Optical, Radar L2, Mines).
1. **Counter in the arsenal:** for every phase p where k appears, `Counter(k) ∩ arsenal(p) ≠ ∅`.
2. **Taste before mass:** in k's debut phase, `mass(k) - taste(k) >= 1`, `mass(k) >= 3`, and the taste wave has
   `T_k/T <= 0.12`.
3. **Affordable:** `min cost_L1(Counter(k) ∩ arsenal) <= 0.35 * C_avail(mass(k) - 1)`. The 0.35 is calibrated on
   free play, where the Bulwark arrives at w5 and Artillery costs 150 <= 0.35*834 = 292 (passes). For the rule to
   pass, the Tesla (190) needs C_avail >= 543 before the Flyer mass wave, and the Optical (140) needs >= 400.
4. **Bot:** in the expert survey (20 seeds), the bot owns at least one counter tower by the end of `mass(k)-1` in
   >= 90% of runs. This needs the role-aware bot plan (F, item B0).

### A2 Rule 2, cost-benefit. Pure assertions on the economics module (lane archetypes at S=2.4, saturated)
| id | assertion | current values |
|---|---|---|
| R2a | every low-tier tower: L1 primary E/cr >= 0.40 | pulse .42, flak .57, disc .55 |
| R2b | low-tier ballistic: L1 E_armored/E_line <= 0.45 | pulse .31, flak .36, disc .39 |
| R2c | high tier (L1 cost >= 250): L1 max E/cr <= 0.30, or <= 0.46 for global towers after the 0.65 tax | plasma .27, gunship .23 |
| R2d | L3/L1 per-credit ratio on the primary archetype: low [0.85,1.30], mid [0.90,1.40], high >= 1.25 | flak 1.25, disc 1.24, vulcan 1.24, tesla .93, plasma 1.33, gunship 1.59 |
| R2e | high tier at L3: E_armored/E_line >= 0.80 | plasma 1.53, gunship .84 |
| R2f | plasma L3 per slot on boss >= 1.4 x the best mid-tier L3 per slot | 463 vs vulcan 276 / rail 260 -> 1.68 |
| R2g | no power creep: where the best existing value is >= 0.30, new E/cr <= 1.25 x the best existing (pulse, cryo, nova, rail), at every level, globals divided by 0.65. For camo and burrow: <= 0.55 absolute | passes (mines camo .50 and flak L3 .36 are inside the absolute cap) |
| R2h | niche: every new tower is >= 0.9 x the best existing on at least one archetype, or on one listed metric (per slot, coverage, control, support, detection) | see the C2 niche column |
| R2i | synergy cap: support + buffed set <= 1.5 x the best single tower per credit for the same credits | to compute for Overclock x 3 Flak L3 and Polymer L3 corrosion x Sentinels |
| R2j | bot: in the expert survey, the towers' share of total damage is not dominated (no single kind > 45% of damage in a phase whose arsenal has >= 6 kinds) **[bot]** | n/a |

### A3 Rule 3, sawtooth (P4-P10 only)
`PI(w) = T(w) / (k_mode * C_avail(w)^1.55)`. b = 1.55 is the log-log fit of P1 (1.51), P3 (1.54) and P2 (1.60).
k_lane = 0.175 (the pressure waves of P1/P3, Commander). k_siege = 0.087 (P2, flat). Measured PI: P1 = .53 .91 1.11
1.09 .89 1.02; P3 = .48 1.03 .85 1.24 .90 1.03; P2 is flat at about 1.0.
1. Opener: PI(1) in [0.40, 0.65].
2. Pressure: PI >= 0.95. Within a pair, the second P >= the first P.
3. **Breather:** `PI(B) <= 0.65` and `PI(B) <= 0.65 * mean(PI of the two waves before)`.
4. **Breather pays:** `income(B) >= income(B-1)`, where income = kill rewards + clear bonus + breather bonus. Implement
   it as `StageRules.bonus?: number[]` (a clear-bonus override per wave), `bonus_B = max(0, income(B-1) - kills(B) -
   clear(B))`. Siege can also make the breather 1-2 sides only.
5. The boss rides the final pressure wave: PI(F) in [1.0, 1.2], boss threat included. A wave after a breather has
   PI >= 1.0.
6. Extractor slack: on each breather `slack = (1 - PI(B)/PI(B-1)) * C_avail(B) >= 220` (the Extractor L1+L2 price) in
   phases that own the Extractor.
PI is checked on Commander. Stage hp multipliers for Cadet and Ace scale T uniformly, so the PI shape is preserved.

---------------------------------------------------------------------------------------------------------------------
## B. Economic model

### B1 Archetypes. The reference bug is free-play stats x hp scale S. Lane S = 2.4 (P3 w6 Commander ≈ 2.7, free-play w6 2.35)
| archetype | ref | hp (lane) | shield | armor | spacing σ (tiles) | pack | radius | rule |
|---|---|---|---|---|---|---|---|---|
| swarm | Hatchling | 52.8 | 0 | 0 | 0.32 (gap .22 x speed 1.45) | 30 | .16 | |
| line | Strider | 252 | 0 | 1 | 0.95 | 12 | .32 | |
| armored | Bulwark | 912 | 0 | 8 | 1.4 | 5 | .42 | |
| shielded | Warden | 360 | 384 | 0 | 1.35 | 8 | .34 | shield first, no armor |
| boss | Ram-like | 3000 | 0 | 6 | single | 1 | .8 | slow halved (pace()) |
| camo | Stalker (new) | 168 | 0 | 0 | 0.75 | 10 | .26 | non-detectors: single target 0, AoE 0.5 |
| burrow | Burrower (new) | 288 | 0 | 2 | 1.2 | 8 | .30 | non-detectors x0.4 (time surfaced), mines x1 |
Siege refs (w6 Commander: x1.6 x siegeHpScale 1.75 x swell^-0.65 0.51 x SIEGE_ENEMIES.hp): swarm 22, line 97, armored
353, shielded 118+126, Queen 13,824+900 armor 5; crowds are denser (σ swarm .25, line .6). In siege, overkill
penalizes big single hits: rail L3 swarm .08 vs lane .16.

### B2 Converting a mechanic into effective DPS `E` (saturated regime)
Base: `eff(d,A,p) = max(0.2d, d - A(1-p))` (combat.ts plus armorPierce p). `useful(x,hp) = hp/ceil(hp/x)` removes
overkill. Shielded: `E *= (S+H)/(S/m + H)` with m = the tower's multiplier against shields (arc 2, tesla 1.5).
- Single: `rate * useful(eff)`. Crit (deterministic cycle): `(1-c)*hit(d) + c*hit(d*M)`.
- AoE splash r (falloff 1-0.45 d/reach, mean 0.775): `rate*(hit(d) + min(pack-1, 2r/σ)*hit(.775d))`.
- Chain n targets, falloff f, hop reach 1.7: `rate*Σ_{i<k} hit(d f^i)`, with k = n if σ <= 1.7, else 1.
- Pierce line (rail): `rate*(1+min(pack-1, 1.0/σ))*hit(d, p=1)`.
- Disc: `rate*2 legs*min(cap, 1+1.2/σ)*hit(d)`.
- Cone (length L): targets `1+min(pack-1, 0.7L/σ)`; per target `ticks*hit(tick, p=.5) + burn` (burn is true damage).
- Flak: `hits = min(shards*g, inDisc*max(1, shards*radius/π))`, with inDisc = 1+2R/σ and **g = share of rays crossing
  the trench**: 0.3 straight, 0.45 bend (used in the tables), 0.6 U-bend, 0.75 siege crowd at a wall. `E = rate*hits*hit(d)`.
- DoT/coat (Polymer): coated bugs at steady state `= min(pack, rate*dur*(1+splash extra))`; `E = coated * dot`.
- Plasma ramp: integrate `base*min(M, 1+(M-1)t/ramp)` until hp, then add a 0.15 s retarget.
- Mortar: accuracy 0.8 vs moving packs (1.6 s flight), 1.0 vs armored/boss. Napalm: `min(1, rate*3s)*n*0.5*dps`.
- Vulcan: accuracy 0.9 in packs (0.8 on target + half the misses hit the next bug), 0.8 single; spin factor 0.85 (1.0 on a boss).
- Drone: `over*(gun + bombs/interval) + missiles` with over = 0.45-0.5 (share of the orbit spent above the trench).
- Gunship: uptime 0.9 x (cannons + missiles).
- Mines: sustained `hit(splash)/interval`, plus the burst stock `max*dmg` at wave start (360/800/1700 raw).
- Engineer: `carbine + min(max, life/interval) * mini`.
- **Global/mobile tax:** drone, gunship and mortar are compared against bands at x0.65, because they need no
  trench-side pad and always have targets.
- **Control (slow) equivalent:** `D_zone*(1/(1-s)-1)*overlap(0.6)*coverage`, with D_zone = 120 (two Sentinel L2).
  Cryo L1/L2/L3 = .43/.33/.27 per credit; Polymer L1/L2/L3 = .35/.27/.20 per credit (plus the DoT in the table).
- **Corrosion** (−3 armor, Polymer L3, Overclock cloud): on a Bulwark, pulse L1 8.4->16.8 DPS (x2.0), pulse L3 x1.13,
  vulcan L1 x1.43, flak L1 x2.5. This is how cheap towers get an armor answer.
- **Aura:** `gain*buffed DPS`. Break-even buffed DPS = 0.40*cost/gain: Overclock L1/L2/L3 = 240/295/408 (3 towers);
  Radar L1 range-only = 800, which means Radar earns its price through detection, not DPS **[bot]**. Overclock gain on
  pulse L2 = +27/+39/+52%, on flak shards +29/+44/+60%, on vulcan +30/+46/+63%, on nova +21/+28/+35%, on rail +20/+26/+31%.
- **Income:** payback = cum cost / income. Extractor L1/L2/L3 = 4.0/4.0/4.5 waves. Net when bought at w1 of an
  8-wave phase: +90/+165/+215. In a 6-wave phase L1 nets +30, which is marginal by design.

### B3 Coverage κ(R): path length within range, mean of the 15 best pads (free-play and P3 maps agree within 5%)
| R | 1.6 | 2.2 | 2.6 | 2.8 | 3.0 | 3.5 | 4.0 | 4.5 | 5.0 | 6.4 | 8.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tiles | 3.3 | 6.1 | 7.4 | 8.2 | 8.8 | 13.0 | 15.2 | 18.0 | 20.0 | 27.2 | 31.9 (of 33.3) |
| κ vs Sentinel | .45 | .83 | 1 | 1.1 | 1.2 | 1.8 | 2.1 | 2.4 | 2.7 | 3.7 | 4.3 |
Coverage grows superlinearly past R 3. Use `E*κ` as the **pass-through** metric for sparse waves and bosses. Flak
(κ .45) only pays where g >= 0.6 (U-bends), as the catalog says. Range 8 is effectively global on the lane board
(97% of the path), so the Mortar needs no true global range. Add κ per phase map to the economics module, computed from
`ranked()` in scripts/bots.ts.

### B4 Target bands (lane, saturated, E per cumulative credit)
| tier | L1 primary | L1 vs armored | L3/L1 | L3 per slot |
|---|---|---|---|---|
| low (<= 100) | 0.40-0.65 | <= 0.45 x line | 0.85-1.30 | — |
| mid (100-249) | single 0.30-0.52; AoE vs swarm up to 0.96 (nova L2) | free | 0.90-1.40 | — |
| high (>= 250) | 0.20-0.30 (global eq <= .46) | free | >= 1.25 | >= 1.4 x the best mid |
| support | break-even buffed DPS 240-410 | | | |
| economy | payback 4-4.5 waves | | | |
Best existing per credit (the R2g reference): swarm .96, line .60, armored .57, shielded .56, boss .37, camo .26, burrow .24.

---------------------------------------------------------------------------------------------------------------------
## C. Stats for the 20 towers (+ legacy Ricochet)

Cost columns are per level, cumulative cost in parentheses. #1, #5, #6 and #7 are the existing pulse/cryo/nova/rail
**unchanged**. All new values are **[bot]**-tunable first guesses, set inside the B4 bands.

| # | Tower (kind id) | Div | Tier | Cost L1/L2/L3 (cum) | Damage | Range | Rate (/s) | Mechanic parameters per level | Catalog upgrade path taken |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Sentinel HMG (pulse) | 1 | low | 70/80/140 (70/150/290) | 11/18/31 | 2.6/2.8/3.1 | 2.8/3.4/4.2 | homing bullet, 'first' | unchanged (no armor-pierce: free play is pinned) |
| 2 | Flak 360 (flak) | 1 | low | 80/80/140 (80/160/300) | 12/15/19 per shard | 1.6/1.7/1.8 | 1.2/1.3/1.4 bursts | shards 8/12/16, rays evenly spaced and rotated 22.5° per burst (deterministic), hitscan, first bug on each ray; fires only with a bug in range; L3 burn 5 dps 2 s (true); hits air | more shards + incendiary |
| 3 | Magnetic disc (disc) | 1 | low/med | 100/100/170 (100/200/370) | 14/24/40 | 3.0/3.2/3.4 | 0.7/0.75/0.8 | straight boomerang to max range and back (no ellipse, no CW/CCW toggle), 8 tiles/s, each bug once per leg, max hits per leg 3/4/6; L3 armorPierce 0.5 | superheated blades |
| 4 | Polymer / acid (polymer) | 1 | low/med | 100/100/170 (100/200/370) | 0 (DoT 0/6/14 dps true) | 2.8/3.0/3.2 | 0.8/0.85/0.9 | coats the most advanced uncoated bug; slow .45/.50/.55 for 4 s (bosses half, as pace()); splash coat 0/0.6/0.8; L3 corrode −3 armor while coated (not below 0, max with other sources, no stacking) | area foam + corrosive acid |
| 5 | Cryo emitter (cryo) | 1 | med | 90/90/150 (90/180/330) | 5/9/16 | 2.0/2.25/2.6 | 0.9/1.0/1.1 | slow .35/.45/.55 radial, 1.4 s | unchanged |
| 6 | Howitzer (nova) | 2 | med | 150/140/250 (150/290/540) | 46/82/145 | 4.2/4.6/5.0 | 0.55/0.6/0.68 | splash 1.1/1.25/1.5, flight 0.85 s | unchanged |
| 7 | Sniper railgun (rail) | 2 | med | 200/190/320 (200/390/710) | 150/290/560 | 5.0/5.6/6.4 | 0.4/0.45/0.52 | piercing slug, ignores armor, 'strong' | unchanged (no global hitscan, see F) |
| 8 | Mortar battery (mortar) | 2 | med | 170/160/280 (170/330/610) | 40/70/120 | 7/7.5/8 (min 1.5) | 0.33/0.36/0.40 | splash 1.6/1.8/2.0 (nova falloff); flight 1.6 s; aims at the reticle if set, else the densest cluster in range; L3 napalm pool r = 0.6*splash, 3 s, 10 dps true, ground only | napalm |
| 9 | Vulcan gatling (vulcan) | 2 | med/high | 220/200/360 (220/420/780) | 8/13/24 | 4.0/4.4/4.8 | 12/14/16 at full spin | auto-aim (no cursor lock); spin-up 2 s from 25%, spin-down after 1.5 s idle; hit chance 1.0 at <= 2 tiles, falling to 0.6 at max range, misses run on into the pack (50%); deterministic hit cycle; hitscan with rendered tracers; L3 armorPierce 0.6 | depleted uranium |
| 10 | Drone fighter-bomber (drone) | 2 | med/high | 240/220/380 (240/460/840) | gun 10/15/20 | orbit r 2.5 around the reticle (default: the strip); gun 1.2 | gun 6/7/8 | speed 2.5/2.8/3.0; bombs 45/70/100, splash 1.0/1.1/1.2, every 1.8/1.6/1.4 s when a bug is under it; L3 2 homing missiles x70 (pierce .5) every 2.5 s within 3; untargetable airframe; the strip is a structure | guided missiles |
| 11 | Gunship (gunship) | 2 | high | 320/300/520 (320/620/1140) | cannons 14/20/30 | 2.2 from the airframe | 6/7/8 | speed 2.4/2.6/2.8 (> Scout 1.75); modes: auto-chase (lead bug) or lock on the reticle; missiles —/2x50/2x90 every —/3/2.5 s, splash .6/.7; L3 cannons pierce .4; heliport is a structure | heavy rotaries + guided missiles |
| 12 | Incinerator (incin) | 3 | med | 130/120/210 (130/250/460) | ticks 2.5/5/8 x5/s | cone 50°, length 2.2/2.4/2.8 | continuous | ticks armorPierce .5; burn 5/9/14 dps true, 3 s, refresh without stacking; ground and hovering bugs (not the Reaper in flight) | superheated jet |
| 13 | Plasma lance (plasma) | 3 | very high | 380/340/560 (380/720/1280) | 36/64/140 dps true | 4.5/5.0/5.5 | continuous | ramp to x3/x3.5/x4.5 over 4 s on the same target, reset on retarget (0.15 s); 'strong' by default; drawn as a stream of white-hot slugs from a coil barrel, no glow beam | overheat (prism and orbital cut) |
| 14 | Optical turret (optical) | 3 | med | 140/130/230 (140/270/500) | 8/12/18 | 3.0/3.2/3.5 | 4.5/5/5.5 | crit x2.5/x3/x3 on every 5th / every 4th / 3 of every 10 hits (deterministic); **detects camo + burrowed**; L2+: a hit reveals the bug to every tower for 3 s | target marking |
| 15 | Tesla / EMP (tesla) | 3 | med/high | 190/180/320 (190/370/690) | 30/46/70 | 2.8/3.0/3.2 | 0.9/1.0/1.1 | instant chain over 5/7/10 targets (primary + hops), hop reach 1.7, x0.8 per hop; armorPierce .5; x1.5 vs shields; EMP on every 6th/5th/4th discharge: stun 0.5/0.7/1.0 s in r 1.5 (bosses immune); drawn as a fired dart + wire + sparks | more hops + stun overload |
| 16 | Overclock / chem (overclock) | 3 | med | 150/130/230 (150/280/510) | flask 10/16/24 | 2.0 aura / 3.0 throw | 0.5/0.55/0.6 | flask splash .8/.9/1.0 + acid cloud corrode −2/−3/−3 for 3 s; aura on up to 3 towers (highest DPS first): +20/25/30% rate and +1/+2/+3 damage per projectile/shard/tick (cryo and polymer: rate only; not on economy or support towers); permanent while in range | permanent buff (no active serum) |
| 17 | Ore extractor (extractor) | 4 | med | 120/100/160 (120/220/380) | — | — | — | +30/+55/+85 credits per wave cleared; max 2 per run; no compound bank, no "central" | production |
| 18 | Mine seeder (mines) | 4 | med | 130/120/210 (130/250/460) | 60/100/170 per mine | plants within 2.2 | 1/2.5, 1/2.0, 1/1.6 s | splash .7/.8/.9; max active 6/8/10; triggers on ground bugs including camo and burrowed (not the Reaper in flight, not Wardens with hover >= 0.45); L1-2 clear at wave end; L3 persists (still capped at 10) and ignores armor; siege: plants on high-traffic flow tiles | superheated + long-lasting |
| 19 | Radar HQ (radar) | 4 | med/high | 200/180/300 (200/380/680) | — | aura 3.0/3.2/3.5 | — | towers in the aura +15/+15/+20% range; **L2 thermal vision** (towers in the aura target camo and burrowed bugs in their own range); L3 +15% rate and armorPierce .25 for ballistic towers | thermal net (no discount, no Red Alert) |
| 20 | Combat engineer (engineer) | 4 | med | 160/150/260 (160/310/570) | carbine 10/14/20 | 2.8 | 1.5/1.6/1.8 | deploys a mini-turret every 8/7/5 s on a free tile within 2.5 that covers the path, only while a bug is within 4; lifetime 20 s; max alive 2/3/4; mini 8/11/15 dmg, 2.5/2.8/3.0/s, range 2.2; building on a mini's tile removes it | (one mini type; no EMP trap, no repair drone) |
| L | Ricochet (arc, legacy) | — | med | 120/120/210 (120/240/450) | 24/40/66 | 2.5/2.7/2.9 | 1.1/1.2/1.35 | chain 3/4/6, x2 vs shields | free-play classic only |

### C1 Effective DPS tables (model B2; left = E per cumulative credit, right = E per slot)
Lane (S = 2.4). The Polymer row is DoT only (its slow is in B2). The Overclock row is its own flask only (aura in B2).
```
tower L cum |  swarm   line armored shielded   boss   camo burrow ||  swarm   line  armor  shiel   boss   camo  burro
pulse     1   70 |   0.42   0.39   0.12   0.44   0.20   0.00   0.14 ||     30     27      8     31     14      0     10
pulse     2  150 |   0.40   0.38   0.22   0.41   0.27   0.00   0.15 ||     60     57     34     61     41      0     22
pulse     3  290 |   0.38   0.41   0.33   0.44   0.36   0.00   0.17 ||    111    118     96    128    105      0     48
flak      1   80 |   0.57   0.59   0.21   0.61   0.18   0.32   0.21 ||     46     47     17     49     15     26     17
flak      2  160 |   0.58   0.61   0.31   0.56   0.22   0.31   0.18 ||     93     98     49     89     36     49     29
flak      3  300 |   0.71   0.68   0.43   0.62   0.26   0.36   0.22 ||    213    205    129    187     79    109     66
disc      1  100 |   0.55   0.40   0.16   0.37   0.11   0.25   0.13 ||     55     40     16     37     11     25     13
disc      2  200 |   0.53   0.43   0.24   0.37   0.13   0.26   0.13 ||    106     85     48     73     27     52     27
disc      3  370 |   0.68   0.42   0.33   0.38   0.16   0.23   0.15 ||    253    155    120    140     59     84     54
polymer   1  100 |   0.00   0.00   0.00   0.00   0.00   0.00   0.00 ||      0      0      0      0      0      0      0
polymer   2  200 |   0.40   0.20   0.15   0.17   0.03   0.11   0.07 ||     80     40     30     34      6     23     14
polymer   3  370 |   0.66   0.31   0.19   0.26   0.04   0.18   0.11 ||    246    116     70     97     14     67     41
cryo      1   90 |   0.65   0.21   0.04   0.20   0.01   0.16   0.05 ||     58     19      3     18      1     14      5
cryo      2  180 |   0.74   0.25   0.04   0.22   0.02   0.17   0.07 ||    133     45      8     39      3     31     13
cryo      3  330 |   0.76   0.32   0.13   0.26   0.03   0.20   0.10 ||    250    106     41     84     11     67     32
nova      1  150 |   0.76   0.42   0.30   0.37   0.15   0.26   0.15 ||    114     63     45     56     22     39     22
nova      2  290 |   0.96   0.40   0.34   0.40   0.16   0.25   0.16 ||    279    117    100    115     45     73     46
nova      3  540 |   0.69   0.49   0.44   0.45   0.17   0.26   0.17 ||    373    266    236    241     93    143     91
rail      1  200 |   0.44   0.52   0.45   0.47   0.30   0.00   0.21 ||     87    103     89     93     60      0     42
rail      2  390 |   0.25   0.60   0.45   0.45   0.31   0.00   0.24 ||     98    233    176    175    123      0     95
rail      3  710 |   0.16   0.38   0.57   0.56   0.37   0.00   0.15 ||    113    269    406    400    260      0    110
mortar    1  170 |   0.45   0.20   0.16   0.17   0.07   0.12   0.07 ||     77     34     28     30     11     20     12
mortar    2  330 |   0.56   0.22   0.19   0.18   0.07   0.11   0.07 ||    186     73     64     59     23     37     23
mortar    3  610 |   0.48   0.27   0.25   0.24   0.08   0.17   0.08 ||    296    166    155    145     49    101     52
vulcan    1  220 |   0.31   0.29   0.07   0.33   0.09   0.00   0.10 ||     69     64     15     73     19      0     22
vulcan    2  420 |   0.27   0.31   0.13   0.33   0.19   0.00   0.11 ||    113    129     53    138     78      0     46
vulcan    3  780 |   0.28   0.36   0.33   0.38   0.35   0.00   0.14 ||    215    280    254    294    276      0    108
drone     1  240 |   0.30   0.21   0.10   0.21   0.09   0.12   0.08 ||     72     51     24     51     21     30     18
drone     2  460 |   0.38   0.23   0.14   0.22   0.11   0.11   0.08 ||    176    105     66    100     51     53     36
drone     3  840 |   0.32   0.24   0.20   0.25   0.16   0.12   0.09 ||    269    204    167    208    137    104     80
gunship   1  320 |   0.22   0.21   0.10   0.23   0.14   0.00   0.08 ||     71     68     32     75     43      0     26
gunship   2  620 |   0.30   0.27   0.19   0.28   0.18   0.00   0.11 ||    186    166    116    174    114      0     66
gunship   3 1140 |   0.35   0.29   0.24   0.29   0.22   0.00   0.11 ||    394    329    276    329    249      0    123
incin     1  130 |   0.76   0.30   0.12   0.29   0.06   0.20   0.09 ||     99     39     16     37      8     26     11
incin     2  250 |   0.82   0.35   0.12   0.31   0.08   0.22   0.11 ||    206     87     31     76     19     55     28
incin     3  460 |   0.80   0.34   0.18   0.29   0.08   0.21   0.11 ||    368    156     82    132     39     98     51
plasma    1  380 |   0.11   0.17   0.24   0.23   0.27   0.00   0.07 ||     41     66     92     89    102      0     28
plasma    2  720 |   0.09   0.14   0.22   0.21   0.28   0.00   0.06 ||     63    103    161    152    200      0     43
plasma    3 1280 |   0.08   0.15   0.23   0.22   0.36   0.00   0.06 ||    108    188    300    278    463      0     78
optical   1  140 |   0.31   0.30   0.12   0.33   0.14   0.33   0.27 ||     43     41     17     47     20     46     38
optical   2  270 |   0.27   0.30   0.18   0.33   0.22   0.32   0.29 ||     73     80     50     90     60     87     77
optical   3  500 |   0.31   0.30   0.23   0.31   0.25   0.27   0.28 ||    155    148    113    156    125    134    141
tesla     1  190 |   0.40   0.45   0.38   0.57   0.13   0.23   0.18 ||     77     86     72    109     24     44     34
tesla     2  370 |   0.37   0.47   0.36   0.58   0.12   0.23   0.18 ||    138    172    133    216     43     85     65
tesla     3  690 |   0.40   0.46   0.34   0.53   0.11   0.23   0.16 ||    278    315    233    367     73    158    112
overclock 1  150 |   0.16   0.07   0.01   0.06   0.01   0.04   0.02 ||     23     10      2     10      2      7      3
overclock 2  280 |   0.14   0.07   0.03   0.06   0.02   0.04   0.02 ||     40     20      8     18      6     12      6
overclock 3  510 |   0.15   0.07   0.04   0.06   0.02   0.04   0.02 ||     77     35     19     31     11     21     11
mines     1  130 |   0.52   0.35   0.27   0.33   0.16   0.41   0.32 ||     67     45     35     43     21     54     42
mines     2  250 |   0.63   0.38   0.33   0.37   0.19   0.41   0.38 ||    158     95     83     92     47    102     96
mines     3  460 |   0.48   0.50   0.43   0.42   0.23   0.50   0.39 ||    219    228    200    193    104    231    180
engineer  1  160 |   0.32   0.30   0.07   0.34   0.10   0.00   0.11 ||     51     49     11     55     16      0     17
engineer  2  310 |   0.34   0.32   0.11   0.35   0.17   0.00   0.12 ||    106     98     34    110     53      0     36
engineer  3  570 |   0.33   0.35   0.18   0.38   0.23   0.00   0.13 ||    190    200    105    216    133      0     73
arc       1  120 |   0.44   0.49   0.30   0.70   0.16   0.00   0.18 ||     53     58     36     84     20      0     22
arc       2  240 |   0.44   0.52   0.41   0.76   0.17   0.00   0.21 ||    106    124     98    184     40      0     50
arc       3  450 |   0.50   0.65   0.51   0.92   0.18   0.00   0.25 ||    226    295    231    413     81      0    113

```
Siege (wave 6, Commander):
```
tower L cum |  swarm   line armored shielded   boss   camo burrow ||  swarm   line  armor  shiel   boss   camo  burro
pulse     1   70 |   0.44   0.39   0.12   0.43   0.26   0.00   0.14 ||     31     27      8     30     18      0     10
pulse     2  150 |   0.25   0.37   0.22   0.39   0.31   0.00   0.14 ||     37     55     33     59     46      0     22
pulse     3  290 |   0.32   0.35   0.32   0.44   0.38   0.00   0.16 ||     92    102     93    127    112      0     47
flak      1   80 |   0.59   0.58   0.21   0.64   0.21   0.29   0.20 ||     48     47     17     51     17     23     16
flak      2  160 |   0.48   0.61   0.30   0.65   0.24   0.29   0.22 ||     77     98     49    104     39     46     35
flak      3  300 |   0.49   0.66   0.44   0.68   0.28   0.33   0.25 ||    147    199    131    205     83    100     75
disc      1  100 |   0.46   0.51   0.18   0.44   0.13   0.27   0.16 ||     46     51     18     44     13     27     16
disc      2  200 |   0.66   0.49   0.28   0.46   0.15   0.31   0.15 ||    132     97     55     91     29     62     31
disc      3  370 |   0.57   0.52   0.40   0.48   0.16   0.30   0.19 ||    211    191    147    176     60    109     71
polymer   1  100 |   0.00   0.00   0.00   0.00   0.00   0.00   0.00 ||      0      0      0      0      0      0      0
polymer   2  200 |   0.48   0.26   0.20   0.21   0.03   0.15   0.09 ||     96     52     39     41      6     29     18
polymer   3  370 |   0.81   0.42   0.31   0.32   0.04   0.24   0.14 ||    300    155    113    120     14     88     51
cryo      1   90 |   0.75   0.30   0.05   0.27   0.01   0.22   0.07 ||     67     27      4     24      1     20      6
cryo      2  180 |   0.77   0.35   0.05   0.29   0.02   0.23   0.10 ||    139     64     10     52      4     41     18
cryo      3  330 |   0.80   0.45   0.16   0.35   0.04   0.25   0.14 ||    264    148     53    114     13     81     46
nova      1  150 |   0.79   0.56   0.35   0.45   0.15   0.32   0.17 ||    119     83     52     67     23     48     25
nova      2  290 |   0.50   0.52   0.41   0.49   0.16   0.24   0.19 ||    145    151    118    143     46     68     55
nova      3  540 |   0.36   0.74   0.48   0.49   0.18   0.29   0.16 ||    194    398    260    266     95    155     87
rail      1  200 |   0.22   0.52   0.47   0.56   0.30   0.00   0.20 ||     44    104     94    112     60      0     40
rail      2  390 |   0.13   0.30   0.41   0.39   0.32   0.00   0.12 ||     49    117    159    153    125      0     45
rail      3  710 |   0.08   0.19   0.52   0.25   0.41   0.00   0.07 ||     57    135    367    176    288      0     52
mortar    1  170 |   0.47   0.25   0.19   0.23   0.07   0.13   0.09 ||     80     43     33     39     12     23     16
mortar    2  330 |   0.30   0.30   0.24   0.22   0.07   0.13   0.08 ||     98     98     78     71     23     43     26
mortar    3  610 |   0.34   0.28   0.28   0.28   0.08   0.19   0.10 ||    205    173    173    169     51    116     62
vulcan    1  220 |   0.31   0.29   0.07   0.33   0.14   0.00   0.10 ||     67     64     15     73     32      0     22
vulcan    2  420 |   0.28   0.28   0.13   0.32   0.23   0.00   0.10 ||    118    116     53    133     95      0     43
vulcan    3  780 |   0.35   0.31   0.33   0.37   0.36   0.00   0.14 ||    269    239    254    291    284      0    109
drone     1  240 |   0.29   0.25   0.11   0.23   0.10   0.14   0.08 ||     69     59     27     55     25     33     19
drone     2  460 |   0.23   0.26   0.16   0.23   0.12   0.12   0.08 ||    106    120     73    107     57     55     37
drone     3  840 |   0.17   0.24   0.20   0.26   0.17   0.15   0.09 ||    143    204    171    216    145    123     73
gunship   1  320 |   0.19   0.21   0.10   0.23   0.16   0.00   0.08 ||     59     66     32     73     51      0     24
gunship   2  620 |   0.24   0.28   0.19   0.29   0.20   0.00   0.10 ||    146    171    119    178    125      0     59
gunship   3 1140 |   0.23   0.26   0.26   0.30   0.23   0.00   0.11 ||    263    292    291    337    258      0    124
incin     1  130 |   0.95   0.41   0.15   0.36   0.06   0.27   0.11 ||    123     53     19     47      8     36     15
incin     2  250 |   0.96   0.47   0.15   0.39   0.09   0.30   0.14 ||    239    118     38     97     22     74     36
incin     3  460 |   0.97   0.48   0.22   0.37   0.09   0.27   0.15 ||    448    220    100    170     43    123     67
plasma    1  380 |   0.08   0.13   0.20   0.17   0.28   0.00   0.05 ||     32     48     74     65    105      0     20
plasma    2  720 |   0.06   0.11   0.16   0.14   0.29   0.00   0.04 ||     47     76    116    101    212      0     32
plasma    3 1280 |   0.06   0.11   0.17   0.15   0.42   0.00   0.04 ||     73    135    211    186    539      0     57
optical   1  140 |   0.26   0.28   0.12   0.33   0.18   0.29   0.25 ||     36     40     16     46     26     41     35
optical   2  270 |   0.25   0.30   0.18   0.32   0.25   0.30   0.26 ||     69     81     49     85     67     81     70
optical   3  500 |   0.16   0.29   0.22   0.28   0.27   0.23   0.25 ||     79    143    110    142    134    116    123
tesla     1  190 |   0.36   0.40   0.37   0.56   0.14   0.20   0.17 ||     69     76     71    107     26     38     33
tesla     2  370 |   0.33   0.40   0.40   0.54   0.12   0.20   0.17 ||    121    150    149    199     46     74     62
tesla     3  690 |   0.27   0.41   0.41   0.54   0.11   0.20   0.16 ||    189    282    283    371     78    140    108
overclock 1  150 |   0.18   0.09   0.01   0.08   0.02   0.05   0.03 ||     27     13      2     12      3      8      4
overclock 2  280 |   0.18   0.09   0.03   0.08   0.02   0.05   0.03 ||     50     26      9     22      6     14      8
overclock 3  510 |   0.13   0.09   0.04   0.07   0.02   0.05   0.03 ||     66     44     22     38     12     26     14
mines     1  130 |   0.45   0.38   0.31   0.39   0.17   0.38   0.37 ||     58     50     40     50     22     49     48
mines     2  250 |   0.33   0.45   0.36   0.39   0.19   0.55   0.33 ||     81    114     91     97     47    136     84
mines     3  460 |   0.25   0.53   0.45   0.53   0.23   0.41   0.49 ||    113    244    206    243    105    187    226
engineer  1  160 |   0.30   0.30   0.07   0.34   0.15   0.00   0.10 ||     48     48     11     55     24      0     16
engineer  2  310 |   0.34   0.31   0.11   0.35   0.21   0.00   0.11 ||    106     97     33    109     66      0     35
engineer  3  570 |   0.27   0.34   0.18   0.38   0.27   0.00   0.12 ||    152    196    104    214    154      0     71
arc       1  120 |   0.40   0.44   0.30   0.68   0.19   0.00   0.17 ||     48     53     36     81     23      0     21
arc       2  240 |   0.38   0.46   0.39   0.75   0.19   0.00   0.21 ||     92    111     94    179     46      0     50
arc       3  450 |   0.36   0.57   0.51   0.87   0.20   0.00   0.24 ||    163    257    231    391     89      0    106
```
Worked checks:
- Flak L1 vs swarm: inDisc = 1+3.2/.32 = 11; hits = min(8*.45, 11) = 3.6; useful(12, 52.8) = 52.8/5 = 10.56; E = 1.2*3.6*10.56 = 45.6; /80 = .57.
- Rail L1 vs line: targets 1+1/.95 = 2.05; useful(150, 252) = 126; E = .4*2.05*126 = 103; /200 = .52.
- Tesla L1 vs shielded: Σ 30*.8^i over 5 = 100.8 raw; shield factor (384+360)/(384/1.5+360) = 1.21; E ≈ .9*100.8*1.21 = 110; /190 = .57.
- Plasma L3 vs boss 3000 hp: ramp 1->4.5 over 4 s at 140 → 6.5 s to kill → 463 E; /1280 = .36.

### C2 Niche per tower (the R2h evidence)
flak: swarm/line in bends and siege crowds (.57-.71) | disc: long straights, κ 1.2, swarm .55-.68 | polymer: slow + corrosion
(the armor answer for cheap guns) | mortar: global swarm (.45-.56 -> .69-.86 after the tax), reticle on bosses | vulcan:
per slot vs line/armored/boss at L3 (280/254/276) and κ 2.1-2.4 | drone: needs no trench-side pad, bombs reach camo |
gunship: boss/pass-through (κ 4.3, chases) | incin: siege swarm .95 | plasma: boss .36 and 463 per slot | optical:
detection (camo .33, burrow .27-.29) | tesla: shielded .57 | overclock: +27-63% on 3 towers | extractor: income |
mines: camo/burrow/leak insurance | radar: detection for all + range | engineer: firepower from one pad (minis
on extra tiles). Vulcan, Drone and Engineer have no archetype niche per credit, by design. **Watch them in the
damage-share survey (R2j). They are the most likely traps.**

---------------------------------------------------------------------------------------------------------------------
## D. Unlock schedule and enemies (cumulative; P1-P3 fixed)

| Phase | Mode | Arsenal added | Cumulative count | Why there |
|---|---|---|---|---|
| P1 | T | pulse | 1 | done |
| P2 | C | — | 1 | done |
| P3 | T | cryo | 2 | done (Ram) |
| P4 | C | **nova (Howitzer), flak, polymer** | 5 | Bulwark debut needs nova (spec); flak suits siege crowds; polymer is a second, cheap armor answer via corrosion |
| P5 | T | **rail (Sniper), disc, extractor** | 8 | spec has the Piercer at P5; a long trail suits the disc; 8 waves with breathers is the first place the extractor pays |
| P6 | C | **optical, mortar** (+ soldiers) | 10 | Burrower debut needs the optical; mortar on the gates; only 2 towers because soldiers are new too |
| P7 | T | **tesla (replaces Ricochet), vulcan, incinerator** | 13 | Flyer (Warden) debut needs Tesla x1.5 vs shields; two trails merging = long straights for the vulcan, a choke at the merge for the incinerator |
| P8 | C | **drone, radar, overclock** | 16 | Stalker debut: Radar L2 is the second detector; Reaper boss |
| P9 | T | **plasma, engineer, mines** | 19 | "few positions": plasma (per slot), engineer (minis off-pad), mines (no trench-side DPS pad needed, last line before the base) |
| P10 | C | **gunship** | 20 | 4 sides plus the Queen: a mobile chaser |
Division check: Div 1 complete at P5, Div 3 at P9, Div 2 and Div 4 at P10. At most 3 additions per phase. The UI needs
division tabs from P6 (10+ cards).

### D1 New enemies (minimal set)
| kind | lane stats | siege (SIEGE_ENEMIES) | rule | debut: taste / mass | counters |
|---|---|---|---|---|---|
| **Burrower** | hp 120, armor 2, shield 0, speed 1.1 surfaced / 1.5 underground, reward 12, leak 1, radius .30, hover .1 | hp .65, structure 3, base .5, reward 6 | cycle 2.0 s surfaced / 2.5 s underground (44% visible); underground only detectors and mines can hit it, no slow; **in siege it must surface to cross any wall** (it chews like the others) | P6 w3 (<= 10% T) / P6 w5 (>= 25%) | Optical (P6), Mines (P9), Radar L2 (P8); everyone else x0.4 |
| **Stalker** (camo) | hp 70, armor 0, speed 1.5, reward 9, leak 2, radius .26, hover .3 | hp .6, structure 2, base .4, reward 5 | invisible to non-detecting single-target towers unless revealed (Optical L2 hit, Radar L2 aura, strike, Mortar napalm): 3 s; AoE, flame, flak, chain hops and mines hit it incidentally | P8 w2 (<= 10%) / P8 w5 (>= 25%) | Optical (P6), Radar L2 (P8), Mines (P9) |
| Reaper flag `air` | boss only | — | while flying, only air-capable towers hit it (pulse, flak, rail, vulcan, optical, tesla, drone, gunship, plasma, arc); landed, everything does | P8 F | see the bosses |
No other new kind. Rule-1 check: Bulwark P4 (taste w3, mass w5; nova 150 <= .35*C_avail(4) ≈ .35*900); Flyer P7
(taste w3, mass w5; Tesla 190 needs C_avail(4) >= 543, and lanes reach about 640 by w4); Burrower P6 (Optical 140 <=
.35*C_avail(4) in siege, about 900); Stalker P8 (counter owned since P6).

### D2 What each boss expects
- **Ram P3:** pulse + cryo + strike (done).
- **Matriarch P5:** eggs are hit by AoE automatically (nova, flak, disc pierce, strike), and marked eggs by any tower;
  the body by rail (ignores armor) + nova, with polymer slowing it at half effect. Proposed body: armor 4, health
  scaled like the Ram (hpScale about 0.45 of a wave-8 bug) **[bot]**.
- **Reaper P8:** in flight only the air-capable towers; the 2 s mark warning lets the player **move the Mortar reticle
  onto the marked tower** (1.6 s flight < 2 s warning) and burst it while landed: rail, vulcan, mortar, tesla. Summoned
  Flyers are Tesla's job.
- **Queen P10:** armor 5, shield 900: plasma (ramp, true damage), rail, gunship (chases), tesla (shield), strike; broods
  go to flak, incinerator, mines, tesla. Keep the free-play Queen unchanged.

---------------------------------------------------------------------------------------------------------------------
## E. Sawtooth for P4-P10

Notation: O = opener, P = pressure, B = breather, F = final pressure (carries the boss). The PI targets (A3) are fixed.
Absolute threat follows from PI*k*C_avail^1.55, so it grows with income automatically.

| Phase | Waves | Pattern | PI target per wave | Boss | Start credits cadet/commander/ace **[bot]** | Notes |
|---|---|---|---|---|---|---|
| P4 C | 7 | O P P B P P F | .55 1.0 1.05 .6 1.0 1.1 1.1 | — | 560/480/440 | new burrow marked at the start of w4 (the breather) and open at w5; Bulwark taste w3 / mass w5 |
| P5 T | 8 | O P P B P P B F | .5 1.0 1.05 .6 1.0 1.1 .6 1.15 | Matriarch w8 | 380/320/300 | first extractor phase: slack on w4 and w7 must be >= 220 |
| P6 C | 7 | O P P B P P F | .55 1.0 1.05 .6 1.0 1.1 1.1 | — | 600/520/480 | Burrower taste w3 / mass w5; soldiers 90 each |
| P7 T | 8 | O P P B P P B F | .5 1.0 1.05 .6 1.0 1.1 .6 1.15 | — | 450/380/350 | breathers use one trail only; F uses both; Flyer taste w3 / mass w5 |
| P8 C | 8 | O P P B P P B F | .55 1.0 1.05 .6 1.0 1.1 .6 1.15 | Reaper w8 (alone after its escort, like the Ram) | 700/600/560 | Stalker taste w2 / mass w5; breathers 1-2 sides |
| P9 T | 6 | O P P B P F | .5 1.0 1.05 .6 1.05 1.15 | — | 560/480/440 | high start so a plasma (380) is an opening choice |
| P10 C | 8 | O P P B P P B F | .55 1.0 1.05 .6 1.0 1.1 .6 1.15 | Queen w8 | 800/700/650 | Queen burrows marked during the w7 break (spec), which is the breather |
- Breather credits: the bonus formula in A3.4 (lane B ≈ +90-180, siege ≈ +150-260 at these sizes). Optionally let
  `StageRules.breaks?: number[]` give +8 s (lane) / +10 s (siege) after a breather.
- **The Extractor pays off only with breathers.** In a pure ramp (PI ≈ 1 every wave) an expert spends every credit, so
  120 credits taken out of DPS at w2 (about 25% of C_avail) costs leaks for 4 waves, the payback time. With PI(B) <= 0.65,
  slack = 0.35*C_avail(B), about 300-500 credits mid-phase, covers L1+L2 (220) with no DPS loss. Test it as A3.6 plus a
  bot survey: profile `greedyBreather` (buys/upgrades the extractor only on breathers) vs `greedyAlways` (at the first
  chance). Targets on Commander: greedyBreather win rate >= expert −5 pp and ends with >= +15% total credits earned;
  greedyAlways <= expert −15 pp. If greedyAlways is not punished, the pressure waves are too soft; if greedyBreather is
  punished, the breathers are too hard or the payback is too long.
- Tuning order per phase (as in campaign-1b): fix the shape with PI, then scale a single stage hp per difficulty until the
  ledger targets hold (idle never wins; Commander expert >= 90 / casual 30-80; Cadet casual >= 90; Ace expert 60-95 /
  casual <= 20). Never retune P1-P3.

---------------------------------------------------------------------------------------------------------------------
## F. Implementation risk and order

### F1 Shared foundations (before any tower)
| id | item | size | note |
|---|---|---|---|
| B0 | Role-aware bots: plan built from the arsenal by role tags (core, aoe, antiArmor, control, support, economy, detect, global); placement heuristics per mechanic class (coverage rank already exists; bend-interior rank for flak; straight-alignment for disc/vulcan; "behind the top-DPS cluster" for auras; "anywhere" for strips and heliports; reticle = argmax of path length inside the splash) | L | without it, no rule-1/2/3 survey runs |
| B1 | Status system on Enemy: stun, burn, coat (slow+dot+corrode), reveal, burrowed, camo; slow already exists | M | |
| B2 | Target filters: detect / air / ground-only | S | |
| B3 | Aura pass in `stats()`: **only when an aura tower exists**, so free play keeps byte-identical float operations | M | lane-regression risk |
| B4 | Ground-effect entities: mines, napalm, acid clouds | M | |
| B5 | Aircraft entities: position, mode, orbit/chase, shadow, untargetable | L | drone + gunship |
| B6 | Shared reticle control (desktop click, mobile tap-hold, bot API): Mortar, Drone, Gunship lock | M | one control for 3 towers |
| B7 | HUD: arsenal-driven cards, 4 division tabs, hotkeys 1-5 within a tab, 20 cards on a phone | L | today the HUD maps TOWER_ORDER |
| B8 | One catalog record per tower (sim stats + render/audio hints + role tags), replacing the scattered Record<TowerKind> maps (muzzleHeight, muzzleReach, icons, models, audio) | M | TS exhaustiveness forces ~10 files |
| B9 | Separate RNG stream for catalog mechanics, or deterministic cycles (crit every k-th hit, vulcan spread pattern, flak rotation) | S | keeps the free-play RNG sequence untouched |

### F2 The 15 new towers
| # | tower | sim | siege | controls | UI/render | bot | overall | simplification |
|---|---|---|---|---|---|---|---|---|
| 2 | Flak | M hitscan rays | S (strong) | — | S | M bend rank | **M** | rays rotate deterministically |
| 3 | Disc | M out/back projectile | S | — | S | M | **M** | straight boomerang, no ellipse/CW-CCW toggle |
| 4 | Polymer | M (B1) | S | — | S | S | **M** | |
| 8 | Mortar | M | S | B6 | M (shell arc) | M | **L** | auto densest + optional reticle; range 8 instead of "global" |
| 9 | Vulcan | S | S | — | M (tracer stream, perf) | S | **M** | auto-aim, no cursor lock; hitscan |
| 10 | Drone | L (B5) | M | B6 | L (airframe, strip) | M | **XL** | circular orbit only (no figure-8/patrol) |
| 11 | Gunship | L (B5) | M | B6 + mode toggle | L | M | **XL** | auto-chase + lock; no follow-cursor, no thrust pulse, no tower transport |
| 12 | Incinerator | M cone + burn | S | — | M (physical flame) | S | **M** | no napalm wall at L3 |
| 13 | Plasma | M beam + ramp state | S | — | M (no neon: white-hot slug stream) | S | **M** | single beam; no prism, no orbital |
| 14 | Optical | S | S | — | S | S | **S** (+ enemy work) | deterministic crit |
| 15 | Tesla | M (arc hop search, instant) | S | — | M (dart + wire + sparks, not blue) | S | **M** | EMP = stun only (no plasma bugs) |
| 16 | Overclock | M (B3) | S | — | M (aura ring, ammo arm) | M | **M** | permanent aura, no serum |
| 17 | Extractor | S (waveClear hook) | S | — | S (income label) | M (greed rules) | **S** | flat income, max 2 |
| 18 | Mines | M (B4) | L (traffic tiles) | — | M | S | **M/L** | capped stock |
| 19 | Radar | M (aura + detection grant) | S | — | S (radius) | M | **M** | no discount, no active |
| 20 | Engineer | L (temporary towers on tiles, pad conflict, clearance) | M | — | M | M | **L** | one mini type |
| — | Burrower / Stalker | M each | M (Burrower must surface at walls) | — | M (submerge; camo = desaturated dither, no shimmer glow) | — | **M+M** | |

### F3 Order. Ship by campaign need, aligned with the spec's delivery parts, so the game stays shippable after each step
0. Part A: B8 catalog record, economics module (B2 formulas + κ + PI), rule tests on the existing 5 (baseline
   snapshot), B0 bots, B9 RNG isolation, and a free-play guard test (FREE_* arsenals unchanged, lane-regression green).
1. **P4-P5 kit:** flak, polymer, disc, extractor (+ B1 statuses, B7 tabs early). Then tune P4/P5 and the Matriarch.
2. **P6-P8 kit:** optical + Burrower, mortar + B6 reticle, tesla, vulcan, incinerator, drone (B5), radar, overclock
   (B3) + Stalker. Then tune P6-P8 and the Reaper.
3. **P9-P10 kit:** plasma, engineer, mines (B4), gunship. Then tune P9/P10 and the Queen.
4. Optional free-play "Catalog" arsenal: its own stage (20 towers, no arc), waves with Stalker/Burrower in w9-15, its own
   baseline fixture and difficulty targets. The 15-wave free play makes the extractor strong: keep the cap of 2.
The XL items (drone, gunship) land in steps 2-3: if scope must shrink, cut from the end (gunship modes, drone patterns,
engineer). Division order (1->4) would build the gunship before the polymer is needed, so do not use it.

### F4 Contradictions (catalog vs itself or vs the game)
1. Sniper "global, hitscan, instant turn, ignores light/medium armor" vs rail (5-6.4 range, travelling piercing slug,
   turn 6 rad/s, ignores **all** armor). Keep rail; free play pins it.
2. "Global range" (sniper, mortar, drone, gunship) on an 18x11 lane: range 8 already covers 97% of the path; in siege
   (25x19) the burrows are 12 tiles from the base. Use long ranges + aircraft, not literal global.
3. Cryo freeze 1.5-2 s, brittle, ballistic ricochet vs the pinned cryo (slow only). Rejected (see 0).
4. Howitzer "micro-stun / armor-break" vs nova (no stun, armor applies; per-hit 46 vs armor 8 already keeps 83%).
   Legend "explosive ignores armor": new explosives follow combat.ts (armor applies; big hits beat flat armor).
5. Tesla "jumps regardless of position on the route" contradicts any hop limit; without a reach of 1.7 it is trivial.
6. Mines "disappear at wave end" vs L3 "accumulate a giant pile": cap at 10.
7. Extractor "compound interest" and Engineer "EMP trap generates credits": economy snowball, and campaign credits do not
   carry over between phases. Cut both.
8. Radar "ignore armor immunities": the game has no immunities; reinterpreted as armorPierce .25.
9. Vulcan/Gunship "follow the cursor": breaks touch play and bots. Gunship "tower transport": a new interaction class. Cut.
10. Energy weapons vs art rules (physical projectiles, nothing neon): plasma = incandescent slug stream, tesla = fired dart
    + wire + white/yellow sparks, overclock = canisters and an ammo arm. Gameplay is unchanged, but **plasma becomes
    "hitscan continuous" in the sim while it looks like projectiles: keep hits instant so the ramp is exact**.
11. "Flyers / Hopper bugs": the game's Flyer is the Warden, a shielded walker that hovers. Air-route enemies break lane
    design. Only the Reaper flies.
12. The campaign spec lists "new common towers or bugs" as out of scope: amend the spec before Part B.

---------------------------------------------------------------------------------------------------------------------
## G. Changes to your program structure
- **Part A:** add (a) κ coverage from real maps and the PI function to the economics module; (b) B0 role-aware bots
  **inside Part A**, because the rule tests need them; (c) B9 RNG isolation + B3 "aura code path off when no aura" as
  explicit guards; (d) the single catalog record (B8) before any tower, or every tower touches 10 files.
- **Part B by division -> by campaign kit** (F3). Each kit ends with its phases tuned (fold Part C into the kits; the
  spec's parts 2-4 already split it this way).
- **Part C:** keep only the cross-phase pass (the journey end to end, Ace/Cadet surveys, the R2j damage-share survey).
- **Part D:** do not use placeholders. The 20 Meshy GLBs and the Freesound bank already exist (be1ddae, b1accf7), so wire
  them per kit; a tower is only playable by the user with card + model + sound. Part E shrinks to polish/retopo.
- Add the **HUD division tabs** to the first kit (P6 already shows 10 cards; P10 shows 20).
- Keep upgrades linear; put "branching upgrades" on a later wish list, not in this program.
- Surveys to add to tests/campaign-balance: per-phase ledger targets; extractor greedBreather/greedAlways (E); R2j
  damage share; rule-1 counter ownership. Pure: R2a-R2i, A1.1-3, A3.1-6.

Uncertainty: the archetype geometry (σ, g, leg overlap 1.2, the drone's `over`) is the weakest part of the model;
it ranks the towers, it does not predict win rates. Every per-tower number has to pass the per-phase bot surveys
before it counts.
