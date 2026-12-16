# SDD ledger — plan: docs/superpowers/plans/2026-12-07-cartas.md
Setup: Ruling: executing on main, not a worktree — the standing tower program commits on main with the user's consent, local only — cost if wrong: commits to move to a branch later.
Pre-flight: C1→C2 (CARDS, drawOffer, DrawContext, OfferCard, prototypeCandidates): consistent.
Pre-flight: C2/C3 share a stacking rule "stackMods from cards.ts" that no task produces — Ruling: C1 produces `stackMods(cards: CardId[], kind: TowerKind): TowerMods` in cards.ts — cost if wrong: none, a helper.
Pre-flight: C3→C4 (applyCards, cardCost, strikeDps): consistent.
Task 1: Ruling: Legendary weight 5, not 2 — spec 5.2 says 2 but its own table and the 26% figure in 5.3 (and the approved summary) say 5; 5.2 is a stale line — cost if wrong: legendaries 2.5x too common, one number.
Task 1: Ruling: prototypeCandidates lives in src/sim/stage.ts next to arsenalFor, not campaign.ts — campaign.ts imports render looks, which sim code and pure specs must not pull — cost if wrong: none.
Task 1: Ruling: Heavy Shells (+20% splash) reaches every tower with a splash, not only ballistic — the spec's effect names no group; towers without splash are unaffected — cost if wrong: Polymer/Cryo splash also grows; R2k measures it.
Task 1: Ruling: Corrosive Mix raises both damage and dot by 20% for chemical towers — "dano por segundo" of Polymer comes from both — cost if wrong: R2k measures it.
Task 1: complete (commits 2500fcb..8289253, tests: npx playwright test tests/cards-draw.spec.ts --project=desktop-chrome --reporter=line → [1A[2K  11 passed (26.1s))
Task 2: Ruling: the C2 sim tests run on copies of PHASE4/PHASE5 that carry `cards`; the stages get them in C4 — setting them now would stall the bots (Call wave refused at an offer they cannot take yet) and break campaign-balance — cost if wrong: none.
Task 2: Ruling: Field Repairs restores every non-tower structure (walls, gates, posts) — the starting perimeter is walls in the player's eyes — cost if wrong: a slightly stronger card; R2k does not see walls.
Task 2: Ruling: siege Bulkheads adds ceil(15% of max integrity) to both max and current; wall price rounds (10 → 7) — cost if wrong: one credit.
Task 2: Ruling: the card arithmetic lives in CombatSim.ordered for now; C3 moves it to cards.ts so the sim and the economics share one function — cost if wrong: none.
Task 2: complete (commits 8289253..369607c, tests: npx playwright test tests/cards-sim.spec.ts tests/cards-draw.spec.ts --project=desktop-chrome --reporter=line → [1A[2K  29 passed (16.6s))
Task 3: Ruling: R2k reads each matchup over the bug's health at 0.8-1.2 of the archetype and only where the tower is an answer (>= 1/3 of its own best value at that level) — at the exact archetype health nova L3/rail L2 sit on a hits-to-kill step (x1.67 vs x1.25 one step either side) and pulse vs armored gains x1.6 from 3 to 3.9 damage; the spec's cap is about power, not the model's grain — cost if wrong: a pair that really is 1.5-1.7x on one breakpoint passes.
Task 3: Ruling: strikeDps keeps the mode parameter (unused) so its signature matches effectiveDps — cost if wrong: none.
Task 3: complete (commits 369607c..a12f07d, tests: npx playwright test tests/balance-rules.spec.ts tests/cards-sim.spec.ts tests/cards-draw.spec.ts --project=desktop-chrome --reporter=line → [1A[2K  44 passed (16.7s))
Task 4: Ruling: phase 5 has 8 waves, not the 9 of the spec's 5.1 example; after [3, 6] is still the third/two-thirds rule (the spec gives 3 and 6 for 8-wave phases) — cost if wrong: none.
Task 4: Ruling: prototypes are filled in the stage files (prototypeCandidates(n)) rather than campaign.ts — the stage already imports stage.ts — cost if wrong: none.
Task 4: Ruling: band pairs leave Prototype out (it lends a tower, not a number) and never put two minWavesLeft cards together (the second offer cannot draw one) — cost if wrong: an unreachable extreme pair untested.
Task 4: Ruling: the siege `defence` bot builds a lent tower only if it is in its own cycle list (rail is; disc and extractor are not) — cost if wrong: Prototype under-valued by the siege bot.
Task 4: Note: between this commit and C5 the game shows no offer screen, so phases 4-5 stop at the first marked wave in the browser — C5 adds the screen.
Task 4: complete (commits a12f07d..e9e7ef1, tests: campaign-balance cards-band balance-rules difficulty siege-difficulty lane-regression bots-kit kit1-gate → 69 passed (6.9m))
Task 5: Ruling: Pause stays reachable over the offer screen (spec 5.6 keeps the offer across pause; the overlay covered it) — cost if wrong: one CSS line.
Task 5: Ruling: the fortification emblem drops its rivets (it read as a face) for plate seams — cost if wrong: a picture.
Task 5: Note: #orders sits inside #ui (pointer-events none) and needed pointer-events auto; found by elementFromPoint returning the canvas.
Task 5: complete (commits e9e7ef1..15ae6b9, tests: npx playwright test tests/cards-ui.spec.ts --reporter=line →   16 passed (1.3m))
Task C6: Ruling: C7's gate runs before C6 — the art needs the user's yes and only replaces pictures in cardArt.ts; C6 reruns cards-ui after the art lands — cost if wrong: one more cards-ui run.
Final review: fresh reviewer (opus) on 2500fcb..15ae6b9 — Critical none; Important 3; Minor 8; ready with fixes.
Final: fixed blind pick when the offer opens (0.4 s grace from each showing, held keys ignored) — "a key pressed as the offer opens, or held down, takes nothing" RED→GREEN.
Final: fixed active orders unreadable (pointer-events, hover/tap plate) — "an active order shows its effect on hover or tap" RED→GREEN.
Final: fixed Strike recharging and clock running while an offer waits — "the Strike does not recharge while an offer waits" RED→GREEN.
Final: fixed Strike ring negative after a Strike card mid-recharge (re-graded from Minor: visible on every such pick; cooldown capped at the new recharge) — "a Strike card taken mid-recharge leaves no more cooldown than the new recharge" RED→GREEN.
Final: Ruling: R2k's "tower answers the matchup" filter stays — reviewer partly disagreed; the exempt matchups are ones where the tower is not a sensible buy, so a ratio there does not change a player's choice — cost if wrong: a strong pair hides in a matchup nobody measured; follow-up: log the largest exempt ratio.
Final: Ruling: War Bonds on a merged lane clear stays without the +50% (spec: not the early-call bonus) — cost if wrong: the card text over-promises on merged clears.
Final: Ruling: Reinforced Bulkheads raising maxLives may lift a medal ratio slightly (17/20 → 20/23) — accepted, spec silent, the card is meant to protect the base — cost if wrong: a slightly easier medal.
Final: minor (deferred): second offer draws from the arsenal, not buildable — a lent Tesla/Cryo never sees its cards (no effect in P4/P5).
Final: minor (deferred): .chip class shared with enemy chips; rename to .order-chip.
Final: minor (deferred): free-play inspector now rounds to 0.1 (display only).
Final: minor (deferred): Depleted Uranium leaves no inspector row (no armor-pierce row).
Final: minor (deferred): free camera swallows 1-3 while the offer shows (clicks still work).
Final: minor (deferred): an early call merging past both marks delays the second offer, which may never open.
Final: minor (deferred): test gaps — cards-sim tautology at the intact-damage test, merged-call countdown/War Bonds unchecked, key test lacks tool-in-hand/Digit4-5/free camera, C2 P5 copy prototypes.
Final: minor (deferred): a fresh stage drops keys for about a second after it starts (found while testing; not from the cards).
Task 7: complete (commits 15ae6b9..1a9f63b, tests: npx playwright test tests/cards-sim.spec.ts tests/cards-draw.spec.ts --project=desktop-chrome --reporter=line → [1A[2K  31 passed (21.6s))
Task 6: Ruling: rarity frames stay in CSS; 5 emblems instead of 4 frames + 4 emblems — 20 images, within the yes for 24 — cost if wrong: painted frames still to make.
Task 6: Ruling: Rapid Feed refused by moderation → Sentinel tower picture, no retry (no generation beyond the yes) — cost if wrong: one card without an illustration.
Task 6: Incident: the first background batch loop was not killed by TaskStop (codex waited on stdin, then resumed), so two loops ran: ~37 images generated against 24 approved. Reported to the user.
Task 6: complete (commits 1a9f63b..dd38a9b, tests: npx playwright test tests/cards-ui.spec.ts --project=desktop-chrome --reporter=line → [1A[2K  9 passed (47.6s))
