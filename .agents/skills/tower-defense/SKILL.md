---
name: tower-defense
description: "Design lane and mazing tower-defense games in any engine: anti-block BFS maze placement check, leftover-distance waypoint pathing, first-along-path targeting, spike-and-breather wave pacing, armor/flying/swarm counter matrix, and scripts/check_wave_curve.mjs DPS-vs-EHP curve auditing."
metadata:
  ohmygame-title: "Tower Defense"
  ohmygame-title-zh-CN: "塔防游戏设计"
  ohmygame-description: "Design lane and mazing tower defense with anti-block BFS checks, smooth waypoint movement, and wave curve auditing."
  ohmygame-description-zh-CN: "设计防堵路 BFS 校验、平滑路径点移动、前排优先索敌与波次 DPS/承伤曲线校验的塔防系统。"
---

# Tower Defense Systems & Economy Curve

Adapted from `gamedev-skills/awesome-gamedev-agent-skills` (`skills/genres/tower-defense`, Apache-2.0) for OhMyGame projects. Orchestrates lane/maze pathing, wave composition, tower targeting, and the **DPS vs. Enemy EHP vs. Gold Income** curve that keeps a tower defense tense rather than trivial or impossible.

## When to Use

- Fixed-lane TD (Kingdom Rush / Bloons style), free-placement mazing TD, or action-TD hybrids where towers auto-acquire and fire at waves while leaks cost lives.
- Balancing wave HP against gold income, designing tower counter roles, fixing fast enemies overshooting corners, or preventing players from walling off the goal in mazing maps.

## Core Workflow

1. **Lock the Tower-Enemy Counter Matrix First**
   Never ship 4 towers that only differ in single-target DPS — one will strictly dominate. Assign orthogonal roles and hard enemy counters:
   - **Rapid / Single-Target** -> high single DPS, countered by **Armored** (flat or high armor) and **Swarm** (many low-HP units).
   - **Splash / Artillery** -> clears **Swarm** clusters, weak vs. **Fast / Spread** and **Bosses**, often cannot hit **Flying**.
   - **Pierce / Magic / Armor-Shred** -> counters **Armored / Shielded**, slower fire rate.
   - **Slow / Control / AA** -> amplifies kill-zone dwell time (`slowMultiplier`), intercepts **Flying** or **Sprinter** units.
   - Apply **diminishing DPS-per-gold** or slot caps on top-tier upgrades so spamming a single tower loses to mixed kill-zones.

2. **Waypoint & Mazing Path Rules**
   - **Carry Leftover Distance**: When advancing an enemy by `move = speed * dt`, if `move >= distToWaypoint`, step onto the waypoint, subtract `distToWaypoint` from `move`, and continue along the next segment in the same tick. Stopping at each waypoint makes fast enemies visibly slow down on corners or overshoot at `3x` speed.
   - **Mazing Placement Guard**: Before committing a tower build on an open grid, run one BFS from `goal` to all active `spawns` (and active ground enemies). Reject the placement immediately with a red tile flash if any spawn loses its path.
   - **Fast-Forward Clock**: Implement `1x / 2x / 3x` speed by multiplying simulation `dt` (in fixed sub-steps of `<= 1/30s`), **never** by counting spawn intervals in rendered frames.

3. **Default Targeting to `First` (Progress Along Path)**
   - Defaulting towers to `Closest` causes towers near an exit to switch onto newly arriving enemies while ignoring the wounded runner 2 pixels from leaking!
   - Compute scalar `pathProgress` (distance traveled or negative remaining path length) per enemy and support `First` (default), `Strongest` (highest HP, ideal for snipers/armor-breakers), `Last`, and `Closest`.

4. **Wave Pacing & Next-Wave Preview**
   - Avoid monotonic exhaustion: pace waves as **Ramp -> Spike -> Breather -> Counter-Check -> Boss** (e.g., Wave 5 armored check, Wave 6 breather swarm that pays catch-up gold, Wave 10 boss).
   - **Always preview the next wave's enemy icons & traits** (`Armored`, `Flying`, `Fast`) before the wave starts so counter-building is a fair tactical decision rather than trial-and-error failure.
   - Expose `window.__OHMYGAME_PLAYTEST__ = () => ({ state, wave, gold, lives, towers: towers.length, enemies: enemies.length })` for `omg play` checks.

## Common Gotchas & Fixes

- **Late waves become either impossible or AFK-trivial**: Enemy HP scaled geometrically (`1.22^w`) while gold income stayed linear, or vice versa. Audit `WaveTotalEHP / CumulativePlayerDPS` with `scripts/check_wave_curve.mjs`.
- **Projectiles miss fast enemies forever**: Slow homing projectiles without lead prediction or hit-cap lifespan. Give fast/AA towers hitscan, lead interception, or guaranteed homing speed `>= 2.2x` fastest runner speed.
- **Selling towers creates infinite interest loops**: Refund at `70-80%` of total invested gold (`100%` refund allowed only during the pre-wave build phase for towers placed *this* phase).

## Automated Wave Curve Checker (`scripts/check_wave_curve.mjs`)

Pass a JSON wave & economy spec (or run `--self-test`) to audit cumulative gold, expected tower DPS, wave clearing time, and monotonic fatigue before shipping:

```bash
node <SKILL_DIR>/scripts/check_wave_curve.mjs --self-test
node <SKILL_DIR>/scripts/check_wave_curve.mjs ./data/td-waves.json
```
