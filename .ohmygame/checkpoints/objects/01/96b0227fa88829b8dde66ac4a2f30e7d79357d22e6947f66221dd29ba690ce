# Starship Defense: the 20-tower catalog, its balance, and the campaign arsenal (design)

Date: 2026-12-06. Status: approved by the user's instruction of 2026-12-06 ("planeje todo o balanceamento das 20 torres no jogo e na
campanha... execute até terminar"); that instruction also waives the design Q&A, so the open choices below are **my rulings** and are
recorded as such. Lead: `threejs-game-director`. Advisor: Opus review in `2026-12-06-torres-advisor-notes.md` (numbers, tables, schedule; read it
with this file; where this file and the notes disagree, this file wins). Amends `2026-12-01-campanha-design.md` (see "Amendments").

## Intent
The user sent a 20-tower "Catálogo Tático de Torres" (`docs/tower-catalog.md`), 20 reference images, 20 Meshy models (done, `art/towers/models/`), a
sound bank (`art/audio/towers/`, 38 CC0 files) and three balance rules. They want every tower **implemented, balanced and available**, in free play and
across the 10-phase campaign. The point is variety of decisions (which tower answers which bug, when to invest) without making any tower a trap
or a trivialiser.

## Goals
1. All 20 catalog towers exist in the simulation, render with their Meshy-derived model, play their sound, and appear in the build menu.
2. The three rules are **executable tests**, not prose: wave budget (R1), cost-benefit per credit and per slot (R2), sawtooth pacing for phases 4-10 (R3).
3. Campaign phases 4-10 get stage data (map, waves, economy, arsenal, sawtooth) tuned with the bots to the ledger targets; phases 1-3 are untouched.
4. A "Catalog" arsenal option in free play gives all 20 (no Ricochet) with its own tuning and baseline.
5. The default free play stays byte-identical (lane-regression, difficulty targets green).

## Non-goals (this program)
- New bosses (Matriarch P5, Reaper P8), the Queen's fury (P10), the new siege rules (new burrow P4, marsh P6, ...), the final scenery and story of P4-P10:
  those are **campaign parts 2-4**, separate plans. Where a phase's boss is missing the final wave carries a heavy stand-in group (listed in the ledger).
- Active abilities beyond the existing strike, branching upgrades, new common flying enemies, "Plasma"/"Hopper" bugs.
- Anything that needs Meshy credits. No paid generation without a fresh yes with the cost.

## Anti-goals (a failure even if tests pass)
A tower that is a strictly better Sentinel; a phase solved by one tower; the Extractor or Engineer turning into an economy snowball; touch players unable
to use a tower; free play changing by default; neon energy weapons (art rule: physical projectiles only).

