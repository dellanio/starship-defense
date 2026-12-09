# Progress
- Intent: premium futuristic tower defense from scratch; playable loop, then browser/mobile/visual/UI/perf/release pass.
- Assets: TRIPO/GEMINI/ELEVENLABS keys MISSING -> procedural art + WebAudio synthesis. No paid generation used.
- Done: sim, render, VFX, UI, audio, tests, production build, evidence (see final-evidence.md).
- Pending: nothing in the requested scope. Open limits are listed in final-evidence.md.

## 2026-11-30 - ballistics and military turrets

Intent (user): physical projectiles instead of beams, infantry ballistics, own identity (no film names, characters or
look); art direction led by threejs-game-director. Rules: docs/art-direction.md.

Done: every weapon throws projectiles and damage arrives with them (sim); beams removed; brass, ice shards, debris and
a falling strike salvo; new gun sounds and icons; names Sentinel/Cryo/Ricochet/Artillery/Piercer and Strider/Bulwark;
four Meshy turrets (shared atlas) plus a code-built Ricochet; bug textures atlased (39 -> 27 textures).

Meshy: tower images 45 and models 60 credits (tasks in art/meshy/tower-tasks.json); balance 1675.
The generated EMP coil image is unused. Pending, needs approval: Ricochet image (9) + model (15).

Evidence: artifacts/ballistics/. Self-scored 2.2/3 (premium needs 2.3).
Next: desert scenery and base (no Federation naming), olive HUD, shield bubble readability, difficulty review.
Not verified: real phone, other browsers, audio by ear, motion watched by a person.

## 2026-11-30 - Ricochet model and desert

Ricochet generated (image 9 + model 15 credits, approved above the earlier 120; balance 1651) and added to the turret atlas.
Scenery replaced by the desert outpost: terrain.ts + environment.ts (terrain, sky with two moons and mesas, lane trench,
build plates, props, base, burrow, rocks), warm night lighting, dust haze, free camera kept above the sand. Platform
wording replaced (Base, Frontier defense, Artillery strike).

Full suite incl. release: 67 passed, 86 skipped. Inspector (artifacts/desert/): all five completed captures within budget;
desktop active-play capture fails on the first cold load (hooks not ready), as before.
Stress: desktop 18 ms median; phone emulation 12 ms, p95 50 once. Mobile triangles 272k of 300k. Download 7.2 MB.
Next: olive HUD (still the cyan sci-fi one), shield bubbles hiding flyers, difficulty review.

## 2026-11-30 - olive field panel

HUD, menus and overlays re-skinned (olive plates, amber actions, rivets, hazard strips), new wave gauge, strike
recharge ring (bar on short landscape screens), amber/bone cursor colours. Fixed on the way: weapon names clipped in
the help list; landscape top buttons were 38 px; platform-era help wording.
Tests: tests/hud.spec.ts added; full suite incl. release 79 passed, 86 skipped. Evidence: artifacts/hud/resumo.png.
Self-score 2.3/3 (art direction and UI up to 2.5); meets the numeric premium threshold, no independent review.
Open: flyer shield bubbles hide models, difficulty review, faceted rocks, real phone and audio never checked.

## 2026-11-30 - shields no longer hide the swarm

Resting shields are a segmented violet ring on the ground (fill = shield left); the shell flashes only while struck.
Rules unchanged. Tests: tests/shields.spec.ts. Evidence: artifacts/shields/comparacao.png.

## 2026-11-30 - difficulty review

Approved by the user: "Equilibrada" (beginner pays a few lives on Cadet; Commander casual wins about half; Ace only
for the best play), numbers only. Targets and table in docs/design.md; simulated players in scripts/bots.ts.
Changed: bug health and late-wave growth per difficulty, Queen breach 20 -> 10, final Queen strength 1.25 -> 0.5,
Ace starting credits 240 -> 260. Rules, towers, rewards and wave composition unchanged.
64 games per row (npm run balance -- 64), won / base kept:
  Cadet     casual 100/90, novice 98/75
  Commander expert 100/100, good 100/88, casual 47/57
  Ace       expert 97/29, good 55/69, casual 11/49
