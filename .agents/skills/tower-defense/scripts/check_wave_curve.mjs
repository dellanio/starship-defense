#!/usr/bin/env node
/**
 * Tower Defense Wave EHP vs. Cumulative Gold/DPS Curve & Mazing BFS Verifier.
 * Usage:
 *   node scripts/check_wave_curve.mjs --self-test
 *   node scripts/check_wave_curve.mjs ./waves.json
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function canPlaceMazeTower(gridWidth, gridHeight, blockedSet, candidate, spawns, goal) {
  const key = (x, y) => `${x},${y}`;
  const candKey = key(candidate.x, candidate.y);
  if (candKey === key(goal.x, goal.y) || spawns.some((s) => key(s.x, s.y) === candKey)) return false;

  const blocked = new Set(blockedSet);
  blocked.add(candKey);

  const visited = new Set([key(goal.x, goal.y)]);
  const queue = [goal];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = key(nx, ny);
      if (nx >= 0 && ny >= 0 && nx < gridWidth && ny < gridHeight && !blocked.has(nk) && !visited.has(nk)) {
        visited.add(nk);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return spawns.every((s) => visited.has(key(s.x, s.y)));
}

export function auditWaveCurve(spec) {
  const {
    startingGold = 120,
    baselineDpsPerGold = 0.22,
    killZoneTimeSec = 14,
    waves = [],
  } = spec;

  let cumulativeGold = startingGold;
  const rows = [];
  const warnings = [];
  let consecutiveRamps = 0;
  let prevPressure = 0;

  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    const waveNum = w.wave ?? i + 1;
    const totalEhp = w.groups.reduce((sum, g) => {
      const armorFactor = g.armorRatio ? 1 / Math.max(0.15, 1 - g.armorRatio) : 1;
      return sum + g.count * g.hp * armorFactor;
    }, 0);
    const waveGold = (w.clearBonus ?? 0) + w.groups.reduce((s, g) => s + g.count * g.bounty, 0);
    const estimatedDps = cumulativeGold * baselineDpsPerGold * 0.85;
    const effectiveClearTime = totalEhp / Math.max(1, estimatedDps);
    const pressure = Number((effectiveClearTime / killZoneTimeSec).toFixed(2));

    if (pressure > 2.2) {
      warnings.push(`Wave ${waveNum}: pressure ${pressure}x exceeds 2.2x kill-zone budget (likely impossible spike).`);
    } else if (i >= 3 && pressure < 0.28) {
      warnings.push(`Wave ${waveNum}: pressure ${pressure}x below 0.28x (trivial AFK wave).`);
    }

    if (pressure > prevPressure * 1.03) consecutiveRamps++;
    else consecutiveRamps = 0;
    if (consecutiveRamps >= 5) {
      warnings.push(`Wave ${waveNum}: 5+ monotonic difficulty ramps in a row without a breather wave.`);
    }

    rows.push({
      wave: waveNum,
      goldBeforeWave: Math.round(cumulativeGold),
      totalEhp: Math.round(totalEhp),
      estPlayerDps: Number(estimatedDps.toFixed(1)),
      pressureRatio: pressure,
      goldEarned: Math.round(waveGold),
    });

    prevPressure = pressure;
    cumulativeGold += waveGold;
  }

  return { ok: warnings.length === 0, rows, warnings };
}

const SAMPLE_SPEC = {
  startingGold: 120,
  baselineDpsPerGold: 0.22,
  killZoneTimeSec: 14,
  waves: [
    { wave: 1, clearBonus: 25, groups: [{ type: "grunt", count: 8, hp: 35, bounty: 6 }] },
    { wave: 2, clearBonus: 30, groups: [{ type: "grunt", count: 12, hp: 42, bounty: 6 }] },
    { wave: 3, clearBonus: 35, groups: [{ type: "runner", count: 14, hp: 36, bounty: 7 }] },
    { wave: 4, clearBonus: 40, groups: [{ type: "brute", count: 6, hp: 160, armorRatio: 0.25, bounty: 16 }] },
    { wave: 5, clearBonus: 45, groups: [{ type: "swarm", count: 22, hp: 34, bounty: 5 }] },
    { wave: 6, clearBonus: 60, groups: [{ type: "boss", count: 1, hp: 1450, armorRatio: 0.2, bounty: 90 }, { type: "runner", count: 10, hp: 65, bounty: 8 }] },
  ],
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const spec = args.includes("--self-test") || !args[0]
    ? SAMPLE_SPEC
    : JSON.parse(fs.readFileSync(path.resolve(args[0]), "utf8"));

  const mazeAllowsOpen = canPlaceMazeTower(5, 3, new Set(["2,0", "2,1"]), { x: 1, y: 1 }, [{ x: 0, y: 1 }], { x: 4, y: 1 });
  const mazeBlocksWall = canPlaceMazeTower(5, 3, new Set(["2,0", "2,1"]), { x: 2, y: 2 }, [{ x: 0, y: 1 }], { x: 4, y: 1 });
  if (!mazeAllowsOpen || mazeBlocksWall) {
    console.error("Maze BFS self-check failed");
    process.exit(1);
  }

  const result = auditWaveCurve(spec);
  console.log(JSON.stringify({ mazeBfsCheck: "PASS", ...result }, null, 2));
  if (!result.ok) process.exit(1);
}