## Rulings on the advisor's recommendations (all accepted unless noted)
| # | Ruling | Why | Cost if wrong |
|---|---|---|---|
| 1 | Rule 2 is measured **per credit and per slot**, not "exponential"; high tier L3/L1 per credit >= 1.25 (notes A2 R2a-R2j). | Absolute DPS already doubles per level; the user's intent (expensive towers scale and ignore armor) holds per slot. | Late towers too strong: retune by bot survey. |
| 2 | Rule 3 is measured with the pressure index `PI = T/(k*C^1.55)` (notes A3), breather `PI <= 0.65` plus a bonus override. | Raw HP is misleading (P3 already dips in PI). | PI constants wrong: refit on P1-P3. |
| 3 | Rule 1 = three pure checks plus one bot check (counter in the arsenal, taste before mass, counter <= 0.35 x credits). | "Credits at N-2 >= cost" is always true on paper and false in play. | None. |
| 4 | Ricochet (arc) stays a **legacy free-play-only 21st tower**; the campaign slot of P7 goes to Tesla. | lane-regression pins arc. | Players lose Ricochet in the campaign. |
| 5 | #1 #5 #6 #7 are the existing pulse/cryo/nova/rail, **unchanged**. | Free play pinned. | None. |
| 6 | Catalog mechanics that contradict the game are cut or reinterpreted as in notes F4 (no global range, no follow-cursor, no cryo freeze/brittle, no compound income, no EMP-trap income). | Touch play, bots, determinism, snowball. | Fewer catalog features than the user wrote. |
| 7 | Only two new enemies: **Burrower** (P6) and **Stalker** (camo, P8); the Reaper (later) gets an `air` flag. | Detection towers need a target; air routes break lanes. | Optical/Radar weaker in free play. |
| 8 | Energy weapons are rendered physically (plasma = incandescent slug stream, tesla = fired dart + wire + sparks, optical = crit tracer); simulation is instant-hit where the notes say so. | Art rule "physical projectiles, nothing neon". | Less spectacle. |
| 9 | Build order by **campaign kit**, not by division (notes F3). Foundations first (catalog record, economics module, role-aware bots, statuses, RNG isolation). | Keeps the game shippable after every step. | None. |
| 10 | Phases 4-10 are marked `playable` when their balance gates pass, using a **provisional existing look**; their final scenery/story/bosses stay a separate campaign program. | The user wants to see the towers in the campaign. | A reused look may look repetitive until parts 2-4. |
| 11 | Each new tower ships complete: card + model + sound; models come from `art/towers/models/glb` through a Blender pass (decimate, split base/head/barrel, per-division atlas). | The 20 GLBs and sounds exist. | Blender pass time; failing towers fall back to a code-built stand-in until fixed. |
| 12 | Numbers in notes C are first guesses. Any change after a bot survey is a ledger line "Tune: tower, parameter, old -> new, survey". | Honest uncertainty. | None. |

## Approaches considered
| Option | Trade |
|---|---|
| By division (1->4) | Natural reading of the catalog; builds the gunship (XL) before the polymer is needed; no phase is tunable until the end. Rejected. |
| **By campaign kit (chosen)** | Each kit (P4-P5, P6-P8, P9-P10) ends with its phases tuned and playable; XL towers land last and are what gets cut if scope shrinks. |
| Free play only | Cheapest; never exercises rule 1 or rule 3 on real phases; does not answer "na campanha". Rejected. |

## The design in one table (details: advisor notes C and D)
Unlock per phase (cumulative): P1 Sentinel · P3 Cryo · **P4 Howitzer, Flak, Polymer · P5 Sniper, Disc, Extractor · P6 Optical, Mortar (+soldiers) ·
P7 Tesla, Vulcan, Incinerator · P8 Drone, Radar, Overclock · P9 Plasma, Engineer, Mines · P10 Gunship**. New enemies: Burrower P6, Stalker P8.
Sawtooth pattern per phase in notes E (O P P B P P F; bosses on the final pressure wave).

## Verification (what "done" means)
- Pure tests: R2a-R2i, rule 1 checks A1.1-A1.3, rule 3 checks A3.1-A3.6 on every playable phase >= 4, legacy-stats snapshot, free-play guard.
- Bot surveys: R2j damage share, rule-1 counter ownership, extractor greedy profiles, and per phase the ledger targets (idle never wins; Commander expert >= 90%,
  casual 30-80%; Cadet casual >= 90%; Ace expert 60-95%, casual <= 20%).
- Full Playwright suite green on desktop, phone, landscape; performance budgets of the campaign spec hold (Siege 600k/300 desktop, 300k/160 phone).
- Only the user can verify: whether the towers are fun, real phone feel, how the sounds read.

## Amendments to `2026-12-01-campanha-design.md`
1. "Out of scope: new towers or common bugs" is lifted for the 15 catalog towers, Burrower and Stalker. The "Ganha" column is replaced by the schedule above
   (P7 gains Tesla instead of Ricochet; Ricochet remains in free play).
2. Phases 1-3 keep their arsenals exactly.
3. Stage rules gain optional `bonus` (clear-bonus override per wave) and `breaks` (break length override); free play and P1-P3 leave them unset.
