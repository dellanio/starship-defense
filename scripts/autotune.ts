// Searches the health factors of campaign phases against the targets of tests/campaign-balance.spec.ts and prints one line per measurement.
//   node scripts/autotune.ts <phase | phase-way-k> [<difficulty> ...]
import { survey, type ProfileName } from './bots.ts';
import { playSiege, type SiegeSkill } from './siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import { benchCarry } from '../src/game/stages/survival.ts';
import type { Difficulty } from '../src/sim/config.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';

const [which, ...asked] = process.argv.slice(2);
const [n, way] = which.split('-way-').map(Number);
const phase = PHASES[n - 1];
const base = way ? phase.sectors[way - 1].stage : phase.stage;
const carry = way ? { skills: benchCarry(n).skills } : benchCarry(n);
const lane = !('burrows' in base);
/** Expert wins aimed at (the middle of the band), the band, the most a casual may win and the least. */
const GOAL: Record<Difficulty, { aim: number; low: number; high: number; casual: [number, number] }> = way
  ? { cadet: { aim: 1, low: 1, high: 1, casual: [0.85, 1] }, commander: { aim: 0.95, low: 0.9, high: 1, casual: [0, 0.75] }, ace: { aim: 0.85, low: 0.75, high: 0.95, casual: [0, 0.4] } }
  : { cadet: { aim: 1, low: 0.95, high: 1, casual: [0.8, 1] }, commander: { aim: 0.75, low: 0.65, high: 0.85, casual: [0, 0.4] }, ace: { aim: 0.45, low: 0.3, high: 0.6, casual: [0, n === 4 ? 0.1 : 0.05] } };
const rate = (level: Difficulty, hp: number, who: string): number => {
  const stage = { ...base, hp: { ...base.hp, [level]: hp } };
  if (lane) {
    const kit = who === 'expert' ? 'kit' : who === 'scatter' ? 'kitScatter' : 'kitCasual';
    return Math.max(...[who, kit].map((p) => survey(level, p as ProfileName, 20, 1, stage as LaneStage, undefined, carry).wins));
  }
  return Math.max(...(['defence', 'kit'] as const).map((plan) => Array.from({ length: 10 }, (_, i) => playSiege(level, plan, i + 1, { skill: who as SiegeSkill, stage: stage as SiegeStage, carry })).filter((r) => r.won).length / 10));
};
for (const level of (asked.length ? asked : ['commander', 'ace', 'cadet']) as Difficulty[]) {
  const goal = GOAL[level];
  if (level === 'cadet') {
    // The easiest factor is not looked for: the highest that the casual player still wins with.
    let hp = base.hp?.cadet ?? 1;
    for (let i = 0; i < 6; i++) {
      const casual = rate(level, hp, 'casual');
      console.log(which, level, hp.toFixed(3), `casual ${casual}`);
      if (casual >= goal.casual[0]) { console.log('PICK', which, level, hp.toFixed(3), `casual ${casual}`, `expert ${rate(level, hp, 'expert')}`); break; }
      hp *= 0.84;
    }
    continue;
  }
  let low = 0, high = Infinity, hp = base.hp?.[level] ?? 1, best: { hp: number; expert: number } | null = null;
  for (let i = 0; i < 8; i++) {
    const expert = rate(level, hp, 'expert');
    console.log(which, level, hp.toFixed(3), `expert ${expert}`);
    if (!best || Math.abs(expert - goal.aim) < Math.abs(best.expert - goal.aim)) best = { hp, expert };
    if (Math.abs(expert - goal.aim) <= 0.05) break;
    if (expert > goal.aim) low = hp; else high = hp;
    hp = high === Infinity ? hp * 1.18 : low === 0 ? hp * 0.85 : (low + high) / 2;
  }
  const casual = rate(level, best!.hp, 'casual'), scatter = level === 'commander' && !way ? rate(level, best!.hp, 'scatter') : -1;
  const ok = best!.expert >= goal.low && best!.expert <= goal.high && casual <= goal.casual[1] && (scatter < 0 || best!.expert - scatter >= 0.4);
  console.log('PICK', which, level, best!.hp.toFixed(3), `expert ${best!.expert}`, `casual ${casual}`, `scatter ${scatter}`, ok ? 'ok' : 'OUT');
}