Full suite incl. release: 89 passed, 106 skipped; real-input bot won Commander with 20/20.
Loosened while tuning: flawless play may finish Commander untouched; Ace "good" may win up to 65% (aim was 40);
no knock-outs checked for waves 1-4 (was 1-5).
Open: no human has played the new curve, faceted rocks, real phone and audio never checked.

## 2026-11-30 - siege mode design and base model

User asked for an open-field base defense with a swarm from several directions: "Muralhas e torres". Design (awaiting
approval): docs/superpowers/specs/2026-11-30-modo-cerco-design.md. Choices: start with a weak wall perimeter, short
funnels only. No game code changed.
Base building generated on Meshy from the user's picture (cut to the building): 15 credits, balance 1636, task
01a22dfc-fb7c-7017-bb2f-75d2de484856, art/meshy/base-source.glb (13,307 triangles, 27.7 MB before compression),
renders in artifacts/base/quatro-lados.png. Not wired into the game yet.

## 2026-11-30 - siege mode, stage 1

Approved design and plan: docs/superpowers/specs/2026-11-30-modo-cerco-design.md and
docs/superpowers/plans/2026-11-30-cerco-etapa1.md. Done: shared combat core (lane games replay identically,
tests/lane-regression.spec.ts), 25x19 field, weak starting wall, wall/repair/rubble rules, flow-field swarm, 10 waves,
siege scenery, wall/gate/post models in code, base model processed (src/assets/base, 700 KB), menu mode selector,
wall drawing, inspector, repair. Independent review: four small findings, all fixed.
Full suite incl. release: 131 passed, 163 skipped; real-input campaigns won both modes (siege Cadet 182/200).
Siege battle scene: desktop 125 calls / 351k tris, phone emulation 90 / 194k (alive cap 90 in this stage).
Known: numbers provisional (scripted player on Commander lost 2 of 3); a single bug reaching a base corner no tower
covers can gnaw for minutes unless the player strikes or builds nearby; the base has no weapon by design.
Next (awaiting the user's playtest): stage 2 light bug models and 200 alive, stage 3 polish, stage 4 balance.

## 2026-11-30 - siege stage 2, new name, soldier model

Stage 2 done: swarm level derived at load with meshoptimizer (205-590 triangles), 224 instances per kind, detail goes
to the nearest bugs, waves 30 to 300 with 200 alive, whole-credit bounties and summed floaters. 200 bugs: desktop
397k tris / 155 calls / 18 ms median; phone emulation 249k / 119 / 12-18 ms. Full suite incl. release: 140 passed,
175 skipped. Scripted player (strikes bugs at the base): wins Cadet and Commander 3/3, Ace 2/3.
Still open: a lone bug biting the base where no tower reaches can drag a wave for many minutes unless struck.
Name changed to Starship Defense (title, menu, docs); 52 screen tests passed afterwards; folder and save key unchanged.
Soldier: user chose firing pose (24 credits), faithful to the reference despite the film resemblance, and a soldier
that WALKS (needs its own design before any code). Image task 01a22e59-efb0-7340-94f2-de96468a9008, model task
01a22e5a-dba0-75e9-bfeb-19ab34c778b2, art/meshy/soldier-source.glb (12,687 triangles, legs apart),
renders artifacts/soldier/quatro-lados.png. Meshy balance 1612. Not wired into the game.

## 2026-12-01 - siege soldiers

Design docs/superpowers/specs/2026-11-30-soldado-design.md, plan docs/superpowers/plans/2026-11-30-soldado.md,
decisions artifacts/soldier-ledger.md. Done: automatic soldiers (1 free + 3 bought, 90 credits, key 7), quiet-gate
sorties, shooting from the walkway, falls and 20 s return, model cut in Blender (2,899 / 776 triangles, no new Meshy
credits), HUD card, bots. Independent review: 3 important findings and the path-search cost fixed with tests.
Full suite incl. release: 192 passed, 267 skipped. Real-input campaigns won (siege Cadet 200/200, 4 soldiers).
200 bugs: desktop 404k tris / 161 calls / 18 ms; phone emulation 253k / 125 / 12 ms (p95 18).
Changed from the design while tuning: threat counted to 7 tiles beyond the wall (was 4), price 90 (was 120), drawn
1.32x, only walls climbed from the yard are manned, he stays on a wall once the swarm reaches it.
Bots, 6 seeds: idle / walls / soldiers-only lose everywhere; towers win 6/6. The free soldier lifts Ace from 4/6 to
6/6 with much more base left: for stage 4 balance.
Open (minor): tower can be built at the foot of a manned wall; a man killed on the wall lies inside it; he can idle on
a wall when bugs chew something out of reach; small per-frame allocations. Soldiers stay small at tactical zoom, and
bugs walk through one caught outside. Not tried: real phone, audio by ear, human playtest.

## 2026-12-01 - siege Ace balanced

Only change to the game: SIEGE_DIFFICULTY.ace.hp 1.2 -> 1.7. scripts/siege-bot.ts gained skill levels
(expert / good / casual; the default plays exactly as before, 24/24 runs identical). Targets in tests/siege-ace.spec.ts.
Ace, 40 games each: expert 85% wins with 31% of the base left, good 50%, casual 5%; before: 24/24, 24/24, 22/24.
Ace without any soldier is now 0/40; nothing, walls only and soldiers only lose 40/40.
Rule and siege tests on desktop: 100 passed, 1 skipped; build ok. Full three-viewport suite not rerun.
Found, not changed: the free soldier also made Commander easy. Casual bot, 24 games: 12/24 without soldiers,
24/24 with them (design target: about half). Cadet casual 24/24.

## 2026-12-01 - siege Commander balanced

SIEGE_DIFFICULTY.commander.hp 1.0 -> 1.6 (user asked). tests/siege-ace.spec.ts renamed to
tests/siege-difficulty.spec.ts with Commander targets (red on 1.0, green on 1.6).
Commander, 40 games each: expert 100% wins with 57% of the base left, good 98% (47%), casual 45% (26%);
casual without any soldier 18%; nothing, walls only and soldiers only lose 40/40.
Full suite incl. release on three viewports, with the new Commander and Ace: 198 passed, 279 skipped.
Siege multipliers now: cadet 0.75, commander 1.6, ace 1.7 (Ace also has less money and base life).
Not done: Cadet not retuned (casual bot 24/24 with 99% of the base; there is no beginner siege bot yet);
no human playtest, real phone or audio check.

## 2026-12-01 - camera design and campaign direction (no code)

Camera design (docs/superpowers/specs/2026-12-01-camera-design.md): reviewed; one point open (does an armed build
tool hold the auto camera). New request: campaign, 10 phases, 4 bosses, distinct scenery and story. Director draft in
docs/superpowers/specs/2026-12-01-campanha-design.md; user then chose to ALTERNATE Lane and Siege. Resources loaded: threejs-game-director,
gameplay-systems genre-design reference. Asset probe: TRIPO, GEMINI, ELEVENLABS missing; Meshy via plugin CLI.
Next: user picks the mode and corrects the draft; then spec, builder check, approval, plan. No Meshy credits spent.

## 2026-12-01 - siege camera built (plan docs/superpowers/plans/2026-12-01-camera.md)
Done: base view (diagonal 45/38, square +-6.5; straight on portrait), zoom from whole field to 2.6x, auto-follow (invasion /
Queen / side) with hold rules, manual mode, Follow button (top bar) and R, "Auto camera" setting, body picking with empty
hands, edge alerts. Lane untouched. Tests: camera-focus, camera-rig, camera-pick, camera-input; full suite 273 passed after the review fix pass.
Captures: artifacts/camera/new-*.png. Ledger with rulings: docs/camera-ledger.md. Backup before work: scratchpad backup-before-camera/.
Open: final independent review, user playtest (feel, real phone), median frame time not compared separately.
- 2026-12-01: campaign part 1 plans written (1A, 1B), see docs/superpowers/plans/

## 2026-12-01 - campaign part 1A built (plan docs/superpowers/plans/2026-12-01-campanha-1a-fundacao.md)
Done: stage layer for both modes (LaneStage/SiegeStage, LaneMap/SiegeMap, per-stage arsenal, strike, economy, soldiers, per-difficulty
bug health), looks (aurora = the old night desert, salt flats new), Campaign button, journey of ten phases, briefing, medals and
saved progress, phases 1 (Aurora Road, Lane) and 2 (Salt Flats, Siege) with balance targets met by the simulated players,
lane campaign camera at 38 degrees. Full suite 353 passed (+1 known flaky). Salt Flats scorecard average 2.28 (just under 2.3).
Ledger: docs/campaign-1a-ledger.md. Captures: artifacts/campaign/. Next: plan 1B (phase 3, Echo Canyon, the Ram boss, Act I closing).

## 2026-12-06 - 20 tower models generated in Meshy (no game code touched)
Done: the 20 reference images of the tactical catalog became 20 textured GLBs (Meshy standard image-to-3D, 4k PBR, 30 credits each, 600 total,
balance 1550 -> 950; user approved "Todas as 20 (600)"). Checkerboard backgrounds of 11 images removed first (tools/clean_checker.py).
Task ids: art/towers/models/TASKS.md; thumbnails and contact sheet: art/towers/models/previews/. Raw GLBs (2.5 GB, 1.1-4.6 M triangles) are
gitignored in art/towers/models/glb/. Sounds for the same towers: art/audio/towers/ (not wired).
Not done: no model is in the game; each needs the Blender decimate / base-head-barrel / atlas pass when its tower is implemented; towers 2-20
do not exist in code; reruns or other stages need a new yes (balance 950).

## 2026-12-07 - tower program, Kit 1 done (plan docs/superpowers/plans/2026-12-06-torres-catalogo.md, ledger docs/torres-ledger.md)
Done: the four towers of Kit 1 are in the game with their Meshy models (Light division: Flak, Polymer, Disc; Support: Extractor), each with its mechanic
module, bot role and balance rows; phase 4 (Mine Seven, Siege, 7 waves) and phase 5 (Fungus Grove, Lane, 8 waves, long serpentine) are playable and meet the
ledger targets with the simulated players; the dock is tabbed by division past five towers; rule R3 judges the pressure shape (stage hp factor divided out);
the Disc is renamed "Disc" so every catalog name fits its plate (tests/dock-names.spec.ts checks the whole catalog). Gate captures: artifacts/kit1/.
Open for the director's playtest: the Flak is nearly idle in the siege (3 kills per tower against 41 for the Nova; ruling and fix options in the ledger);
placeholder story and canyon/salt looks for phases 4 and 5; Disc and Extractor albedo contrast; bosses (Matriarch, Reaper) are out of the program.
Next: Kit 2 (Burrower, Optical, Mortar, Tesla, Vulcan, Incinerator, Drone, Radar, Overclock, Stalker; phases 6-8), then Kit 3 and Part C.

## 2026-12-07 - Field Orders (cards), gate C7 (plan docs/superpowers/plans/2026-12-07-cartas.md, spec docs/superpowers/specs/2026-12-07-cartas-design.md)
Done: a deck of 20 cards in four rarities and five families; phases 4 and 5 offer three cards after two marked waves each, and the pick lasts that phase only.
Prototype Clearance lends a tower from the next phase. The sim, economics and bots apply the cards; rule R2k caps any pair at x1.5. The offer screen works on
desktop with keys 1-3 or a click, and on touch with a tap then Confirm. Active orders sit in the HUD with a hover/tap plate, and the inspector marks
boosted numbers. The final review's three Important findings were fixed, plus the negative Strike ring. Win rates with cards: P4 cadet 90 / commander
expert 100, casual 70 / ace expert 80, casual 0; P5 100 / 100, 55 / 80, 5. Full suite 727 passed (Vulcan's 12 RED are the K2.5 test-first file).
Open: C6 card art (Codex, 24 images, waits for the user's yes; emblems and tower pictures stand in); deferred minors in the cards ledger.
Next: C6 after the yes; then the tower program resumes at K2.5 Vulcan.

## 2026-12-08 - tower program, Kit 2 done (tag kit-2; plan docs/superpowers/plans/2026-12-06-torres-catalogo.md, ledger docs/torres-ledger.md)
Done: the eight towers of Kit 2 are in the game (Optical, Mortar with its reticle, Tesla, Vulcan, Incinerator, Drone with its plane, Radar, Overclock),
each with its mechanic, bot role and balance rows, plus two enemies (Burrower, Stalker). Phases 6 (Acid Marsh, Siege, 7 waves), 7 (Ice Plateau, Lane with
two roads, 8 waves) and 8 (Fallen City, Siege with four burrows, 8 waves) are playable and meet the ledger targets with the simulated players; the campaign
now runs through phase 8. Rule R2j (no kind over 45% of the damage) holds on phases 7 and 8 (top: Pulse 35%, Nova 37.5%). Gate captures: artifacts/kit2/.
Full desktop suite 682 passed; production build and release smoke test pass.
Open: Kit 2 towers draw stand-in skins (Meshy GLBs on disk; the model pass is planned for C3 together with Kit 3); phases 6-8 use the salt / aurora looks
and placeholder story; the Reaper and Matriarch bosses are stand-ins; Act III has no closing text; the siege bots' expert is fragile on phase 8 (ledger).
Next: Kit 3 (Plasma, Mines, Engineer, Gunship; phases 9-10), then Part C.

## 2026-12-08 - tower program, Kit 3 done (tag kit-3)
Done: the last four towers are in the game: the Furnace (a true-damage slug stream that ramps on its target; catalog "Plasma lance", renamed so no
tower name suggests an energy weapon), the Minelayer (mines on the road, hidden and buried bugs included), the Engineer (carbine plus mini-turrets beside
the road) and the Gunship (a heliport whose airframe chases the lead bug or holds over the reticle). All twenty catalog towers exist. Phases 9 (Ash
Fields, Lane, 6 waves) and 10 (Mother Nest, Siege, 8 waves, the Queen at the end) are playable and meet the ledger targets with the simulated players:
the whole journey of ten phases can be played. R2j holds on phases 7-10 (top: Pulse 36%, Nova 32%). Gate captures: artifacts/kit3/.
Full desktop suite 766 passed, 4 failed: three were Kit 3 name defects, fixed (names over the dock plate, a forbidden "Plasma/Lance" word); the siege
playtest timed out under load and passes alone (59 s). Production build (index js 1,059 kB / 312 kB gzip) and release smoke test (3) pass.
Open: Kit 2 and Kit 3 towers still draw stand-in skins (C3 model pass); phases 9-10 use the canyon / salt looks and placeholder story.
Next: Part C (Catalog free-play arsenal, surveys and journey bot, art / sound / perf audit with the model pass, final review).

## 2026-12-08 - tower program complete (Part C: C1-C4; plan docs/superpowers/plans/2026-12-06-torres-catalogo.md, ledger docs/torres-ledger.md)
Done: free play has a Classic | Catalog switch (Classic unchanged and the default; Catalog gives all twenty towers on the free maps with its own waves,
scores and baseline). Surveys and journey: rule 1's bot check, Extractor greed on phases 5 and 7, R2j on phases 5-10. The journey bot wins phases 1-10
in order and walks the ten phases through the screens, keeping progress across reloads. Mother Nest ends on its own closing. Art: eighteen catalog
towers wear their own Blender-cut models (four division atlases), and the Drone strip and Gunship heliport keep the Extractor's pad. Sound: every
tower that fires is heard (the Engineer's minis were silent). CREDITS maps each shipped recording. Perf: siege-perf passes on three projects (the phone
tier draws the catalog divisions colour-only, 38 of 40 textures). A sixteen-kind catalog swarm is measured (phone 196 calls / 287k triangles, 18-24 ms).
Release build 18 MB (index js 1,064 kB / 313 kB gzip).
Final review (fresh Opus reviewer, whole range): no Critical. Two Important (an early call wiped the Minelayer's mines; Corrosive Mix did nothing
for the Polymer's coat) and a misnamed phase 5 briefing were fixed test-first; seven Minors are deferred in the ledger.
Open: phases 6-10 reuse the salt / aurora / canyon looks.

## 2026-12-08 - small fixes and animated aircraft (ledger docs/torres-ledger.md, tasks Air.1-Air.2)
Done: six of the seven deferred minors fixed test-first (Radar cache, War Bonds on a merged call, no last-wave Extractor income, unique plant ids,
no coat underground, landscape tabs 44 px with no clipped names). Meshy (60 credits): the Drone airstrip and the Gunship heliport are their own pads,
so all twenty catalog towers wear their own models. The drone and the gunship fly their Meshy aircraft, and the gunship's two rotors turn against each
other while it hovers (procedural animation; Meshy rigging is humanoid-only).
Open: the load flakes that pass alone (no repro).

## 2026-12-08 - own scenery for campaign phases 4-10 (tag scenery-4-10; plan docs/superpowers/plans/2026-12-08-cenarios-4-10.md, ledger docs/cenarios-ledger.md)
Done: phases 4-10 each wear their own look and biome module (src/render/biomes/): Mine Seven (mine), Fungus Grove (grove), Acid Marsh (marsh),
Ice Plateau (plateau), Fallen City (city), Ash Fields (ash), Mother Nest (nest). New look fields: road colours, `paved` plaza slabs, `cells` resin
floor, `blockedTiles: 'biome'`. Each phase has a Meshy landmark (210 of the 300-credit ceiling spent). Phases 1-3 and the aurora/salt/canyon looks
are frozen and unchanged (looks-legacy fixture). Each stage-phase spec checks signature props, readability (median floor 8-12) and budgets on three
projects. Self-scored 2.26-2.31 per phase, none below 2. Lane crowds for measurement come from `laneCrowd` (stays 14 tiles off the base).
Final review (fresh reviewer, whole range): no Critical. One Important fixed test-first: reduced motion now slows scenery motion to a tenth
(tests/scenery-motion.spec.ts). Minors deferred in the ledger.
Open: the load flakes that pass alone (playtest bot flaked once in the full run, passed alone).

## 2026-12-08 - open arsenal (tag open-arsenal; plan docs/superpowers/plans/2026-12-08-arsenal-aberto.md, ledger docs/arsenal-ledger.md)
Done: the campaign hands out the towers early: 10 in phase 1, 13 in phase 2, 16 in phase 3, all 20 from phase 4 (`ARSENAL_BY_PHASE` in src/sim/stage.ts).
All ten maps are open from the start (`isOpen`); medals still save. Briefings of phases 2-4 announce the new towers. Difficulty retuned (hp factors
of phases 1-5, 7 and 9), measured as the best of the legacy and kit bots; campaign-balance 73/73. Fixture tests that measure bots or tower rules pin
the old arsenal via tests/helpers/legacy-arsenal.ts. Also: the Sentinel shot is quieter and darker, and hovering or focusing a tower card shows a
popup with what the tower does and its numbers.
Final review (fresh reviewer): no Critical, one Important fixed test-first (the story guard's `\b`). Minors deferred in the ledger.
Open: the load flakes that pass alone; the kit bot spreads itself too thin on big arsenals.

## 2026-12-08 - performance pass (report docs/performance-2026-12-08.md)
Done: shaders compiled ahead of time against the post buffer (boot and briefing; 76 → 50 programs at boot), atlases decoded off the main
thread (`render/atlasMap.ts`), diagnostics read live instead of rebuilt each frame (adds `renderer.programs`), early exit in the siege bug
separation (identical state hash). Cold first frame of the production build: desktop ~7.5 s → ~4 s, phone ~5.4 s → ~3.5 s; no freezes in the
first seconds of play. Guard: tests/shader-warmup.spec.ts.
Open: GPU fill rate (DPR cap, bloom size, idle muzzle-flash lights) needs a decision on looks; PMREM and sky still compile synchronously at
boot (~1 s); 19.7 MB load before the first frame.
